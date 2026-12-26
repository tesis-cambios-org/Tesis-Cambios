import sharp from 'sharp';
import { OwnerRepository, OwnerError } from './repository.js';

export class OwnerUseCases {
  constructor(readonly repository: OwnerRepository) {}
  async uploadPhoto(
    owner: string,
    id: string,
    input: { version: number; contentType: string; data: string },
  ) {
    await this.repository.getPet(owner, id);
    if (!/^[A-Za-z0-9+/]+={0,2}$/.test(input.data) || input.data.length % 4 !== 0)
      throw new OwnerError(400, 'INVALID_IMAGE', 'El archivo no es una imagen válida.');
    const bytes = Buffer.from(input.data, 'base64');
    if (bytes.length > 5 * 1024 * 1024)
      throw new OwnerError(413, 'IMAGE_TOO_LARGE', 'La fotografía debe ocupar hasta 5 MiB.');
    let result: Buffer;
    try {
      const image = sharp(bytes, { limitInputPixels: 16_000_000, animated: false });
      const metadata = await image.metadata();
      const formats: Record<string, string> = {
        'image/jpeg': 'jpeg',
        'image/png': 'png',
        'image/webp': 'webp',
      };
      if (metadata.format !== formats[input.contentType] || (metadata.pages ?? 1) > 1)
        throw new Error('format');
      result = await image
        .rotate()
        .resize(1024, 1024, { fit: 'inside', withoutEnlargement: true })
        .webp({ quality: 80 })
        .toBuffer();
    } catch {
      throw new OwnerError(
        400,
        'INVALID_IMAGE',
        'Usa una imagen JPEG, PNG o WebP estática de hasta 16 megapíxeles.',
      );
    }
    if (result.length > 1048576)
      throw new OwnerError(
        413,
        'IMAGE_TOO_LARGE',
        'La imagen procesada es demasiado grande. Prueba una fotografía más pequeña.',
      );
    return this.repository.photo(owner, id, input.version, result);
  }
}
