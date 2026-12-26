import { createHash, randomUUID } from 'node:crypto';
import type { Pool, PoolClient } from 'pg';
import {
  bookingSchema,
  type Booking,
  type BookingInput,
  type BookingAction,
  type BookingStatus,
} from '@el-flaco/contracts';
import type { AppConfig } from '../../infrastructure/config.js';
import {
  appointmentSlot,
  availableAppointmentSlots,
  ownerChangeWithinDeadline,
  temporaryHoldDeadline,
  type AppointmentInterval,
  type SchedulingPolicy,
} from './scheduling.js';

export class AgendaError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
  ) {
    super(message);
  }
}
const missing = () => new AgendaError(404, 'NOT_FOUND', 'No encontramos esta cita en tu cuenta.');
const invalidState = () =>
  new AgendaError(
    409,
    'STATE_CONFLICT',
    'La cita ya no permite esta acción. Recarga para comprobar su estado.',
  );
const businessDate = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'America/Managua',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});
type Actor = { id: string; role: 'owner' | 'veterinarian' };
type DbBooking = {
  id: string;
  code: string;
  owner_id: string;
  pet_id: string;
  service_id: string;
  veterinarian_id: string;
  pet_name: string;
  pet_active: boolean;
  service_name: string;
  veterinarian_name: string;
  demonstration: boolean;
  starts_at: Date;
  ends_at: Date;
  status: BookingStatus;
  urgency: Booking['urgency'];
  reason: string;
  observations: string;
  resolution_reason: string | null;
  pending_until: Date | null;
  original_status: 'pending' | 'confirmed' | null;
  proposal_start: Date | null;
  proposal_end: Date | null;
  proposal_until: Date | null;
  proposal_reason: string | null;
  version: number;
  created_at: Date;
  history: { id: string; action: string; message: string; createdAt: string }[];
};
const select = `SELECT a.*,p.name AS pet_name,p.active AS pet_active,s.name AS service_name,u.name AS veterinarian_name,
 (s.demonstration OR v.demonstration) AS demonstration,
 COALESCE((SELECT jsonb_agg(jsonb_build_object('id',e.id,'action',e.action,'message',e.message,'createdAt',e.created_at) ORDER BY e.created_at,e.id) FROM agenda_event e WHERE e.appointment_id=a.id),'[]'::jsonb) AS history
 FROM agenda_appointment a JOIN owner_pet p ON p.id=a.pet_id JOIN agenda_service s ON s.id=a.service_id
 JOIN agenda_veterinarian v ON v.user_id=a.veterinarian_id JOIN auth_user u ON u.id=a.veterinarian_id`;
function dto(row: DbBooking, now: Date): Booking {
  return bookingSchema.parse({
    id: row.id,
    code: row.code,
    petId: row.pet_id,
    petName: row.pet_name,
    petActive: row.pet_active,
    serviceId: row.service_id,
    serviceName: row.service_name,
    veterinarianId: row.veterinarian_id,
    veterinarianName: row.veterinarian_name,
    startsAt: row.starts_at.toISOString(),
    endsAt: row.ends_at.toISOString(),
    status: row.status,
    urgency: row.urgency,
    reason: row.reason,
    observations: row.observations,
    resolutionReason: row.resolution_reason,
    pendingUntil: row.pending_until?.toISOString() ?? null,
    version: row.version,
    proposal: row.proposal_start
      ? {
          startsAt: row.proposal_start.toISOString(),
          endsAt: row.proposal_end!.toISOString(),
          expiresAt: row.proposal_until!.toISOString(),
          reason: row.proposal_reason,
        }
      : null,
    history: row.history.map((event) => ({
      ...event,
      createdAt: new Date(event.createdAt).toISOString(),
    })),
    canChange:
      ['pending', 'confirmed', 'rescheduling_pending'].includes(row.status) &&
      ownerChangeWithinDeadline(row.starts_at, now),
    canRespond:
      row.status === 'rescheduling_pending' && row.proposal_until! > now && row.starts_at > now,
    demonstration: row.demonstration,
    createdAt: row.created_at.toISOString(),
  });
}
export class AgendaRepository {
  constructor(
    readonly pool: Pool,
    readonly config: AppConfig,
  ) {}

  private async transaction<T>(
    actor: Actor | null,
    run: (client: PoolClient, now: Date) => Promise<T>,
    sweep = true,
  ): Promise<T> {
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      if (actor) {
        const user = await client.query(
          `SELECT id FROM auth_user WHERE id=$1 AND role=$2 AND active AND "emailVerified" FOR SHARE`,
          [actor.id, actor.role],
        );
        if (!user.rowCount)
          throw new AgendaError(
            403,
            'FORBIDDEN',
            'Tu cuenta ya no tiene permiso para esta acción.',
          );
      }
      // One branch and fixed-hour blocks: serialize mutations/expiry consistently.
      // Database unique constraints independently reject duplicate vet/pet slots.
      await client.query("SELECT pg_advisory_xact_lock(hashtext('el-flaco-agenda-v1'))");
      const now = (await client.query<{ now: Date }>('SELECT clock_timestamp() AS now')).rows[0]!
        .now;
      if (sweep) await this.expire(client, now);
      const result = await run(client, now);
      await client.query('COMMIT');
      return result;
    } catch (error) {
      await client.query('ROLLBACK');
      if (error && typeof error === 'object' && 'code' in error && error.code === '23505')
        throw new AgendaError(
          409,
          'SLOT_UNAVAILABLE',
          'Ese horario acaba de ocuparse para el veterinario o la mascota. Elige otro.',
        );
      throw error;
    } finally {
      client.release();
    }
  }
  private async row(client: PoolClient, id: string): Promise<DbBooking> {
    const result = await client.query<DbBooking>(select + ' WHERE a.id=$1', [id]);
    if (!result.rows[0]) throw missing();
    return result.rows[0];
  }
  private async scoped(client: PoolClient, actor: Actor, id: string) {
    const result = await client.query(
      'SELECT id FROM agenda_appointment WHERE id=$1 AND ' +
        (actor.role === 'owner' ? 'owner_id' : 'veterinarian_id') +
        '=$2',
      [id, actor.id],
    );
    if (!result.rowCount) throw missing();
    return this.row(client, id);
  }
  private async event(
    client: PoolClient,
    row: DbBooking,
    actor: string | null,
    action: string,
    message: string,
  ) {
    const eventId = randomUUID();
    const snapshot = {
      status: row.status,
      startsAt: row.starts_at,
      endsAt: row.ends_at,
      pendingUntil: row.pending_until,
      proposalStartsAt: row.proposal_start,
      proposalEndsAt: row.proposal_end,
      proposalUntil: row.proposal_until,
      proposalReason: row.proposal_reason,
      resolutionReason: row.resolution_reason,
    };
    const inserted = await client.query(
      'INSERT INTO agenda_event(id,appointment_id,actor_id,action,message,version,snapshot) VALUES($1,$2,$3,$4,$5,$6,$7) ON CONFLICT(appointment_id,version,action) DO NOTHING RETURNING id',
      [eventId, row.id, actor, action, message, row.version, JSON.stringify(snapshot)],
    );
    if (!inserted.rowCount) return;
    const href = '/propietario/citas/' + row.id;
    const title = `${row.code} · ${action === 'reminder' ? 'Recordatorio de cita' : 'Actualización de cita'}`;
    await client.query(
      'INSERT INTO owner_notification(id,owner_id,title,message,href) VALUES($1,$2,$3,$4,$5)',
      [randomUUID(), row.owner_id, title, message, href],
    );
    await client.query(
      'INSERT INTO agenda_mail_outbox(event_id,recipient,subject,message,href) SELECT $1,email,$2,$3,$4 FROM auth_user WHERE id=$5',
      [eventId, title, message, href, row.owner_id],
    );
  }
  private async expire(client: PoolClient, now: Date) {
    const due = await client.query<{ id: string }>(
      `SELECT id FROM agenda_appointment WHERE
      (status='pending' AND pending_until<=$1) OR
      (status='rescheduling_pending' AND (proposal_until<=$1 OR (original_status='pending' AND pending_until<=$1))) ORDER BY id`,
      [now],
    );
    for (const item of due.rows) {
      const before = await this.row(client, item.id);
      const cancel =
        before.status === 'pending' ||
        (before.original_status === 'pending' && before.pending_until! <= now);
      if (cancel) {
        await client.query(
          `UPDATE agenda_appointment SET status='cancelled',resolution_reason='Reserva temporal vencida',version=version+1,
          proposal_start=NULL,proposal_end=NULL,proposal_until=NULL,proposal_reason=NULL,original_status=NULL WHERE id=$1`,
          [item.id],
        );
        await client.query('DELETE FROM agenda_reservation WHERE appointment_id=$1', [item.id]);
      } else {
        await this.restoreProposal(client, before);
      }
      await this.event(
        client,
        await this.row(client, item.id),
        null,
        cancel ? 'expired' : 'proposal_expired',
        cancel
          ? 'La solicitud venció sin confirmación y se liberó el horario.'
          : 'La propuesta venció; se conserva el horario original.',
      );
    }
  }
  private async restoreProposal(client: PoolClient, row: DbBooking) {
    await client.query(
      "DELETE FROM agenda_reservation WHERE appointment_id=$1 AND kind='proposal'",
      [row.id],
    );
    await client.query(
      `UPDATE agenda_appointment SET status=original_status,original_status=NULL,proposal_start=NULL,proposal_end=NULL,proposal_until=NULL,proposal_reason=NULL,version=version+1 WHERE id=$1`,
      [row.id],
    );
  }
  async maintain() {
    await this.transaction(null, async (client, now) => {
      const due = await client.query<{ id: string }>(
        `SELECT id FROM agenda_appointment WHERE status='confirmed' AND starts_at>$1 AND starts_at<=$1+interval '24 hours' ORDER BY id`,
        [now],
      );
      for (const item of due.rows)
        await this.event(
          client,
          await this.row(client, item.id),
          null,
          'reminder',
          'Tu cita confirmada comienza en las próximas 24 horas. Revisa la fecha y el horario en Mis citas.',
        );
    });
  }
  async catalog() {
    const [services, vets] = await Promise.all([
      this.pool.query(
        'SELECT id,slug,name,demonstration,duration_minutes AS "durationMinutes" FROM agenda_service WHERE active ORDER BY name,id',
      ),
      this.pool.query(
        `SELECT u.id,u.name,v.demonstration,array_agg(s.service_id ORDER BY s.service_id) AS "serviceIds" FROM agenda_veterinarian v JOIN auth_user u ON u.id=v.user_id JOIN agenda_vet_service s ON s.veterinarian_id=u.id JOIN agenda_service c ON c.id=s.service_id AND c.active WHERE v.enabled AND u.active AND u."emailVerified" AND u.role='veterinarian' GROUP BY u.id,v.demonstration ORDER BY u.name,u.id`,
      ),
    ]);
    return {
      services: services.rows,
      veterinarians: vets.rows,
      policy: {
        timeZone: 'America/Managua',
        pendingHours: this.config.AGENDA_PENDING_HOURS,
        proposalHours: this.config.AGENDA_PROPOSAL_HOURS,
        horizonDays: this.config.AGENDA_HORIZON_DAYS,
        demonstration: true,
      },
    };
  }
  private async validateSelection(
    client: PoolClient,
    owner: string,
    pet: string,
    vet: string,
    service: string,
    requireActive = true,
  ): Promise<SchedulingPolicy> {
    const petRow = await client.query<{ active: boolean }>(
      'SELECT active FROM owner_pet WHERE id=$1 AND owner_id=$2 FOR SHARE',
      [pet, owner],
    );
    if (!petRow.rows[0])
      throw new AgendaError(404, 'NOT_FOUND', 'No encontramos esa mascota en tu cuenta.');
    if (requireActive && !petRow.rows[0].active)
      throw new AgendaError(
        409,
        'PET_INACTIVE',
        'Reactiva la mascota antes de solicitar un horario nuevo. Sus citas existentes se conservan.',
      );
    // Roster/account changes share the agenda lock. Avoid locking a different
    // user's account here after that lock; administrators lock accounts first.
    const result = await client.query<{
      working_days: number[];
      breaks: SchedulingPolicy['breaks'];
    }>(
      `SELECT v.working_days,v.breaks FROM agenda_veterinarian v JOIN auth_user u ON u.id=v.user_id JOIN agenda_vet_service vs ON vs.veterinarian_id=v.user_id JOIN agenda_service s ON s.id=vs.service_id WHERE v.user_id=$1 AND s.id=$2 AND s.active AND v.enabled AND u.role='veterinarian' AND u.active AND u."emailVerified" FOR SHARE OF v,s`,
      [vet, service],
    );
    if (!result.rows[0])
      throw new AgendaError(
        409,
        'VETERINARIAN_UNAVAILABLE',
        'El veterinario o servicio ya no está habilitado para esta solicitud.',
      );
    return { workingDays: result.rows[0].working_days, breaks: result.rows[0].breaks };
  }
  private async slots(
    client: PoolClient,
    now: Date,
    input: { date: string; petId: string; veterinarianId: string },
    policy: SchedulingPolicy,
    excludeId?: string,
  ) {
    const lastDate = new Date(now.getTime() + this.config.AGENDA_HORIZON_DAYS * 86400000);
    if (input.date < businessDate.format(now) || input.date > businessDate.format(lastDate))
      return [];
    const first = appointmentSlot(input.date, 8);
    const last = appointmentSlot(input.date, 16);
    const busy = await client.query<{ starts_at: Date; ends_at: Date }>(
      `SELECT starts_at,ends_at FROM agenda_reservation WHERE (veterinarian_id=$1 OR pet_id=$2) AND starts_at<$4 AND ends_at>$3 AND ($5::uuid IS NULL OR appointment_id<>$5)
      UNION ALL SELECT starts_at,ends_at FROM agenda_absence WHERE veterinarian_id=$1 AND starts_at<$4 AND ends_at>$3`,
      [input.veterinarianId, input.petId, first.startsAt, last.endsAt, excludeId ?? null],
    );
    return availableAppointmentSlots(
      input.date,
      policy,
      busy.rows.map((row) => ({ startsAt: row.starts_at, endsAt: row.ends_at })),
      now,
    ).filter(
      (slot) =>
        slot.startsAt.getTime() <= now.getTime() + this.config.AGENDA_HORIZON_DAYS * 86400000,
    );
  }
  async availability(
    owner: string,
    input: { petId: string; serviceId: string; veterinarianId: string; date: string },
  ) {
    return this.transaction({ id: owner, role: 'owner' }, async (client, now) => {
      const policy = await this.validateSelection(
        client,
        owner,
        input.petId,
        input.veterinarianId,
        input.serviceId,
      );
      const slots = await this.slots(client, now, input, policy);
      return {
        date: input.date,
        serverNow: now.toISOString(),
        slots: slots.map((slot) => ({
          hour: Number(
            new Intl.DateTimeFormat('en', {
              timeZone: 'America/Managua',
              hour: 'numeric',
              hourCycle: 'h23',
            }).format(slot.startsAt),
          ),
          startsAt: slot.startsAt.toISOString(),
          endsAt: slot.endsAt.toISOString(),
        })),
      };
    });
  }
  async changeAvailability(actor: Actor, id: string, date: string) {
    return this.transaction(actor, async (client, now) => {
      const row = await this.scoped(client, actor, id);
      const policy = await this.validateSelection(
        client,
        row.owner_id,
        row.pet_id,
        row.veterinarian_id,
        row.service_id,
      );
      const slots = await this.slots(
        client,
        now,
        { date, petId: row.pet_id, veterinarianId: row.veterinarian_id },
        policy,
      );
      const formatter = new Intl.DateTimeFormat('en', {
        timeZone: 'America/Managua',
        hour: 'numeric',
        hourCycle: 'h23',
      });
      return {
        date,
        serverNow: now.toISOString(),
        slots: slots.map((slot) => ({
          hour: Number(formatter.format(slot.startsAt)),
          startsAt: slot.startsAt.toISOString(),
          endsAt: slot.endsAt.toISOString(),
        })),
      };
    });
  }
  private async validateHeldSlot(client: PoolClient, row: DbBooking, now: Date, startsAt: Date) {
    const policy = await this.validateSelection(
      client,
      row.owner_id,
      row.pet_id,
      row.veterinarian_id,
      row.service_id,
      false,
    );
    const formatter = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'America/Managua',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    });
    const slots = await this.slots(
      client,
      now,
      { date: formatter.format(startsAt), petId: row.pet_id, veterinarianId: row.veterinarian_id },
      policy,
      row.id,
    );
    if (!slots.some((slot) => slot.startsAt.getTime() === startsAt.getTime()))
      throw new AgendaError(
        409,
        'SLOT_UNAVAILABLE',
        'El horario reservado dejó de estar habilitado. Conservamos la cita; contacta a la clínica.',
      );
  }
  private async reserve(
    client: PoolClient,
    row: DbBooking,
    kind: 'original' | 'proposal',
    slot: AppointmentInterval,
  ) {
    await client.query(
      'INSERT INTO agenda_reservation(appointment_id,kind,veterinarian_id,pet_id,starts_at,ends_at) VALUES($1,$2,$3,$4,$5,$6)',
      [row.id, kind, row.veterinarian_id, row.pet_id, slot.startsAt, slot.endsAt],
    );
  }
  private async freeSlot(
    client: PoolClient,
    now: Date,
    row: { owner_id: string; pet_id: string; veterinarian_id: string; service_id: string },
    date: string,
    hour: number,
  ) {
    const policy = await this.validateSelection(
      client,
      row.owner_id,
      row.pet_id,
      row.veterinarian_id,
      row.service_id,
    );
    const available = await this.slots(
      client,
      now,
      { date, petId: row.pet_id, veterinarianId: row.veterinarian_id },
      policy,
    );
    const desired = available.find(
      (slot) =>
        Number(
          new Intl.DateTimeFormat('en', {
            timeZone: 'America/Managua',
            hour: 'numeric',
            hourCycle: 'h23',
          }).format(slot.startsAt),
        ) === hour,
    );
    if (!desired)
      throw new AgendaError(
        409,
        'SLOT_UNAVAILABLE',
        'Ese horario no está disponible. Actualiza la disponibilidad y elige otro.',
      );
    return desired;
  }
  private async replay(client: PoolClient, actor: string, key: string, hash: string) {
    const found = await client.query<{ request_hash: string; result: Booking }>(
      'SELECT request_hash,result FROM agenda_request WHERE actor_id=$1 AND request_key=$2',
      [actor, key],
    );
    if (!found.rows[0]) return null;
    if (found.rows[0].request_hash !== hash)
      throw new AgendaError(
        409,
        'IDEMPOTENCY_CONFLICT',
        'Este intento ya se usó con otros datos. Recarga antes de enviar una operación nueva.',
      );
    return bookingSchema.parse(found.rows[0].result);
  }
  private async remember(
    client: PoolClient,
    actor: string,
    key: string,
    hash: string,
    result: Booking,
  ) {
    await client.query(
      'INSERT INTO agenda_request(actor_id,request_key,request_hash,appointment_id,result) VALUES($1,$2,$3,$4,$5)',
      [actor, key, hash, result.id, JSON.stringify(result)],
    );
    return result;
  }
  async create(owner: string, input: BookingInput, key: string) {
    return this.transaction({ id: owner, role: 'owner' }, async (client, now) => {
      const hash = createHash('sha256')
        .update(JSON.stringify({ operation: 'create', ...input }))
        .digest('hex');
      const replay = await this.replay(client, owner, key, hash);
      if (replay) return replay;
      const slot = await this.freeSlot(
        client,
        now,
        {
          owner_id: owner,
          pet_id: input.petId,
          veterinarian_id: input.veterinarianId,
          service_id: input.serviceId,
        },
        input.date,
        input.hour,
      );
      const id = randomUUID();
      await client.query(
        `INSERT INTO agenda_appointment(id,code,owner_id,pet_id,service_id,veterinarian_id,starts_at,ends_at,status,reason,observations,urgency,pending_until)
        VALUES($1,'CIT-'||to_char($6::timestamptz AT TIME ZONE 'America/Managua','YYYY')||'-'||nextval('agenda_code_sequence')::text,$2,$3,$4,$5,$6,$7,'pending',$8,$9,$10,$11)`,
        [
          id,
          owner,
          input.petId,
          input.serviceId,
          input.veterinarianId,
          slot.startsAt,
          slot.endsAt,
          input.reason,
          input.observations,
          input.urgency,
          temporaryHoldDeadline(slot.startsAt, now, this.config.AGENDA_PENDING_HOURS * 60),
        ],
      );
      let row = await this.row(client, id);
      await this.reserve(client, row, 'original', slot);
      await this.event(
        client,
        row,
        owner,
        'requested',
        'Solicitud recibida. El horario queda reservado temporalmente, pendiente de confirmación veterinaria.',
      );
      row = await this.row(client, id);
      return this.remember(client, owner, key, hash, dto(row, now));
    });
  }
  async get(actor: Actor, id: string) {
    return this.transaction(actor, async (client, now) =>
      dto(await this.scoped(client, actor, id), now),
    );
  }
  async list(actor: Actor, query: { page: number; status: string }) {
    return this.transaction(actor, async (client, now) => {
      const scope = actor.role === 'owner' ? 'owner_id' : 'veterinarian_id';
      const where = ` WHERE a.${scope}=$1 AND ($2='all' OR a.status=$2)`;
      const rows = await client.query<DbBooking>(
        select + where + ' ORDER BY a.starts_at DESC,a.id LIMIT 12 OFFSET $3',
        [actor.id, query.status, (query.page - 1) * 12],
      );
      const count = await client.query<{ total: string }>(
        'SELECT count(*) AS total FROM agenda_appointment a' + where,
        [actor.id, query.status],
      );
      return {
        items: rows.rows.map((row) => dto(row, now)),
        total: Number(count.rows[0]!.total),
        page: query.page,
        pageSize: 12,
      };
    });
  }
  async act(actor: Actor, id: string, input: BookingAction, key: string) {
    return this.transaction(actor, async (client, now) => {
      const hash = createHash('sha256')
        .update(JSON.stringify({ id, ...input }))
        .digest('hex');
      const replay = await this.replay(client, actor.id, key, hash);
      if (replay) return replay;
      const row = await this.scoped(client, actor, id);
      const ownerActions = ['cancel', 'reschedule', 'accept_proposal', 'decline_proposal'];
      if ((actor.role === 'owner') !== ownerActions.includes(input.action))
        throw new AgendaError(403, 'FORBIDDEN', 'Tu rol no puede realizar esta acción.');
      if (row.version !== input.version)
        throw new AgendaError(
          409,
          'VERSION_CONFLICT',
          'La cita cambió en otra pestaña. Recarga antes de continuar.',
        );
      const active = ['pending', 'confirmed', 'rescheduling_pending'].includes(row.status);
      if (!active || row.starts_at <= now) throw invalidState();
      let message = '';
      if (input.action === 'cancel' || input.action === 'reschedule') {
        if (!ownerChangeWithinDeadline(row.starts_at, now))
          throw new AgendaError(
            409,
            'CHANGE_DEADLINE',
            'Faltan menos de 24 horas. Contacta directamente a la clínica para solicitar un cambio.',
          );
      }
      if (input.action === 'cancel' || input.action === 'reject') {
        if (input.action === 'reject' && row.status !== 'pending') throw invalidState();
        await client.query(
          `UPDATE agenda_appointment SET status=$2,resolution_reason=$3,version=version+1,proposal_start=NULL,proposal_end=NULL,proposal_until=NULL,proposal_reason=NULL,original_status=NULL WHERE id=$1`,
          [id, input.action === 'cancel' ? 'cancelled' : 'rejected', input.reason],
        );
        await client.query('DELETE FROM agenda_reservation WHERE appointment_id=$1', [id]);
        message =
          input.action === 'cancel'
            ? 'El propietario canceló la cita. Se liberó el horario.'
            : 'El veterinario rechazó la solicitud. Revisa el motivo en el detalle.';
      } else if (input.action === 'confirm') {
        if (row.status !== 'pending') throw invalidState();
        await this.validateHeldSlot(client, row, now, row.starts_at);
        await client.query(
          `UPDATE agenda_appointment SET status='confirmed',pending_until=NULL,version=version+1 WHERE id=$1`,
          [id],
        );
        message = 'El veterinario confirmó tu cita.';
      } else if (input.action === 'propose' || input.action === 'reschedule') {
        if (!['pending', 'confirmed'].includes(row.status)) throw invalidState();
        const slot = await this.freeSlot(client, now, row, input.date, input.hour);
        if (input.action === 'propose') {
          const until = temporaryHoldDeadline(
            new Date(Math.min(row.starts_at.getTime(), slot.startsAt.getTime())),
            now,
            this.config.AGENDA_PROPOSAL_HOURS * 60,
          );
          await client.query(
            `UPDATE agenda_appointment SET original_status=status,status='rescheduling_pending',proposal_start=$2,proposal_end=$3,proposal_until=$4,proposal_reason=$5,version=version+1 WHERE id=$1`,
            [id, slot.startsAt, slot.endsAt, until, input.reason],
          );
          await this.reserve(client, row, 'proposal', slot);
          message =
            'El veterinario propuso otro horario. Ambos bloques se conservan temporalmente hasta tu respuesta o vencimiento.';
        } else {
          await client.query('DELETE FROM agenda_reservation WHERE appointment_id=$1', [id]);
          await client.query(
            `UPDATE agenda_appointment SET starts_at=$2,ends_at=$3,status='pending',pending_until=$4,resolution_reason=NULL,version=version+1 WHERE id=$1`,
            [
              id,
              slot.startsAt,
              slot.endsAt,
              temporaryHoldDeadline(slot.startsAt, now, this.config.AGENDA_PENDING_HOURS * 60),
            ],
          );
          await this.reserve(client, row, 'original', slot);
          message =
            'Cambiaste el horario. La cita requiere una nueva confirmación veterinaria; se liberó el bloque anterior.';
        }
      } else {
        if (row.status !== 'rescheduling_pending' || row.proposal_until! <= now)
          throw invalidState();
        if (input.action === 'accept_proposal') {
          await this.validateHeldSlot(client, row, now, row.proposal_start!);
          await client.query(
            "DELETE FROM agenda_reservation WHERE appointment_id=$1 AND kind='original'",
            [id],
          );
          await client.query(
            "UPDATE agenda_reservation SET kind='original' WHERE appointment_id=$1",
            [id],
          );
          await client.query(
            `UPDATE agenda_appointment SET starts_at=proposal_start,ends_at=proposal_end,status='confirmed',pending_until=NULL,original_status=NULL,proposal_start=NULL,proposal_end=NULL,proposal_until=NULL,proposal_reason=NULL,version=version+1 WHERE id=$1`,
            [id],
          );
          message =
            'Aceptaste el horario propuesto. La cita queda confirmada y se liberó el horario anterior.';
        } else {
          await this.restoreProposal(client, row);
          message = 'Rechazaste el cambio. Se conserva el horario y estado originales.';
        }
      }
      const updated = await this.row(client, id);
      await this.event(client, updated, actor.id, input.action, message);
      return this.remember(client, actor.id, key, hash, dto(await this.row(client, id), now));
    });
  }
}
