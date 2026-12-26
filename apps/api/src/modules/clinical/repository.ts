import { createHash, randomUUID } from 'node:crypto';
import type { Pool, PoolClient } from 'pg';
import { consultationSchema, type ConsultationContent } from '@el-flaco/contracts';

export class ClinicalError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
  ) {
    super(message);
  }
}
export const clinicalMissing = () =>
  new ClinicalError(404, 'NOT_FOUND', 'Este registro no está disponible para tu cuenta.');
export const clinicalConflict = (message = 'El registro cambió. Actualiza antes de continuar.') =>
  new ClinicalError(409, 'CLINICAL_CONFLICT', message);
export type ClinicalActor = { id: string; role: 'owner' | 'veterinarian' };
export type ClinicalRow = {
  id: string;
  appointment_id: string;
  pet_id: string;
  veterinarian_id: string;
  version: number;
  content: ConsultationContent;
  started_at: Date;
  completed_at: Date | null;
  code: string;
  pet_name: string;
  veterinarian_name: string;
  owner_id: string;
};
export const consultationSelect = `SELECT c.*,a.code,a.owner_id,p.name pet_name,u.name veterinarian_name
 FROM clinical_consultation c JOIN agenda_appointment a ON a.id=c.appointment_id
 JOIN owner_pet p ON p.id=c.pet_id JOIN auth_user u ON u.id=c.veterinarian_id`;
export class ClinicalRepository {
  constructor(readonly pool: Pool) {}
  // Worker-only transaction: published reminders survive staff deactivation.
  // No HTTP route invokes this method or grants a system actor to a session.
  async maintenance<T>(run: (client: PoolClient, now: Date) => Promise<T>) {
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      await client.query("SELECT pg_advisory_xact_lock(hashtext('el-flaco-agenda-v1'))");
      const now = (await client.query<{ now: Date }>('SELECT clock_timestamp() now')).rows[0]!.now;
      const result = await run(client, now);
      await client.query('COMMIT');
      return result;
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  }
  async transaction<T>(actor: ClinicalActor, run: (client: PoolClient, now: Date) => Promise<T>) {
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      const account = await client.query(
        'SELECT id FROM auth_user WHERE id=$1 AND role=$2 AND active AND "emailVerified" FOR SHARE',
        [actor.id, actor.role],
      );
      if (!account.rowCount)
        throw new ClinicalError(403, 'FORBIDDEN', 'Tu cuenta ya no tiene acceso.');
      // Same lock/order as agenda: clinical start/finalize cannot race owner changes.
      await client.query("SELECT pg_advisory_xact_lock(hashtext('el-flaco-agenda-v1'))");
      const now = (await client.query<{ now: Date }>('SELECT clock_timestamp() now')).rows[0]!.now;
      const result = await run(client, now);
      await client.query('COMMIT');
      return result;
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  }
  async mutation<T>(
    actor: ClinicalActor,
    key: string,
    operation: string,
    input: unknown,
    run: (client: PoolClient, now: Date) => Promise<T>,
  ): Promise<T> {
    return this.transaction(actor, async (client, now) => {
      const hash = createHash('sha256').update(JSON.stringify({ operation, input })).digest('hex');
      const old = await client.query<{ hash: string; result: T }>(
        'SELECT hash,result FROM clinical_request WHERE actor_id=$1 AND key=$2',
        [actor.id, key],
      );
      if (old.rows[0]) {
        if (old.rows[0].hash !== hash)
          throw clinicalConflict('Este intento ya se utilizó con otros datos.');
        return old.rows[0].result;
      }
      const result = await run(client, now);
      await client.query(
        'INSERT INTO clinical_request(actor_id,key,hash,result) VALUES($1,$2,$3,$4)',
        [actor.id, key, hash, JSON.stringify(result)],
      );
      return result;
    });
  }
  async fullAccess(client: PoolClient, vet: string, pet: string) {
    return !!(
      await client.query(
        `SELECT 1 FROM agenda_appointment WHERE pet_id=$1 AND veterinarian_id=$2 AND status IN ('confirmed','in_consultation') LIMIT 1`,
        [pet, vet],
      )
    ).rowCount;
  }
  async consultation(
    client: PoolClient,
    vet: string,
    id: string,
    edit = false,
  ): Promise<ClinicalRow> {
    const row = (await client.query<ClinicalRow>(consultationSelect + ' WHERE c.id=$1', [id]))
      .rows[0];
    if (
      !row ||
      (row.veterinarian_id !== vet && (edit || !(await this.fullAccess(client, vet, row.pet_id))))
    )
      throw clinicalMissing();
    return row;
  }
  async dto(client: PoolClient, row: ClinicalRow, vet: string) {
    const revisions = await client.query(
      'SELECT version,reason,content,created_at AS "createdAt" FROM clinical_revision WHERE consultation_id=$1 ORDER BY version',
      [row.id],
    );
    const publications = await client.query(
      'SELECT section,version,published_at AS "publishedAt" FROM clinical_publication WHERE consultation_id=$1 ORDER BY published_at',
      [row.id],
    );
    const requests = await client.query(
      'SELECT id,type,observations FROM clinical_exam_request WHERE consultation_id=$1 ORDER BY ordinal',
      [row.id],
    );
    const results = await client.query(
      `SELECT r.id,r.exam_request_id AS "examRequestId",q.type,to_char(r.performed_on,'YYYY-MM-DD') AS "performedOn",r.observations,r.filename,r.content_type AS "contentType",r.published_at AS "publishedAt",r.created_at AS "createdAt" FROM clinical_exam_result r JOIN clinical_exam_request q ON q.id=r.exam_request_id WHERE q.consultation_id=$1 ORDER BY r.created_at`,
      [row.id],
    );
    const pharmacy = await client.query(
      'SELECT id,version,created_at AS "createdAt",status FROM clinical_pharmacy_request WHERE consultation_id=$1 ORDER BY created_at',
      [row.id],
    );
    const serialize = (value: unknown) => JSON.parse(JSON.stringify(value)) as unknown;
    return consultationSchema.parse(
      serialize({
        id: row.id,
        appointmentId: row.appointment_id,
        code: row.code,
        petId: row.pet_id,
        petName: row.pet_name,
        veterinarianId: row.veterinarian_id,
        veterinarianName: row.veterinarian_name,
        status: row.completed_at ? 'completed' : 'in_consultation',
        version: row.version,
        content: row.content,
        startedAt: row.started_at,
        completedAt: row.completed_at,
        canEdit: row.veterinarian_id === vet,
        revisions: revisions.rows,
        publications: publications.rows,
        examRequests: requests.rows,
        results: results.rows,
        pharmacyRequests: pharmacy.rows,
      }),
    );
  }
  async revision(client: PoolClient, row: ClinicalRow, actor: string, reason: string) {
    await client.query(
      'INSERT INTO clinical_revision(consultation_id,version,actor_id,content,reason) VALUES($1,$2,$3,$4,$5)',
      [row.id, row.version, actor, JSON.stringify(row.content), reason],
    );
  }
  async event(
    client: PoolClient,
    row: ClinicalRow,
    actor: string | null,
    action: string,
    message: string,
    notify = false,
    section = 'history',
  ) {
    const a = (
      await client.query<{ version: number; status: string }>(
        'UPDATE agenda_appointment SET version=version+1 WHERE id=$1 RETURNING version,status',
        [row.appointment_id],
      )
    ).rows[0]!;
    const id = randomUUID();
    await client.query(
      'INSERT INTO agenda_event(id,appointment_id,actor_id,action,message,version,snapshot) VALUES($1,$2,$3,$4,$5,$6,$7)',
      [
        id,
        row.appointment_id,
        actor,
        action,
        message,
        a.version,
        JSON.stringify({ status: a.status, consultationId: row.id, clinicalVersion: row.version }),
      ],
    );
    if (!notify) return;
    const href = `/propietario/mascotas/${row.pet_id}/registros/${section}`;
    const title = `${row.code} · Documento clínico disponible`;
    await client.query(
      'INSERT INTO owner_notification(id,owner_id,title,message,href) VALUES($1,$2,$3,$4,$5)',
      [randomUUID(), row.owner_id, title, message, href],
    );
    await client.query(
      'INSERT INTO agenda_mail_outbox(event_id,recipient,subject,message,href) SELECT $1,email,$2,$3,$4 FROM auth_user WHERE id=$5',
      [id, title, message, href, row.owner_id],
    );
  }
}
