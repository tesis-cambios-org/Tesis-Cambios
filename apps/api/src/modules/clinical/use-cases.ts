import { randomUUID } from 'node:crypto';
import sharp from 'sharp';
import type { PoolClient } from 'pg';
import { consultationContentSchema, type ConsultationContent } from '@el-flaco/contracts';
import {
  ClinicalRepository,
  ClinicalError,
  clinicalMissing,
  clinicalConflict,
  type ClinicalActor,
} from './repository.js';

const initialContent = (reason: string, symptoms: string, priority: string) =>
  consultationContentSchema.parse({
    priority,
    reason,
    symptoms,
    weightKg: null,
    temperatureC: null,
    observations: '',
    internalNotes: '',
    diagnoses: [],
    procedures: [],
    treatment: '',
    recommendations: '',
    followUpOn: null,
    prescription: [],
    prevention: [],
    examRequests: [],
  });
const localDate = (now: Date) =>
  new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Managua',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(now);
export class ClinicalUseCases {
  constructor(readonly repo: ClinicalRepository) {}
  async maintain() {
    // Only explicitly published prevention schedules generate reminders.
    // Published instructions remain available when their author leaves staff.
    const vets = (
      await this.repo.pool.query<{ veterinarian_id: string }>(
        `SELECT DISTINCT veterinarian_id FROM clinical_consultation WHERE completed_at IS NOT NULL`,
      )
    ).rows;
    for (const vet of vets)
      await this.repo.maintenance(async (client, now) => {
        const due = (
          await client.query<{ id: string; version: number; content: ConsultationContent }>(
            `SELECT c.id,p.version,p.content FROM clinical_consultation c JOIN LATERAL(SELECT version,content FROM clinical_publication WHERE consultation_id=c.id AND section='vaccines' ORDER BY version DESC LIMIT 1) p ON true WHERE c.veterinarian_id=$1 AND c.completed_at IS NOT NULL AND EXISTS(SELECT 1 FROM jsonb_array_elements(p.content->'prevention') v WHERE v->>'nextDoseOn'=$2)`,
            [vet.veterinarian_id, localDate(now)],
          )
        ).rows;
        for (const c of due)
          for (const [ordinal, p] of c.content.prevention.entries()) {
            if (p.nextDoseOn !== localDate(now)) continue;
            if (
              (
                await client.query(
                  'SELECT 1 FROM clinical_reminder WHERE consultation_id=$1 AND version=$2 AND ordinal=$3',
                  [c.id, c.version, ordinal],
                )
              ).rowCount
            )
              continue;
            const row = await this.repo.consultation(client, vet.veterinarian_id, c.id, true);
            await this.repo.event(
              client,
              row,
              null,
              'prevention_reminder',
              'Hoy es la fecha de próxima dosis indicada por tu veterinario. Revisa el documento publicado; este aviso no crea una cita.',
              true,
              'vaccines',
            );
            await client.query(
              `INSERT INTO clinical_reminder(consultation_id,version,ordinal,event_id) SELECT $1,$2,$3,id FROM agenda_event WHERE appointment_id=$4 AND action='prevention_reminder' ORDER BY version DESC LIMIT 1`,
              [c.id, c.version, ordinal, row.appointment_id],
            );
          }
      });
  }
  async get(vet: string, id: string) {
    return this.repo.transaction({ id: vet, role: 'veterinarian' }, async (client) =>
      this.repo.dto(client, await this.repo.consultation(client, vet, id), vet),
    );
  }
  async start(vet: string, appointment: string, version: number, key: string, noShow?: string) {
    return this.repo.mutation(
      { id: vet, role: 'veterinarian' },
      key,
      `start:${appointment}`,
      { version, noShow },
      async (client, now) => {
        const a = (
          await client.query<{
            id: string;
            pet_id: string;
            veterinarian_id: string;
            version: number;
            status: string;
            starts_at: Date;
            ends_at: Date;
            reason: string;
            observations: string;
            urgency: string;
            owner_id: string;
            code: string;
          }>(
            `SELECT a.* FROM agenda_appointment a JOIN agenda_veterinarian v ON v.user_id=a.veterinarian_id WHERE a.id=$1 AND a.veterinarian_id=$2 AND v.enabled FOR UPDATE OF a`,
            [appointment, vet],
          )
        ).rows[0];
        if (!a) throw clinicalMissing();
        if (a.version !== version || a.status !== 'confirmed') throw clinicalConflict();
        if (a.starts_at > now || (noShow && a.ends_at > now))
          throw clinicalConflict(
            noShow
              ? 'Registra la ausencia después de terminar el bloque de la cita.'
              : 'La atención puede iniciarse a partir del horario confirmado.',
          );
        if (noShow) {
          const eventId = randomUUID();
          await client.query(
            "UPDATE agenda_appointment SET status='no_show',resolution_reason=$2,version=version+1 WHERE id=$1",
            [appointment, noShow],
          );
          await client.query('DELETE FROM agenda_reservation WHERE appointment_id=$1', [
            appointment,
          ]);
          await client.query(
            'INSERT INTO agenda_event(id,appointment_id,actor_id,action,message,version,snapshot) VALUES($1,$2,$3,$4,$5,$6,$7)',
            [
              eventId,
              appointment,
              vet,
              'no_show',
              noShow,
              version + 1,
              JSON.stringify({ status: 'no_show' }),
            ],
          );
          await client.query(
            'INSERT INTO owner_notification(id,owner_id,title,message,href) VALUES($1,$2,$3,$4,$5)',
            [
              randomUUID(),
              a.owner_id,
              a.code + ' · Ausencia registrada',
              'El veterinario registró la ausencia a esta cita.',
              '/propietario/citas/' + appointment,
            ],
          );
          await client.query(
            'INSERT INTO agenda_mail_outbox(event_id,recipient,subject,message,href) SELECT $1,email,$2,$3,$4 FROM auth_user WHERE id=$5',
            [
              eventId,
              a.code + ' · Ausencia registrada',
              'El veterinario registró la ausencia a esta cita.',
              '/propietario/citas/' + appointment,
              a.owner_id,
            ],
          );
          return { id: appointment, status: 'no_show' };
        }
        const id = randomUUID();
        await client.query(
          'INSERT INTO clinical_consultation(id,appointment_id,pet_id,veterinarian_id,content) VALUES($1,$2,$3,$4,$5)',
          [
            id,
            appointment,
            a.pet_id,
            vet,
            JSON.stringify(initialContent(a.reason, a.observations, a.urgency)),
          ],
        );
        await client.query(
          "UPDATE agenda_appointment SET status='in_consultation',pending_until=NULL WHERE id=$1",
          [appointment],
        );
        const row = await this.repo.consultation(client, vet, id, true);
        await this.repo.revision(client, row, vet, 'Inicio de consulta');
        await this.repo.event(
          client,
          row,
          vet,
          'consultation_started',
          'Atención iniciada por el veterinario responsable.',
        );
        return this.repo.dto(client, row, vet);
      },
    );
  }
  private async validateContent(
    client: PoolClient,
    content: ConsultationContent,
    now: Date,
    previous: ConsultationContent,
  ) {
    for (const d of content.diagnoses) {
      const diagnosis = (
        await client.query<{ name: string; code: string; active: boolean }>(
          'SELECT name,code,active FROM clinical_diagnosis_catalog WHERE id=$1',
          [d.catalogId],
        )
      ).rows[0];
      const old = previous.diagnoses.find(
        (x) => x.catalogId === d.catalogId && x.certainty === d.certainty && x.detail === d.detail,
      );
      if (!diagnosis || (!diagnosis.active && !old))
        throw new ClinicalError(400, 'INVALID_DIAGNOSIS', 'Selecciona un diagnóstico habilitado.');
      d.name = old?.name ?? diagnosis.name;
      d.code = old?.code ?? diagnosis.code;
      if (d.catalogId === '20000000-0000-4000-8000-000000000003' && !d.detail)
        throw new ClinicalError(
          400,
          'DIAGNOSIS_DETAIL_REQUIRED',
          'Describe el diagnóstico especificado.',
        );
    }
    for (const p of content.procedures) {
      const service = (
        await client.query<{ name: string; active: boolean }>(
          'SELECT name,active FROM agenda_service WHERE id=$1',
          [p.serviceId],
        )
      ).rows[0];
      const old = previous.procedures.find(
        (x) =>
          x.serviceId === p.serviceId &&
          x.quantity === p.quantity &&
          x.observations === p.observations,
      );
      if (!service || (!service.active && !old))
        throw new ClinicalError(
          400,
          'INVALID_PROCEDURE',
          'Selecciona un procedimiento habilitado.',
        );
      p.name = old?.name ?? service.name;
    }
    if (content.prevention.some((p) => p.appliedOn > localDate(now)))
      throw new ClinicalError(
        400,
        'FUTURE_APPLICATION',
        'No registres una aplicación en una fecha futura.',
      );
  }
  async save(
    vet: string,
    id: string,
    input: { version: number; content: ConsultationContent; reason?: string },
    key: string,
    finalize = false,
  ) {
    return this.repo.mutation(
      { id: vet, role: 'veterinarian' },
      key,
      `save:${id}:${finalize}`,
      input,
      async (client, now) => {
        const before = await this.repo.consultation(client, vet, id, true);
        if (before.version !== input.version) throw clinicalConflict();
        if (before.completed_at && (finalize || !input.reason))
          throw clinicalConflict('Una consulta finalizada requiere una corrección con motivo.');
        if (!before.completed_at && input.reason)
          throw clinicalConflict(
            'Guarda el borrador antes de finalizar; las correcciones son para consultas cerradas.',
          );
        await this.validateContent(client, input.content, now, before.content);
        if (
          before.completed_at &&
          before.content.examRequests.some(
            (exam, i) => JSON.stringify(exam) !== JSON.stringify(input.content.examRequests[i]),
          )
        )
          throw clinicalConflict(
            'Conserva las solicitudes de examen emitidas. Puedes añadir nuevas solicitudes mediante una corrección.',
          );
        await client.query(
          'UPDATE clinical_consultation SET content=$2,version=version+1,completed_at=COALESCE(completed_at,$3) WHERE id=$1',
          [id, JSON.stringify(input.content), finalize ? now : null],
        );
        const row = await this.repo.consultation(client, vet, id, true);
        await this.repo.revision(
          client,
          row,
          vet,
          input.reason ?? (finalize ? 'Finalización de consulta' : 'Guardado de borrador'),
        );
        if (row.completed_at) {
          for (const [ordinal, exam] of input.content.examRequests.entries())
            await client.query(
              'INSERT INTO clinical_exam_request(id,consultation_id,ordinal,type,observations) VALUES($1,$2,$3,$4,$5) ON CONFLICT(consultation_id,ordinal) DO NOTHING',
              [randomUUID(), id, ordinal, exam.type, exam.observations],
            );
        }
        if (finalize) {
          await client.query("UPDATE agenda_appointment SET status='completed' WHERE id=$1", [
            row.appointment_id,
          ]);
          await client.query('DELETE FROM agenda_reservation WHERE appointment_id=$1', [
            row.appointment_id,
          ]);
        }
        await this.repo.event(
          client,
          row,
          vet,
          finalize
            ? 'consultation_completed'
            : input.reason
              ? 'consultation_corrected'
              : 'consultation_saved',
          finalize
            ? 'Atención finalizada. Documentos pendientes de publicación autorizada.'
            : input.reason
              ? 'Corrección clínica auditada.'
              : 'Borrador clínico actualizado.',
        );
        return this.repo.dto(client, row, vet);
      },
    );
  }
  async publish(
    vet: string,
    id: string,
    input: { version: number; section: 'history' | 'prescriptions' | 'vaccines' | 'exams' },
    key: string,
  ) {
    return this.repo.mutation(
      { id: vet, role: 'veterinarian' },
      key,
      `publish:${id}`,
      input,
      async (client, now) => {
        const row = await this.repo.consultation(client, vet, id, true);
        if (row.version !== input.version || !row.completed_at)
          throw clinicalConflict('Finaliza la consulta y actualiza su versión antes de publicar.');
        const c = row.content;
        const content =
          input.section === 'history'
            ? {
                priority: c.priority,
                reason: c.reason,
                symptoms: c.symptoms,
                weightKg: c.weightKg,
                temperatureC: c.temperatureC,
                observations: c.observations,
                diagnoses: c.diagnoses,
                procedures: c.procedures,
                treatment: c.treatment,
                recommendations: c.recommendations,
                followUpOn: c.followUpOn,
              }
            : input.section === 'prescriptions'
              ? { prescription: c.prescription }
              : input.section === 'vaccines'
                ? { prevention: c.prevention }
                : { examRequests: c.examRequests };
        const inserted = await client.query(
          'INSERT INTO clinical_publication(id,consultation_id,version,section,responsible_id,content) VALUES($1,$2,$3,$4,$5,$6) ON CONFLICT(consultation_id,version,section) DO NOTHING RETURNING id',
          [randomUUID(), id, row.version, input.section, vet, JSON.stringify(content)],
        );
        let changed = !!inserted.rowCount;
        if (input.section === 'exams')
          changed =
            !!(
              await client.query(
                'UPDATE clinical_exam_result SET published_at=$2 WHERE exam_request_id IN(SELECT id FROM clinical_exam_request WHERE consultation_id=$1) AND published_at IS NULL',
                [id, now],
              )
            ).rowCount || changed;
        if (changed)
          await this.repo.event(
            client,
            row,
            vet,
            'clinical_published',
            'El veterinario responsable publicó un documento clínico para tu mascota.',
            true,
            input.section,
          );
        return this.repo.dto(client, row, vet);
      },
    );
  }
  async pharmacy(vet: string, id: string, version: number, key: string) {
    return this.repo.mutation(
      { id: vet, role: 'veterinarian' },
      key,
      `pharmacy:${id}`,
      { version },
      async (client) => {
        const row = await this.repo.consultation(client, vet, id, true);
        if (!row.completed_at || row.version !== version || !row.content.prescription.length)
          throw clinicalConflict('Finaliza una consulta con receta antes de solicitar farmacia.');
        const inserted = await client.query(
          'INSERT INTO clinical_pharmacy_request(id,consultation_id,version,responsible_id,prescription) VALUES($1,$2,$3,$4,$5) ON CONFLICT(consultation_id,version) DO NOTHING RETURNING id',
          [randomUUID(), id, version, vet, JSON.stringify(row.content.prescription)],
        );
        if (inserted.rowCount)
          await this.repo.event(
            client,
            row,
            vet,
            'pharmacy_requested',
            'Solicitud de farmacia registrada; no implica despacho, venta ni consumo.',
          );
        return this.repo.dto(client, row, vet);
      },
    );
  }
  async upload(
    vet: string,
    id: string,
    input: {
      version: number;
      examRequestId: string;
      performedOn: string;
      observations: string;
      filename: string;
      contentType: string;
      data: string;
    },
    key: string,
  ) {
    // Authorize before expensive binary decoding and again inside the write transaction.
    await this.repo.transaction({ id: vet, role: 'veterinarian' }, (client) =>
      this.repo.consultation(client, vet, id, true),
    );
    if (!/^[A-Za-z0-9+/]+={0,2}$/.test(input.data) || input.data.length % 4 !== 0)
      throw new ClinicalError(400, 'INVALID_FILE', 'El archivo no es válido.');
    let bytes: Buffer = Buffer.from(input.data, 'base64');
    if (bytes.length > 5242880)
      throw new ClinicalError(413, 'FILE_TOO_LARGE', 'Usa archivos de hasta 5 MiB.');
    let contentType = 'application/pdf';
    if (input.contentType === 'application/pdf') {
      if (
        !bytes.subarray(0, 5).equals(Buffer.from('%PDF-')) ||
        !bytes.subarray(-1024).includes(Buffer.from('%%EOF'))
      )
        throw new ClinicalError(
          400,
          'INVALID_FILE',
          'El archivo no tiene estructura PDF reconocible.',
        );
    } else {
      try {
        const image = sharp(bytes, { limitInputPixels: 16_000_000, animated: false });
        const meta = await image.metadata();
        if (
          meta.format !==
            (
              { 'image/jpeg': 'jpeg', 'image/png': 'png', 'image/webp': 'webp' } as Record<
                string,
                string
              >
            )[input.contentType] ||
          (meta.pages ?? 1) > 1
        )
          throw Error('format');
        bytes = await image
          .rotate()
          .resize(2400, 2400, { fit: 'inside', withoutEnlargement: true })
          .webp({ quality: 90 })
          .toBuffer();
        contentType = 'image/webp';
      } catch {
        throw new ClinicalError(
          400,
          'INVALID_FILE',
          'Usa PDF o una imagen estática JPEG, PNG o WebP de hasta 16 megapíxeles.',
        );
      }
    }
    if (bytes.length > 5242880)
      throw new ClinicalError(413, 'FILE_TOO_LARGE', 'El resultado procesado supera 5 MiB.');
    return this.repo.mutation(
      { id: vet, role: 'veterinarian' },
      key,
      `result:${id}`,
      input,
      async (client, now) => {
        const row = await this.repo.consultation(client, vet, id, true);
        if (row.version !== input.version || !row.completed_at)
          throw clinicalConflict('Finaliza la consulta y actualiza antes de añadir resultados.');
        if (input.performedOn > localDate(now))
          throw new ClinicalError(
            400,
            'FUTURE_RESULT',
            'La fecha del resultado no puede ser futura.',
          );
        if (
          !(
            await client.query(
              'SELECT 1 FROM clinical_exam_request WHERE id=$1 AND consultation_id=$2',
              [input.examRequestId, id],
            )
          ).rowCount
        )
          throw clinicalMissing();
        await client.query(
          'INSERT INTO clinical_exam_result(id,exam_request_id,responsible_id,performed_on,observations,filename,content_type,data) VALUES($1,$2,$3,$4,$5,$6,$7,$8)',
          [
            randomUUID(),
            input.examRequestId,
            vet,
            input.performedOn,
            input.observations,
            input.filename.replace(/\.[^.]+$/, '') +
              (contentType === 'application/pdf' ? '.pdf' : '.webp'),
            contentType,
            bytes,
          ],
        );
        await this.repo.event(
          client,
          row,
          vet,
          'exam_result_added',
          'Resultado incorporado de forma privada, pendiente de publicación.',
        );
        return this.repo.dto(client, row, vet);
      },
    );
  }
  async download(actor: ClinicalActor, id: string) {
    return this.repo.transaction(actor, async (client) => {
      const result = (
        await client.query<{
          data: Buffer;
          content_type: string;
          consultation_id: string;
          owner_id: string;
          published_at: Date | null;
        }>(
          `SELECT r.data,r.content_type,r.published_at,q.consultation_id,a.owner_id FROM clinical_exam_result r JOIN clinical_exam_request q ON q.id=r.exam_request_id JOIN clinical_consultation c ON c.id=q.consultation_id JOIN agenda_appointment a ON a.id=c.appointment_id WHERE r.id=$1`,
          [id],
        )
      ).rows[0];
      if (!result) throw clinicalMissing();
      if (actor.role === 'owner') {
        if (result.owner_id !== actor.id || !result.published_at) throw clinicalMissing();
      } else await this.repo.consultation(client, actor.id, result.consultation_id);
      return result;
    });
  }
}
