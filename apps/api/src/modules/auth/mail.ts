import { mkdir, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { randomUUID } from 'node:crypto';
import nodemailer from 'nodemailer';
import type { AppConfig } from '../../infrastructure/config.js';

export interface AuthMail {
  to: string;
  kind: 'verification' | 'reset';
  url: string;
  subject: string;
}
export function createMailer(config: AppConfig) {
  const smtp =
    config.MAIL_TRANSPORT === 'smtp'
      ? nodemailer.createTransport({
          host: config.SMTP_HOST,
          port: config.SMTP_PORT,
          secure: config.SMTP_PORT === 465,
          requireTLS: config.SMTP_PORT !== 465,
          auth: config.SMTP_USER
            ? { user: config.SMTP_USER, pass: config.SMTP_PASSWORD }
            : undefined,
        })
      : undefined;
  return async (mail: AuthMail) => {
    const text = `${mail.subject}\n\nAbre este enlace para continuar:\n${mail.url}\n\nEl enlace caduca y solo puede usarse una vez. Si no solicitaste esta acción, ignora este mensaje.\nClínica y Farmacia Veterinaria El Flaco · Prototipo académico.`;
    if (smtp) {
      await smtp.sendMail({ from: config.SMTP_FROM, to: mail.to, subject: mail.subject, text });
      return;
    }
    if (config.NODE_ENV === 'production')
      throw new Error('El buzón de desarrollo no está permitido en producción.');
    const directory = resolve(config.MAIL_OUTBOX_DIR);
    await mkdir(directory, { recursive: true });
    await writeFile(
      resolve(directory, `${Date.now()}-${randomUUID()}.json`),
      JSON.stringify(
        { ...mail, text, createdAt: new Date().toISOString(), transport: 'local-development' },
        null,
        2,
      ),
      { mode: 0o600, flag: 'wx' },
    );
  };
}
