import { randomUUID, createHash } from 'node:crypto';
import type { z } from 'zod';
import {
  adminAccountInputSchema,
  adminPetCreateSchema,
  adminPetInputSchema,
  adminScheduleInputSchema,
  adminScheduleSchema,
  adminAccountSchema,
  type AdminSchedule,
} from '@el-flaco/contracts';
import { AdminRepository, conflict, missing, AdminError } from './repository.js';
import type { PoolClient } from 'pg';

const accountSelect = `SELECT id,"firstName","lastName",email,phone,"birthDate",role,active,"emailVerified" verified,"profileVersion" version FROM auth_user`;
export class AdminAccounts {
  constructor(readonly repo: AdminRepository) {}
  async createPet(actor: string, key: string, input: z.infer<typeof adminPetCreateSchema>) {
    return this.repo.mutation(actor, key, 'pet:create', input, [input.ownerId], async (c) => {
      const owner = (
        await c.query(
          'SELECT id FROM auth_user WHERE id=$1 AND role=\'owner\' AND active AND "emailVerified"',
          [input.ownerId],
        )
      ).rows[0];
      if (!owner) throw conflict('Selecciona un propietario activo y verificado.');
      const today = (
        await c.query("SELECT (clock_timestamp() AT TIME ZONE 'America/Managua')::date::text today")
      ).rows[0].today;
      if (input.birthDate && input.birthDate > today)
        throw new AdminError(400, 'INVALID_DATE', 'El nacimiento no puede ser futuro.');
      const id = randomUUID();
      await c.query(
        `INSERT INTO owner_pet(id,owner_id,name,species,species_other,breed,sex,birth_date,approximate_age_months,age_as_of,color,sterilized,request_key,request_hash) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,'unknown',$12,$13)`,
        [
          id,
          input.ownerId,
          input.name,
          input.species,
          input.speciesOther,
          input.breed,
          input.sex,
          input.birthDate,
          input.approximateAgeMonths,
          input.approximateAgeMonths === null ? null : today,
          input.color,
          key,
          createHash('sha256').update(JSON.stringify(input)).digest('hex'),
        ],
      );
      await this.repo.audit(c, actor, 'pet', id, input.reason, null, input, 'create');
      await c.query(
        'INSERT INTO owner_notification(id,owner_id,title,message,href) VALUES($1,$2,$3,$4,$5)',
        [
          randomUUID(),
          input.ownerId,
          'Mascota registrada',
          'Administración registró una mascota vinculada a tu cuenta. Revisa su identificación en tu portal.',
          '/propietario/mascotas/' + id,
        ],
      );
      return { id, version: 1 };
    });
  }
  async list(
    actor: string,
    scope: 'owners' | 'staff',
    q: { q: string; page: number; status: string },
  ) {
    return this.repo.read(actor, async (c) => {
      const where = `WHERE (role='owner')=$1 AND ($2='' OR position(lower($2) in lower(name||' '||email))>0) AND ($3='all' OR active=($3='active'))`;
      const params = [scope === 'owners', q.q, q.status];
      const total = Number(
        (await c.query('SELECT count(*) FROM auth_user ' + where, params)).rows[0].count,
      );
      const rows = await c.query(
        accountSelect + ' ' + where + ' ORDER BY name,id LIMIT 20 OFFSET $4',
        [...params, (q.page - 1) * 20],
      );
      return {
        items: rows.rows.map((r) => adminAccountSchema.parse(r)),
        total,
        page: q.page,
        pageSize: 20,
      };
    });
  }
  async save(
    actor: string,
    key: string,
    id: string,
    input: z.infer<typeof adminAccountInputSchema>,
  ) {
    return this.repo.mutation(actor, key, `account:${id}`, input, [id], async (c) => {
      const before = (await c.query(accountSelect + ' WHERE id=$1', [id])).rows[0];
      if (!before) throw missing();
      if (before.version !== input.version) throw conflict();
      if (
        input.birthDate >
        (
          await c.query(
            "SELECT (clock_timestamp() AT TIME ZONE 'America/Managua')::date::text today",
          )
        ).rows[0].today
      )
        throw new AdminError(400, 'INVALID_DATE', 'El nacimiento no puede ser futuro.');
      if (id === actor && (!input.active || input.role !== 'administrator'))
        throw conflict('No puedes retirar tu propio acceso administrativo.');
      if (before.role !== input.role) {
        await this.repo.noHistory(c, id);
        if (!before.verified)
          throw conflict('La cuenta debe verificar su correo antes de cambiar de rol.');
      }
      if (
        (!input.active || before.role !== input.role) &&
        (
          await c.query(
            'SELECT id FROM commerce_session WHERE cashier_id=$1 AND closed_at IS NULL',
            [id],
          )
        ).rowCount
      )
        throw conflict(
          'La cuenta tiene una caja abierta. Debe cerrarla antes de desactivar o cambiar su rol.',
        );
      if (!input.active && before.active) {
        if (
          await this.repo.hasLive(c, before.role === 'owner' ? 'owner_id' : 'veterinarian_id', id)
        )
          throw conflict('La cuenta tiene atenciones vigentes. Resuélvelas antes de desactivarla.');
      }
      if (
        before.role === 'administrator' &&
        before.active &&
        (!input.active || input.role !== 'administrator')
      ) {
        if (
          Number(
            (
              await c.query(
                'SELECT count(*) FROM auth_user WHERE role=\'administrator\' AND active AND "emailVerified" AND id<>$1',
                [id],
              )
            ).rows[0].count,
          ) === 0
        )
          throw conflict('Debe conservarse un administrador activo y verificado.');
      }
      await c.query(
        'UPDATE auth_user SET "firstName"=$2,"lastName"=$3,name=$2||\' \'||$3,phone=$4,"birthDate"=$5,role=$6,active=$7,"profileVersion"="profileVersion"+1,"updatedAt"=now() WHERE id=$1',
        [
          id,
          input.firstName,
          input.lastName,
          input.phone,
          input.birthDate,
          input.role,
          input.active,
        ],
      );
      if (before.role !== input.role)
        await c.query(
          'UPDATE agenda_veterinarian SET enabled=false,version=version+1 WHERE user_id=$1',
          [id],
        );
      if (input.role === 'veterinarian')
        await c.query(
          'INSERT INTO agenda_veterinarian(user_id,enabled) VALUES($1,false) ON CONFLICT(user_id) DO NOTHING',
          [id],
        );
      const after = (await c.query(accountSelect + ' WHERE id=$1', [id])).rows[0];
      await this.repo.audit(c, actor, 'account', id, input.reason, before, after);
      return adminAccountSchema.parse(after);
    });
  }
  async pets(actor: string, q: { q: string; page: number; status: string }) {
    return this.repo.read(actor, async (c) => {
      const where = `FROM owner_pet p JOIN auth_user u ON u.id=p.owner_id WHERE ($1='' OR position(lower($1) in lower(p.name||' '||u.name||' '||u.email))>0) AND ($2='all' OR p.active=($2='active'))`;
      const total = Number(
        (await c.query('SELECT count(*) ' + where, [q.q, q.status])).rows[0].count,
      );
      const items = (
        await c.query(
          'SELECT p.id,p.owner_id "ownerId",u.name "ownerName",p.name,p.species,p.breed,p.sex,p.color,p.active,p.version ' +
            where +
            ' ORDER BY p.name,p.id LIMIT 20 OFFSET $3',
          [q.q, q.status, (q.page - 1) * 20],
        )
      ).rows;
      return { items, total, page: q.page, pageSize: 20 };
    });
  }
  async pet(actor: string, key: string, id: string, input: z.infer<typeof adminPetInputSchema>) {
    return this.repo.mutation(actor, key, `pet:${id}`, input, [], async (c) => {
      const before = (
        await c.query(
          'SELECT id,owner_id,name,breed,sex,color,active,version FROM owner_pet WHERE id=$1 FOR UPDATE',
          [id],
        )
      ).rows[0];
      if (!before) throw missing();
      if (before.version !== input.version) throw conflict();
      await c.query(
        'UPDATE owner_pet SET name=$2,breed=$3,sex=$4,color=$5,active=$6,version=version+1,updated_at=now() WHERE id=$1',
        [id, input.name, input.breed, input.sex, input.color, input.active],
      );
      const after = { id, version: input.version + 1 };
      await this.repo.audit(c, actor, 'pet', id, input.reason, before, {
        ...input,
        ownerId: before.owner_id,
      });
      await c.query(
        'INSERT INTO owner_notification(id,owner_id,title,message,href) VALUES($1,$2,$3,$4,$5)',
        [
          randomUUID(),
          before.owner_id,
          'Datos de mascota actualizados',
          'Administración actualizó la identificación o el estado de tu mascota. Sus citas e historia se conservan.',
          '/propietario/mascotas/' + id,
        ],
      );
      return after;
    });
  }
  async schedule(c: PoolClient, id: string): Promise<AdminSchedule> {
    const row = (
      await c.query(
        'SELECT v.user_id "veterinarianId",u.name "veterinarianName",u.email "veterinarianEmail",v.version,v.enabled,v.demonstration,v.working_days "workingDays",v.breaks FROM agenda_veterinarian v JOIN auth_user u ON u.id=v.user_id WHERE v.user_id=$1',
        [id],
      )
    ).rows[0];
    if (!row) throw missing();
    const services = await c.query(
      'SELECT service_id id FROM agenda_vet_service WHERE veterinarian_id=$1 ORDER BY service_id',
      [id],
    );
    const specialties = await c.query(
      'SELECT specialty_id id FROM admin_vet_specialty WHERE veterinarian_id=$1 ORDER BY specialty_id',
      [id],
    );
    const absences = await c.query(
      'SELECT id,starts_at "startsAt",ends_at "endsAt",reason FROM agenda_absence WHERE veterinarian_id=$1 ORDER BY starts_at,id',
      [id],
    );
    return adminScheduleSchema.parse({
      ...row,
      serviceIds: services.rows.map((r) => r.id),
      specialtyIds: specialties.rows.map((r) => r.id),
      absences: absences.rows.map((r) => ({
        ...r,
        startsAt: r.startsAt.toISOString(),
        endsAt: r.endsAt.toISOString(),
      })),
    });
  }
  async getSchedule(actor: string, id: string) {
    return this.repo.read(actor, (c) => this.schedule(c, id));
  }
  async saveSchedule(
    actor: string,
    key: string,
    id: string,
    input: z.infer<typeof adminScheduleInputSchema>,
  ) {
    return this.repo.mutation(actor, key, `schedule:${id}`, input, [id], async (c) => {
      const before = await this.schedule(c, id);
      if (before.version !== input.version) throw conflict();
      const account = (
        await c.query('SELECT role,active,"emailVerified" verified FROM auth_user WHERE id=$1', [
          id,
        ])
      ).rows[0];
      if (
        account?.role !== 'veterinarian' ||
        (input.enabled && (!account.active || !account.verified))
      )
        throw conflict('El horario requiere una cuenta veterinaria activa y verificada.');
      for (const [kind, ids, old] of [
        ['services', input.serviceIds, before.serviceIds],
        ['specialties', input.specialtyIds, before.specialtyIds],
      ] as const) {
        for (const refId of new Set(ids)) {
          const ref = await this.repo.catalog(c, kind, refId);
          if (!ref.value.active && !old.includes(refId))
            throw conflict('No puedes añadir servicios o especialidades inactivos.');
        }
      }
      const live = (
        await c.query(
          `SELECT a.service_id, r.starts_at,r.ends_at,EXTRACT(DOW FROM r.starts_at AT TIME ZONE 'America/Managua')::int AS "day", (EXTRACT(HOUR FROM r.starts_at AT TIME ZONE 'America/Managua')*60)::int AS "minute" FROM agenda_appointment a CROSS JOIN LATERAL (VALUES (a.starts_at,a.ends_at),(a.proposal_start,a.proposal_end)) r(starts_at,ends_at) WHERE a.veterinarian_id=$1 AND r.starts_at IS NOT NULL AND a.status IN ('pending','confirmed','rescheduling_pending','in_consultation')`,
          [id],
        )
      ).rows;
      for (const a of live) {
        if (
          !input.enabled ||
          !input.serviceIds.includes(a.service_id) ||
          !input.workingDays.includes(a.day) ||
          input.breaks.some((b) => a.minute < b.toMinute && a.minute + 60 > b.fromMinute) ||
          input.absences.some(
            (b) => a.starts_at < new Date(b.endsAt) && a.ends_at > new Date(b.startsAt),
          )
        )
          throw conflict(
            'El cambio afecta una cita o propuesta vigente. Resuélvela antes de guardar el horario.',
          );
      }
      await c.query(
        'UPDATE agenda_veterinarian SET enabled=$2,demonstration=$3,working_days=$4,breaks=$5,version=version+1 WHERE user_id=$1',
        [
          id,
          input.enabled,
          input.demonstration,
          [...new Set(input.workingDays)],
          JSON.stringify(input.breaks),
        ],
      );
      await c.query('DELETE FROM agenda_vet_service WHERE veterinarian_id=$1', [id]);
      for (const s of new Set(input.serviceIds))
        await c.query('INSERT INTO agenda_vet_service(veterinarian_id,service_id) VALUES($1,$2)', [
          id,
          s,
        ]);
      await c.query('DELETE FROM admin_vet_specialty WHERE veterinarian_id=$1', [id]);
      for (const s of new Set(input.specialtyIds))
        await c.query(
          'INSERT INTO admin_vet_specialty(veterinarian_id,specialty_id) VALUES($1,$2)',
          [id, s],
        );
      await c.query('DELETE FROM agenda_absence WHERE veterinarian_id=$1', [id]);
      for (const a of input.absences)
        await c.query(
          'INSERT INTO agenda_absence(id,veterinarian_id,starts_at,ends_at,reason) VALUES($1,$2,$3,$4,$5)',
          [a.id, id, a.startsAt, a.endsAt, a.reason],
        );
      const after = await this.schedule(c, id);
      await this.repo.audit(c, actor, 'schedule', id, input.reason, before, after);
      return after;
    });
  }
}
