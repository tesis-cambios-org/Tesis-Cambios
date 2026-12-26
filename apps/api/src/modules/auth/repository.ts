import { createHash } from 'node:crypto';
import type { Pool } from 'pg';

const digest = (value: string) => createHash('sha256').update(value).digest('hex');
export class AuthRepository {
  constructor(readonly pool: Pool) {}
  async audit(action: string, userId?: string) {
    await this.pool.query('INSERT INTO auth_audit(action,user_id) VALUES($1,$2)', [
      action,
      userId ?? null,
    ]);
  }
  async saveVerification(token: string, userId: string) {
    await this.pool.query(
      "INSERT INTO auth_email_challenge(token_hash,user_id,expires_at) VALUES($1,$2,now()+interval '30 minutes') ON CONFLICT(token_hash) DO NOTHING",
      [digest(token), userId],
    );
  }
  async verifyEmail(token: string) {
    const connection = await this.pool.connect();
    try {
      await connection.query('BEGIN');
      const result = await connection.query<{ user_id: string }>(
        'SELECT user_id FROM auth_email_challenge WHERE token_hash=$1 AND used_at IS NULL AND expires_at>now()',
        [digest(token)],
      );
      const row = result.rows[0];
      if (!row) {
        await connection.query('ROLLBACK');
        return false;
      }
      // Serialize all verification attempts for one account before locking individual challenges.
      await connection.query('SELECT pg_advisory_xact_lock(hashtextextended($1,1))', [row.user_id]);
      const valid = await connection.query(
        'SELECT 1 FROM auth_email_challenge WHERE token_hash=$1 AND used_at IS NULL AND expires_at>now() FOR UPDATE',
        [digest(token)],
      );
      if (!valid.rowCount) {
        await connection.query('ROLLBACK');
        return false;
      }
      const updated = await connection.query(
        'UPDATE auth_user SET "emailVerified"=true,"updatedAt"=now() WHERE id=$1 AND "emailVerified"=false AND active=true RETURNING id',
        [row.user_id],
      );
      if (!updated.rowCount) {
        await connection.query('ROLLBACK');
        return false;
      }
      await connection.query(
        'UPDATE auth_email_challenge SET used_at=now() WHERE user_id=$1 AND used_at IS NULL',
        [row.user_id],
      );
      await connection.query("INSERT INTO auth_audit(action,user_id) VALUES('email_verified',$1)", [
        row.user_id,
      ]);
      await connection.query('COMMIT');
      return true;
    } catch (error) {
      await connection.query('ROLLBACK');
      throw error;
    } finally {
      connection.release();
    }
  }
  async consumeBudget(ip: string, path: string, maximum = 40) {
    const result = await this.pool.query<{ attempts: number }>(
      `INSERT INTO auth_request_budget(key,attempts,expires_at) VALUES($1,1,now()+interval '1 minute') ON CONFLICT(key) DO UPDATE SET attempts=CASE WHEN auth_request_budget.expires_at<=now() THEN 1 ELSE auth_request_budget.attempts+1 END,expires_at=CASE WHEN auth_request_budget.expires_at<=now() THEN now()+interval '1 minute' ELSE auth_request_budget.expires_at END RETURNING attempts`,
      [digest(`${ip}:${path}`)],
    );
    return (result.rows[0]?.attempts ?? maximum + 1) <= maximum;
  }
}
