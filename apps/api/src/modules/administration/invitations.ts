import { randomUUID } from 'node:crypto';
import { AdminRepository, conflict, missing, AdminError } from './repository.js';
import type { PoolClient } from 'pg';

const select = `SELECT id,email,role,active,expires_at "expiresAt",(expires_at<=clock_timestamp()) expired,(accepted_by IS NOT NULL) accepted FROM admin_staff_invitation`;
export class StaffInvitations {
  constructor(readonly repo: AdminRepository) {}
  async list(actor: string, page: number) {
    return this.repo.read(actor, async (c) => ({
      items: (
        await c.query(select + ' ORDER BY created_at DESC,id LIMIT 20 OFFSET $1', [(page - 1) * 20])
      ).rows.map((r) => ({ ...r, expiresAt: r.expiresAt.toISOString() })),
      total: Number((await c.query('SELECT count(*) FROM admin_staff_invitation')).rows[0].count),
      page,
      pageSize: 20,
    }));
  }
  async create(actor: string, key: string, input: { email: string; role: string; reason: string }) {
    return this.repo.mutation(actor, key, 'invitation:create', input, [], async (c) => {
      const existing = (
        await c.query('SELECT id FROM auth_user WHERE lower(email)=$1', [input.email])
      ).rows[0];
      if (existing)
        throw conflict(
          'El correo ya tiene una cuenta. Adminístrala desde el directorio de propietarios o personal.',
        );
      await c.query(
        'UPDATE admin_staff_invitation SET active=false WHERE email=$1 AND active AND expires_at<=clock_timestamp()',
        [input.email],
      );
      const id = randomUUID();
      await c.query(
        'INSERT INTO admin_staff_invitation(id,email,role,created_by) VALUES($1,$2,$3,$4)',
        [id, input.email, input.role, actor],
      );
      await this.repo.audit(
        c,
        actor,
        'staff_invitation',
        id,
        input.reason,
        null,
        { email: input.email, role: input.role },
        'invite',
      );
      return { id, version: 1 };
    });
  }
  async revoke(actor: string, key: string, id: string, reason: string) {
    return this.repo.mutation(actor, key, `invitation:revoke:${id}`, { reason }, [], async (c) => {
      const before = (await c.query(select + ' WHERE id=$1', [id])).rows[0];
      if (!before) throw missing();
      if (!before.active || before.accepted)
        throw conflict('La invitación ya fue utilizada o revocada.');
      await c.query('UPDATE admin_staff_invitation SET active=false WHERE id=$1', [id]);
      await this.repo.audit(
        c,
        actor,
        'staff_invitation',
        id,
        reason,
        before,
        { active: false },
        'revoke',
      );
      return { id, version: 1 };
    });
  }
  async pending(id: string) {
    const rows = await this.repo.pool.query(
      `${select} WHERE active AND accepted_by IS NULL AND expires_at>clock_timestamp() AND email=(SELECT lower(email) FROM auth_user WHERE id=$1 AND role='owner' AND active AND "emailVerified")`,
      [id],
    );
    return {
      items: rows.rows.map((r) => ({ ...r, expiresAt: r.expiresAt.toISOString() })),
      total: rows.rowCount ?? 0,
      page: 1,
      pageSize: 20,
    };
  }
  async accept(actor: string, id: string) {
    const c = await this.repo.pool.connect();
    try {
      await c.query('BEGIN');
      await c.query("SELECT pg_advisory_xact_lock(hashtext('el-flaco-admin-v1'))");
      const account = (
        await c.query(
          'SELECT email,role,active,"emailVerified" verified FROM auth_user WHERE id=$1 FOR NO KEY UPDATE',
          [actor],
        )
      ).rows[0];
      if (!account?.active || !account.verified || account.role !== 'owner')
        throw new AdminError(403, 'FORBIDDEN', 'Inicia sesión con la cuenta verificada invitada.');
      await c.query("SELECT pg_advisory_xact_lock(hashtext('el-flaco-agenda-v1'))");
      const invite = (
        await c.query(
          `SELECT i.* FROM admin_staff_invitation i JOIN auth_user u ON u.id=i.created_by WHERE i.id=$1 AND i.email=lower($2) AND i.active AND i.accepted_by IS NULL AND i.expires_at>clock_timestamp() AND u.active AND u.role='administrator' AND u."emailVerified" FOR UPDATE OF i`,
          [id, account.email],
        )
      ).rows[0];
      if (!invite) throw missing();
      await this.repo.noHistory(c, actor);
      await c.query(
        'UPDATE auth_user SET role=$2,"profileVersion"="profileVersion"+1,"updatedAt"=now() WHERE id=$1',
        [actor, invite.role],
      );
      if (invite.role === 'veterinarian')
        await c.query('INSERT INTO agenda_veterinarian(user_id,enabled) VALUES($1,false)', [actor]);
      await c.query('UPDATE admin_staff_invitation SET active=false,accepted_by=$2 WHERE id=$1', [
        id,
        actor,
      ]);
      await this.repo.audit(
        c,
        actor,
        'staff_invitation',
        id,
        'Aceptación explícita de invitación administrativa',
        null,
        { role: invite.role },
        'accept',
      );
      await c.query('COMMIT');
      return { id: actor, version: 1 };
    } catch (e) {
      await c.query('ROLLBACK');
      throw e;
    } finally {
      c.release();
    }
  }
}
export async function bootstrapAdministrator(c: PoolClient, email: string, repo: AdminRepository) {
  await c.query("SELECT pg_advisory_xact_lock(hashtext('el-flaco-admin-v1'))");
  if ((await c.query("SELECT id FROM auth_user WHERE role='administrator' LIMIT 1")).rowCount)
    throw conflict(
      'Ya existe una cuenta administrativa. Usa su gestión o recuperación; el bootstrap no se repite.',
    );
  const account = (
    await c.query(
      'SELECT id,role,active,"emailVerified" verified FROM auth_user WHERE lower(email)=$1 FOR NO KEY UPDATE',
      [email],
    )
  ).rows[0];
  if (!account?.active || !account.verified || account.role !== 'owner')
    throw conflict('Registra y verifica una cuenta activa de propietario antes de habilitarla.');
  await c.query("SELECT pg_advisory_xact_lock(hashtext('el-flaco-agenda-v1'))");
  await repo.noHistory(c, account.id);
  await c.query(
    'UPDATE auth_user SET role=\'administrator\',"profileVersion"="profileVersion"+1,"updatedAt"=now() WHERE id=$1',
    [account.id],
  );
  await repo.audit(
    c,
    account.id,
    'account',
    account.id,
    'Instalación local: primer administrador explícito',
    { role: 'owner' },
    { role: 'administrator' },
    'bootstrap',
  );
}
