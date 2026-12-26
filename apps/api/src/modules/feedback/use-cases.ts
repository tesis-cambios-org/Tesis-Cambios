import { createHash, randomUUID } from 'node:crypto';
import type { PoolClient, Pool } from 'pg';
import type { z } from 'zod';
import {
  feedbackRecordSchema,
  feedbackListSchema,
  feedbackEventsSchema,
  publicReviewsSchema,
  type feedbackQuerySchema,
  type feedbackCreateSchema,
  type feedbackActionSchema,
} from '@el-flaco/contracts';
import { AdminRepository, conflict, missing } from '../administration/repository.js';
import { ClinicalRepository } from '../clinical/repository.js';

export type FeedbackActor = { id: string; role: 'owner' | 'administrator' };
const select = `SELECT f.id,f.kind,f.title,f.body,f.score,a.code "appointmentCode",v.name "veterinarianName",f.first_name "firstName",f.status,f.version,f.created_at "createdAt" FROM feedback_case f LEFT JOIN agenda_appointment a ON a.id=f.appointment_id LEFT JOIN auth_user v ON v.id=f.veterinarian_id`;
const record = (row: Record<string, unknown>) =>
  feedbackRecordSchema.parse({ ...row, createdAt: (row.createdAt as Date).toISOString() });
async function get(c: PoolClient, actor: FeedbackActor, id: string) {
  const row = (
    await c.query(select + ` WHERE f.id=$1 AND ($2::text='administrator' OR f.owner_id=$3)`, [
      id,
      actor.role,
      actor.id,
    ])
  ).rows[0];
  if (!row) throw missing();
  return record(row);
}
export class FeedbackUseCases {
  readonly admin: AdminRepository;
  readonly owner: ClinicalRepository;
  constructor(readonly pool: Pool) {
    this.admin = new AdminRepository(pool);
    this.owner = new ClinicalRepository(pool);
  }
  private read<T>(actor: FeedbackActor, run: (c: PoolClient) => Promise<T>) {
    return actor.role === 'administrator'
      ? this.admin.read(actor.id, run, true)
      : this.owner.transaction({ id: actor.id, role: 'owner' }, run);
  }
  list(actor: FeedbackActor, q: z.infer<typeof feedbackQuerySchema>) {
    return this.read(actor, async (c) => {
      const values = [q.kind, q.status ?? null, actor.role, actor.id];
      const where = ` WHERE f.kind=$1 AND ($2::text IS NULL OR f.status=$2) AND ($3::text='administrator' OR f.owner_id=$4)`;
      const total = Number(
        (await c.query('SELECT count(*) FROM feedback_case f' + where, values)).rows[0].count,
      );
      const rows = (
        await c.query(select + where + ' ORDER BY f.created_at DESC,f.id LIMIT 20 OFFSET $5', [
          ...values,
          (q.page - 1) * 20,
        ])
      ).rows;
      return feedbackListSchema.parse({
        items: rows.map(record),
        total,
        page: q.page,
        pageSize: 20,
      });
    });
  }
  detail(actor: FeedbackActor, id: string) {
    return this.read(actor, (c) => get(c, actor, id));
  }
  events(actor: FeedbackActor, id: string, page: number) {
    return this.read(actor, async (c) => {
      await get(c, actor, id);
      const total = Number(
        (await c.query('SELECT count(*) FROM feedback_event WHERE case_id=$1', [id])).rows[0].count,
      );
      const rows = (
        await c.query(
          `SELECT e.version,CASE WHEN u.role='owner' THEN 'Propietario' ELSE 'Administración' END actor,e.status,e.message,e.created_at "createdAt" FROM feedback_event e JOIN auth_user u ON u.id=e.actor_id WHERE e.case_id=$1 ORDER BY e.version DESC LIMIT 20 OFFSET $2`,
          [id, (page - 1) * 20],
        )
      ).rows;
      return feedbackEventsSchema.parse({
        items: rows.map((r) => ({ ...r, createdAt: r.createdAt.toISOString() })),
        total,
        page,
        pageSize: 20,
      });
    });
  }
  create(ownerId: string, key: string, input: z.infer<typeof feedbackCreateSchema>) {
    const actor = { id: ownerId, role: 'owner' as const };
    return this.owner.transaction(actor, async (c) => {
      const hash = createHash('sha256').update(JSON.stringify(input)).digest('hex');
      const old = (
        await c.query('SELECT hash,result FROM feedback_request WHERE actor_id=$1 AND key=$2', [
          ownerId,
          key,
        ])
      ).rows[0];
      if (old) {
        if (old.hash !== hash) throw conflict('La clave de reintento pertenece a otro envío.');
        return feedbackRecordSchema.parse(old.result);
      }
      const code = input.appointmentCode?.trim();
      const appointment = code
        ? (
            await c.query(
              `SELECT a.id,a.veterinarian_id,EXISTS(SELECT 1 FROM clinical_consultation cc WHERE cc.appointment_id=a.id AND cc.completed_at IS NOT NULL) completed FROM agenda_appointment a WHERE a.code=$1 AND a.owner_id=$2`,
              [code, ownerId],
            )
          ).rows[0]
        : null;
      if ((code && !appointment) || (input.kind === 'review' && !appointment?.completed))
        throw missing();
      if (
        input.kind === 'review' &&
        (
          await c.query("SELECT id FROM feedback_case WHERE appointment_id=$1 AND kind='review'", [
            appointment.id,
          ])
        ).rowCount
      )
        throw conflict('Ya enviaste una valoración para esta consulta.');
      const id = randomUUID();
      await c.query(
        `INSERT INTO feedback_case(id,kind,owner_id,appointment_id,veterinarian_id,first_name,title,body,score) VALUES($1,$2,$3,$4,$5,'',$6,$7,$8)`,
        [
          id,
          input.kind,
          ownerId,
          appointment?.id ?? null,
          appointment?.veterinarian_id ?? null,
          input.kind === 'review' ? 'Valoración de atención' : input.title,
          input.body,
          input.kind === 'review' ? input.score : null,
        ],
      );
      await c.query(
        `INSERT INTO feedback_event(id,case_id,actor_id,version,status,message) VALUES($1,$2,$3,1,'pending','Solicitud recibida')`,
        [randomUUID(), id, ownerId],
      );
      const result = await get(c, actor, id);
      await c.query('INSERT INTO feedback_request(actor_id,key,hash,result) VALUES($1,$2,$3,$4)', [
        ownerId,
        key,
        hash,
        JSON.stringify(result),
      ]);
      return result;
    });
  }
  act(actor: string, key: string, id: string, input: z.infer<typeof feedbackActionSchema>) {
    return this.admin.mutation(actor, key, 'feedback-action', { id, ...input }, [], async (c) => {
      const current = await get(c, { id: actor, role: 'administrator' }, id);
      if (current.version !== input.version) throw conflict();
      const valid =
        current.kind === 'review'
          ? ['approved', 'hidden'].includes(input.status) && input.status !== current.status
          : (current.status === 'pending' && ['pending', 'in_review'].includes(input.status)) ||
            (current.status === 'in_review' && ['in_review', 'resolved'].includes(input.status)) ||
            (current.status === 'resolved' && input.status === 'in_review');
      if (!valid)
        throw conflict(
          'La transición no está permitida. Para resolver una queja, pásala primero a revisión; para reabrir, indica el motivo.',
        );
      await c.query(
        'INSERT INTO feedback_event(id,case_id,actor_id,version,status,message) VALUES($1,$2,$3,$4,$5,$6)',
        [randomUUID(), id, actor, current.version + 1, input.status, input.message],
      );
      await c.query('UPDATE feedback_case SET status=$2,version=version+1 WHERE id=$1', [
        id,
        input.status,
      ]);
      await this.admin.audit(
        c,
        actor,
        'feedback',
        id,
        'Gestión de opinión o queja',
        { status: current.status, version: current.version },
        { status: input.status, version: current.version + 1 },
      );
      await c.query(
        `INSERT INTO owner_notification(id,owner_id,title,message,href) SELECT $1,owner_id,'Actualización de opinión o queja','Administración ha actualizado tu solicitud. Consulta la respuesta y el historial.',$2 FROM feedback_case WHERE id=$3`,
        [randomUUID(), '/propietario/opiniones/' + id, id],
      );
      return get(c, { id: actor, role: 'administrator' }, id);
    });
  }
  async published(page: number) {
    const c = await this.pool.connect();
    try {
      await c.query('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY');
      const summary = (
        await c.query(
          "SELECT count(*)::int total,round(avg(score),2)::float8 average FROM feedback_case WHERE kind='review' AND status='approved'",
        )
      ).rows[0];
      const items = (
        await c.query(
          `SELECT f.first_name "firstName",v.name "veterinarianName",f.score,f.body comment FROM feedback_case f JOIN auth_user v ON v.id=f.veterinarian_id WHERE f.kind='review' AND f.status='approved' ORDER BY f.created_at DESC,f.id LIMIT 20 OFFSET $1`,
          [(page - 1) * 20],
        )
      ).rows;
      await c.query('COMMIT');
      return publicReviewsSchema.parse({ ...summary, items, page, pageSize: 20 });
    } catch (e) {
      await c.query('ROLLBACK');
      throw e;
    } finally {
      c.release();
    }
  }
}
