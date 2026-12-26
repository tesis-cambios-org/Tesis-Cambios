import { randomUUID, createHash } from 'node:crypto';
import type { Pool, PoolClient } from 'pg';
import {
  petSchema,
  ownerProfileSchema,
  type PetInput,
  type Pet,
  type OwnerProfile,
} from '@el-flaco/contracts';

export class OwnerError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
  ) {
    super(message);
  }
}
export const missing = () =>
  new OwnerError(404, 'NOT_FOUND', 'No encontramos este registro en tu cuenta.');
const conflict = () =>
  new OwnerError(
    409,
    'VERSION_CONFLICT',
    'Este registro cambió en otra pestaña. Recarga los datos antes de guardar.',
  );
const columns = `id,name,species,species_other AS "speciesOther",breed,sex,birth_date::text AS "birthDate",approximate_age_months AS "approximateAgeMonths",age_as_of::text AS "ageAsOf",color,markings,allergies,sterilized,observations,active,version,(photo IS NOT NULL) AS "hasPhoto",created_at AS "createdAt",updated_at AS "updatedAt"`;
function pet(row: Record<string, unknown>): Pet {
  return petSchema.parse({
    ...row,
    createdAt: (row.createdAt as Date).toISOString(),
    updatedAt: (row.updatedAt as Date).toISOString(),
  });
}
const profileColumns = `"firstName","lastName",email,"emailVerified",phone,"birthDate","profileVersion" AS version,"createdAt" AS "memberSince"`;
function profile(row: Record<string, unknown>) {
  return ownerProfileSchema.parse({ ...row, memberSince: (row.memberSince as Date).toISOString() });
}

export class OwnerRepository {
  constructor(readonly pool: Pool) {}
  private async transaction<T>(owner: string, run: (client: PoolClient) => Promise<T>) {
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      const allowed = await client.query(
        `SELECT id FROM auth_user WHERE id=$1 AND role='owner' AND active AND "emailVerified" FOR SHARE`,
        [owner],
      );
      if (!allowed.rowCount)
        throw new OwnerError(
          403,
          'FORBIDDEN',
          'Tu cuenta ya no tiene permiso para realizar esta acción.',
        );
      const result = await run(client);
      await client.query('COMMIT');
      return result;
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  }
  private async event(
    client: PoolClient,
    owner: string,
    entity: string,
    id: string,
    action: string,
    before: unknown,
    after: unknown,
    title: string,
    message: string,
    href: string,
  ) {
    await client.query(
      'INSERT INTO owner_audit(id,owner_id,entity_type,entity_id,action,before_data,after_data) VALUES($1,$2,$3,$4,$5,$6,$7)',
      [randomUUID(), owner, entity, id, action, JSON.stringify(before), JSON.stringify(after)],
    );
    await client.query(
      'INSERT INTO owner_notification(id,owner_id,title,message,href) VALUES($1,$2,$3,$4,$5)',
      [randomUUID(), owner, title, message, href],
    );
  }
  async getProfile(owner: string): Promise<OwnerProfile> {
    const result = await this.pool.query(
      `SELECT ${profileColumns} FROM auth_user WHERE id=$1 AND role='owner' AND active AND "emailVerified"`,
      [owner],
    );
    if (!result.rows[0]) throw missing();
    return profile(result.rows[0]);
  }
  async updateProfile(
    owner: string,
    input: Pick<OwnerProfile, 'firstName' | 'lastName' | 'phone' | 'birthDate' | 'version'>,
  ) {
    // Acquire the exclusive user lock first; no SHARE->UPDATE upgrade when two tabs save together.
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      const found = await client.query(
        `SELECT ${profileColumns} FROM auth_user WHERE id=$1 AND role='owner' AND active AND "emailVerified" FOR UPDATE`,
        [owner],
      );
      if (!found.rows[0]) throw missing();
      const before = profile(found.rows[0]);
      if (before.version !== input.version) throw conflict();
      const result = await client.query(
        `UPDATE auth_user SET "firstName"=$2,"lastName"=$3,name=$2||' '||$3,phone=$4,"birthDate"=$5,"profileVersion"="profileVersion"+1,"updatedAt"=now() WHERE id=$1 RETURNING ${profileColumns}`,
        [owner, input.firstName, input.lastName, input.phone, input.birthDate],
      );
      const after = profile(result.rows[0]);
      await this.event(
        client,
        owner,
        'profile',
        owner,
        'profile_updated',
        before,
        after,
        'Perfil actualizado',
        'Se guardaron los datos de tu perfil.',
        '/propietario/perfil',
      );
      await client.query('COMMIT');
      return after;
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  }
  async getPet(owner: string, id: string) {
    const result = await this.pool.query(
      `SELECT ${columns} FROM owner_pet WHERE id=$1 AND owner_id=$2`,
      [id, owner],
    );
    if (!result.rows[0]) throw missing();
    return pet(result.rows[0]);
  }
  async list(
    owner: string,
    query: { page: number; status: string; search: string; species?: string },
  ) {
    const where = `owner_id=$1 AND ($2='all' OR active=($2='active')) AND position(lower($3) in lower(name))>0 AND ($4::text IS NULL OR species=$4)`;
    const values = [owner, query.status, query.search, query.species ?? null];
    const [count, rows] = await Promise.all([
      this.pool.query(`SELECT count(*)::int AS total FROM owner_pet WHERE ${where}`, values),
      this.pool.query(
        `SELECT ${columns} FROM owner_pet WHERE ${where} ORDER BY created_at DESC,id DESC LIMIT 12 OFFSET $5`,
        [...values, (query.page - 1) * 12],
      ),
    ]);
    return {
      items: rows.rows.map(pet),
      total: count.rows[0].total as number,
      page: query.page,
      pageSize: 12,
    };
  }
  async summary(owner: string) {
    const result = await this.pool.query(
      `SELECT (SELECT count(*)::int FROM owner_pet WHERE owner_id=$1 AND active) AS "activePets",(SELECT count(*)::int FROM owner_pet WHERE owner_id=$1 AND NOT active) AS "inactivePets",(SELECT count(*)::int FROM owner_notification WHERE owner_id=$1 AND read_at IS NULL) AS "unreadNotifications"`,
      [owner],
    );
    return result.rows[0];
  }
  async create(owner: string, input: PetInput, key: string) {
    const hash = createHash('sha256').update(JSON.stringify(input)).digest('hex');
    return this.transaction(owner, async (client) => {
      await client.query('SELECT pg_advisory_xact_lock(hashtextextended($1,2))', [
        `${owner}:${key}`,
      ]);
      const existing = await client.query(
        `SELECT ${columns},request_hash FROM owner_pet WHERE owner_id=$1 AND request_key=$2`,
        [owner, key],
      );
      if (existing.rows[0]) {
        if (existing.rows[0].request_hash !== hash)
          throw new OwnerError(
            409,
            'IDEMPOTENCY_CONFLICT',
            'Ese intento ya guardó otros datos. Abre de nuevo el formulario.',
          );
        return pet(existing.rows[0]);
      }
      const values = this.values(input);
      const result = await client.query(
        `INSERT INTO owner_pet(id,owner_id,name,species,species_other,breed,sex,birth_date,approximate_age_months,age_as_of,color,markings,allergies,sterilized,observations,request_key,request_hash) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,CASE WHEN $9::integer IS NULL THEN NULL ELSE (now() AT TIME ZONE 'America/Managua')::date END,$10,$11,$12,$13,$14,$15,$16) RETURNING ${columns}`,
        [randomUUID(), owner, ...values, key, hash],
      );
      const after = pet(result.rows[0]);
      await this.event(
        client,
        owner,
        'pet',
        after.id,
        'pet_created',
        null,
        after,
        'Mascota registrada',
        `${after.name} ya tiene su perfil en tu cuenta.`,
        `/propietario/mascotas/${after.id}`,
      );
      return after;
    });
  }
  private values(input: PetInput) {
    return [
      input.name,
      input.species,
      input.species === 'other' ? input.speciesOther : '',
      input.breed,
      input.sex,
      input.birthDate,
      input.approximateAgeMonths,
      input.color,
      input.markings,
      input.allergies,
      input.sterilized,
      input.observations,
    ];
  }
  private async locked(
    client: PoolClient,
    owner: string,
    id: string,
    version: number,
    allowInactive = false,
  ) {
    const result = await client.query(
      `SELECT ${columns} FROM owner_pet WHERE id=$1 AND owner_id=$2 FOR UPDATE`,
      [id, owner],
    );
    if (!result.rows[0]) throw missing();
    const current = pet(result.rows[0]);
    if (current.version !== version) throw conflict();
    if (!allowInactive && !current.active)
      throw new OwnerError(
        409,
        'PET_INACTIVE',
        'Reactiva la mascota antes de modificar su perfil.',
      );
    return current;
  }
  async update(owner: string, id: string, input: PetInput & { version: number }) {
    return this.transaction(owner, async (client) => {
      const before = await this.locked(client, owner, id, input.version);
      const result = await client.query(
        `UPDATE owner_pet SET name=$3,species=$4,species_other=$5,breed=$6,sex=$7,birth_date=$8,approximate_age_months=$9,age_as_of=CASE WHEN $9::integer IS NULL THEN NULL WHEN approximate_age_months IS DISTINCT FROM $9 THEN (now() AT TIME ZONE 'America/Managua')::date ELSE age_as_of END,color=$10,markings=$11,allergies=$12,sterilized=$13,observations=$14,version=version+1,updated_at=now() WHERE id=$1 AND owner_id=$2 RETURNING ${columns}`,
        [id, owner, ...this.values(input)],
      );
      const after = pet(result.rows[0]);
      await this.event(
        client,
        owner,
        'pet',
        id,
        'pet_updated',
        before,
        after,
        'Datos de mascota actualizados',
        `Se actualizó el perfil de ${after.name}.`,
        `/propietario/mascotas/${id}`,
      );
      return after;
    });
  }
  async status(owner: string, id: string, input: { active: boolean; version: number }) {
    return this.transaction(owner, async (client) => {
      const before = await this.locked(client, owner, id, input.version, true);
      if (before.active === input.active) return before;
      const result = await client.query(
        `UPDATE owner_pet SET active=$3,version=version+1,updated_at=now() WHERE id=$1 AND owner_id=$2 RETURNING ${columns}`,
        [id, owner, input.active],
      );
      const after = pet(result.rows[0]);
      await this.event(
        client,
        owner,
        'pet',
        id,
        input.active ? 'pet_reactivated' : 'pet_deactivated',
        before,
        after,
        input.active ? 'Mascota reactivada' : 'Mascota desactivada',
        `El perfil de ${after.name} ${input.active ? 'está activo de nuevo' : 'se conserva desactivado; su historial permanece'}.`,
        `/propietario/mascotas/${id}`,
      );
      return after;
    });
  }
  async photo(owner: string, id: string, version: number, bytes: Buffer | null) {
    return this.transaction(owner, async (client) => {
      const before = await this.locked(client, owner, id, version);
      const result = await client.query(
        `UPDATE owner_pet SET photo=$3,version=version+1,updated_at=now() WHERE id=$1 AND owner_id=$2 RETURNING ${columns}`,
        [id, owner, bytes],
      );
      const after = pet(result.rows[0]);
      await this.event(
        client,
        owner,
        'pet',
        id,
        'pet_photo_updated',
        { hasPhoto: before.hasPhoto },
        { hasPhoto: after.hasPhoto },
        'Fotografía actualizada',
        `Se ${bytes ? 'guardó' : 'retiró'} la fotografía de ${after.name}.`,
        `/propietario/mascotas/${id}`,
      );
      return after;
    });
  }
  async getPhoto(owner: string, id: string) {
    const result = await this.pool.query(
      'SELECT photo FROM owner_pet WHERE id=$1 AND owner_id=$2',
      [id, owner],
    );
    if (!result.rows[0]?.photo) throw missing();
    return result.rows[0].photo as Buffer;
  }
  async notifications(owner: string, page: number, unread: boolean) {
    const [rows, count] = await Promise.all([
      this.pool.query(
        `SELECT id,title,message,href,read_at AS "readAt",created_at AS "createdAt" FROM owner_notification WHERE owner_id=$1 AND (NOT $2 OR read_at IS NULL) ORDER BY created_at DESC,id DESC LIMIT 12 OFFSET $3`,
        [owner, unread, (page - 1) * 12],
      ),
      this.pool.query(
        'SELECT count(*) FILTER (WHERE NOT $2 OR read_at IS NULL)::int AS total,count(*) FILTER (WHERE read_at IS NULL)::int AS unread FROM owner_notification WHERE owner_id=$1',
        [owner, unread],
      ),
    ]);
    return {
      items: rows.rows.map((row) => ({
        ...row,
        readAt: row.readAt?.toISOString() ?? null,
        createdAt: row.createdAt.toISOString(),
      })),
      ...count.rows[0],
      page,
      pageSize: 12,
    };
  }
  async readNotification(owner: string, id: string | null) {
    return this.transaction(owner, async (client) => {
      const result = await client.query(
        'UPDATE owner_notification SET read_at=COALESCE(read_at,now()) WHERE owner_id=$1 AND ($2::uuid IS NULL OR id=$2) RETURNING id',
        [owner, id],
      );
      if (id && !result.rowCount) throw missing();
      return {
        message: id ? 'Notificación marcada como leída.' : 'Notificaciones marcadas como leídas.',
      };
    });
  }
}
