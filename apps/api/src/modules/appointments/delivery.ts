import { mkdir, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import nodemailer from 'nodemailer';
import type { Pool } from 'pg';
import type { AppConfig } from '../../infrastructure/config.js';

export function createAgendaDelivery(pool: Pool, config: AppConfig) {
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
      : null;
  return async () => {
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      // Delivery has its own lock; it never holds the agenda scheduling lock.
      const rows = await client.query<{
        event_id: string;
        recipient: string;
        subject: string;
        message: string;
        href: string;
      }>(
        `SELECT event_id,recipient,subject,message,href FROM agenda_mail_outbox WHERE delivered_at IS NULL AND retry_at<=now() ORDER BY retry_at,event_id LIMIT 20 FOR UPDATE SKIP LOCKED`,
      );
      for (const mail of rows.rows) {
        try {
          const url = config.PUBLIC_ORIGIN + mail.href;
          const text = `${mail.subject}\n\n${mail.message}\n\nConsulta el detalle: ${url}\n\nClínica y Farmacia Veterinaria El Flaco · Agenda de pruebas. No es atención clínica real.`;
          if (smtp)
            await smtp.sendMail({
              from: config.SMTP_FROM,
              to: mail.recipient,
              subject: mail.subject,
              text,
              messageId: `<agenda-${mail.event_id}@el-flaco.invalid>`,
            });
          else {
            if (config.NODE_ENV === 'production')
              throw new Error('Local mail is not available in production.');
            await mkdir(resolve(config.MAIL_OUTBOX_DIR), { recursive: true });
            try {
              await writeFile(
                resolve(config.MAIL_OUTBOX_DIR, `appointment-${mail.event_id}.json`),
                JSON.stringify(
                  {
                    to: mail.recipient,
                    kind: 'appointment',
                    subject: mail.subject,
                    url,
                    text,
                    createdAt: new Date().toISOString(),
                    transport: 'local-development',
                  },
                  null,
                  2,
                ),
                { flag: 'wx', mode: 0o600 },
              );
            } catch (error) {
              if (
                !error ||
                typeof error !== 'object' ||
                !('code' in error) ||
                error.code !== 'EEXIST'
              )
                throw error;
            }
          }
          await client.query(
            'UPDATE agenda_mail_outbox SET delivered_at=now(),attempts=attempts+1 WHERE event_id=$1',
            [mail.event_id],
          );
        } catch {
          // No recipients, credentials or delivery errors exposed in API responses.
          await client.query(
            "UPDATE agenda_mail_outbox SET attempts=attempts+1,retry_at=now()+interval '1 minute' WHERE event_id=$1",
            [mail.event_id],
          );
        }
      }
      await client.query('COMMIT');
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  };
}
