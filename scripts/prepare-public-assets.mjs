import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { resolve, join } from 'node:path';
import { tmpdir } from 'node:os';
import { createHash } from 'node:crypto';
import sharp from 'sharp';

const root = resolve(import.meta.dirname, '..');
const names = [
  'hero-dog',
  'hero-cat',
  'hero-rabbit',
  'care-guinea-pig',
  'vet-javier',
  'vet-sofia',
  'vet-roberto',
  'vet-camila',
  'clinic',
];
const input = resolve(root, process.argv[2] ?? '.asset-sources');
const destination = resolve(root, 'apps/web/public/assets/images');
await mkdir(destination, { recursive: true });
const results = [];
const previews = [];
for (let index = 0; index < names.length; index++) {
  const name = names[index];
  const original = await readFile(join(input, `${name}.png`));
  const metadata = await sharp(original).metadata();
  const variants = [];
  for (const width of [
    640,
    name.startsWith('hero-') ? 1536 : name.startsWith('vet-') ? 1024 : 1280,
  ]) {
    const { data, info } = await sharp(original)
      .rotate()
      .resize({ width, withoutEnlargement: true })
      .webp({ quality: 82, effort: 5 })
      .toBuffer({ resolveWithObject: true });
    const filename = `${name}-${width}.webp`;
    await writeFile(resolve(destination, filename), data);
    variants.push({
      path: `/assets/images/${filename}`,
      width: info.width,
      height: info.height,
      bytes: data.length,
      sha256: createHash('sha256').update(data).digest('hex'),
    });
  }
  const thumbnail = await sharp(original)
    .resize(360, 240, { fit: 'cover', position: 'attention' })
    .png()
    .toBuffer();
  const label = Buffer.from(
    `<svg width="360" height="30"><rect width="360" height="30" fill="#252f36"/><text x="10" y="21" fill="white" font-size="16">${name}</text></svg>`,
  );
  const tile = await sharp({ create: { width: 360, height: 270, channels: 3, background: '#fff' } })
    .composite([
      { input: thumbnail, top: 0, left: 0 },
      { input: label, top: 240, left: 0 },
    ])
    .png()
    .toBuffer();
  previews.push({ input: tile, top: Math.floor(index / 3) * 270, left: (index % 3) * 360 });
  results.push({
    name,
    provenance:
      'Generado con la herramienta integrada image_gen, 12/12/2026. Ilustración para prototipo; no representa personal, pacientes o instalaciones reales. Prompts: docs/PUBLIC_IMAGE_PROMPTS.md.',
    original: {
      width: metadata.width,
      height: metadata.height,
      bytes: original.length,
      sha256: createHash('sha256').update(original).digest('hex'),
    },
    variants,
  });
  console.log(`${name}: ${variants.reduce((sum, item) => sum + item.bytes, 0)} bytes`);
}
await sharp(join(input, 'hero-dog.png'))
  .resize(1200, 630, { fit: 'cover' })
  .webp({ quality: 82 })
  .toFile(join(destination, 'social-preview.webp'));
await writeFile(resolve(root, 'docs/PUBLIC_ASSETS.json'), JSON.stringify(results, null, 2) + '\n');
const previewPath = join(tmpdir(), 'el-flaco-phase2-assets.png');
await sharp({ create: { width: 1080, height: 810, channels: 3, background: '#fff' } })
  .composite(previews)
  .png()
  .toFile(previewPath);
console.log(`Preview: ${previewPath}`);
