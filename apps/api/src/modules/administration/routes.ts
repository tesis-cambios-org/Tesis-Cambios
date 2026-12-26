import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import {
  adminMutationSchema,
  catalogKindSchema,
  adminListQuerySchema,
  adminAccountInputSchema,
  adminPetInputSchema,
  adminPetCreateSchema,
  adminScheduleInputSchema,
  staffInvitationInputSchema,
} from '@el-flaco/contracts';
import type { AuthRuntime } from '../auth/auth.js';
import { ownerAccess } from '../owner/access.js';
import { errorBody } from '../../shared/errors.js';
import { AdminRepository, AdminError } from './repository.js';
import { AdminCatalog } from './catalog.js';
import { AdminAccounts } from './accounts.js';
import { StaffInvitations } from './invitations.js';

export async function registerAdminRoutes(
  app: FastifyInstance,
  options: { runtime?: AuthRuntime },
) {
  const runtime = options.runtime;
  const access = ownerAccess(runtime, 'administrator'),
    owner = ownerAccess(runtime);
  const repo = runtime ? new AdminRepository(runtime.pool) : null;
  const catalog = repo ? new AdminCatalog(repo) : null,
    accounts = repo ? new AdminAccounts(repo) : null,
    invites = repo ? new StaffInvitations(repo) : null;
  const prefix = '/api/v1/administrator';
  const idSchema = z.object({ id: z.uuid() });
  const reasonSchema = z.object({ reason: z.string().trim().min(1).max(500) }).strict();
  const params = (value: unknown) => idSchema.parse(value).id;
  const key = (headers: Record<string, unknown>) => z.uuid().parse(headers['idempotency-key']);
  app.setErrorHandler((error, request, reply) => {
    if (error instanceof AdminError)
      return reply.code(error.status).send(errorBody(error.code, error.message, request.id));
    if (error instanceof z.ZodError)
      return reply
        .code(400)
        .send(
          errorBody(
            'INVALID_REQUEST',
            'Revisa los campos, importes y fechas de la solicitud.',
            request.id,
          ),
        );
    // Re-throw so the parent app handles unexpected errors without leaking data.
    throw error;
  });
  app.get(prefix + '/catalog/:kind', async (req, reply) => {
    const actor = await access(req, reply);
    if (!actor || !catalog) return;
    return catalog.list(
      actor,
      catalogKindSchema.parse((req.params as { kind: string }).kind),
      adminListQuerySchema.parse(req.query),
    );
  });
  app.post(prefix + '/catalog', async (req, reply) => {
    const actor = await access(req, reply, true);
    if (!actor || !catalog) return;
    return catalog.save(actor, key(req.headers), undefined, adminMutationSchema.parse(req.body));
  });
  app.post(prefix + '/catalog/:id', async (req, reply) => {
    const actor = await access(req, reply, true);
    if (!actor || !catalog) return;
    return catalog.save(
      actor,
      key(req.headers),
      params(req.params),
      adminMutationSchema.parse(req.body),
    );
  });
  app.get(prefix + '/accounts/:scope', async (req, reply) => {
    const actor = await access(req, reply);
    if (!actor || !accounts) return;
    return accounts.list(
      actor,
      z.enum(['owners', 'staff']).parse((req.params as { scope: string }).scope),
      adminListQuerySchema.parse(req.query),
    );
  });
  app.post(prefix + '/accounts/:id', async (req, reply) => {
    const actor = await access(req, reply, true);
    if (!actor || !accounts) return;
    return accounts.save(
      actor,
      key(req.headers),
      params(req.params),
      adminAccountInputSchema.parse(req.body),
    );
  });
  app.get(prefix + '/pets', async (req, reply) => {
    const actor = await access(req, reply);
    if (!actor || !accounts) return;
    return accounts.pets(actor, adminListQuerySchema.parse(req.query));
  });
  app.post(prefix + '/pets', async (req, reply) => {
    const actor = await access(req, reply, true);
    if (!actor || !accounts) return;
    return accounts.createPet(actor, key(req.headers), adminPetCreateSchema.parse(req.body));
  });
  app.post(prefix + '/pets/:id', async (req, reply) => {
    const actor = await access(req, reply, true);
    if (!actor || !accounts) return;
    return accounts.pet(
      actor,
      key(req.headers),
      params(req.params),
      adminPetInputSchema.parse(req.body),
    );
  });
  app.get(prefix + '/schedules/:id', async (req, reply) => {
    const actor = await access(req, reply);
    if (!actor || !accounts) return;
    return accounts.getSchedule(actor, params(req.params));
  });
  app.post(prefix + '/schedules/:id', async (req, reply) => {
    const actor = await access(req, reply, true);
    if (!actor || !accounts) return;
    return accounts.saveSchedule(
      actor,
      key(req.headers),
      params(req.params),
      adminScheduleInputSchema.parse(req.body),
    );
  });
  app.get(prefix + '/audit', async (req, reply) => {
    const actor = await access(req, reply);
    if (!actor || !repo) return;
    const q = adminListQuerySchema.parse(req.query);
    return repo.read(actor, async (c) => ({
      items: (
        await c.query(
          'SELECT a.id,u.name "actorName",a.action,a.entity,a.entity_id "entityId",a.reason,a.created_at "createdAt" FROM admin_audit a JOIN auth_user u ON u.id=a.actor_id ORDER BY a.created_at DESC,a.id LIMIT 20 OFFSET $1',
          [(q.page - 1) * 20],
        )
      ).rows.map((r) => ({ ...r, createdAt: r.createdAt.toISOString() })),
      total: Number((await c.query('SELECT count(*) FROM admin_audit')).rows[0].count),
      page: q.page,
      pageSize: 20,
    }));
  });
  app.get(prefix + '/invitations', async (req, reply) => {
    const actor = await access(req, reply);
    if (!actor || !invites) return;
    return invites.list(actor, adminListQuerySchema.parse(req.query).page);
  });
  app.post(prefix + '/invitations', async (req, reply) => {
    const actor = await access(req, reply, true);
    if (!actor || !invites) return;
    return invites.create(actor, key(req.headers), staffInvitationInputSchema.parse(req.body));
  });
  app.post(prefix + '/invitations/:id/revoke', async (req, reply) => {
    const actor = await access(req, reply, true);
    if (!actor || !invites) return;
    return invites.revoke(
      actor,
      key(req.headers),
      params(req.params),
      reasonSchema.parse(req.body).reason,
    );
  });
  app.get('/api/v1/owner/staff-invitations', async (req, reply) => {
    const actor = await owner(req, reply);
    if (!actor || !invites) return;
    return invites.pending(actor);
  });
  app.post('/api/v1/owner/staff-invitations/:id/accept', async (req, reply) => {
    const actor = await owner(req, reply, true);
    if (!actor || !invites) return;
    z.object({ accept: z.literal(true) })
      .strict()
      .parse(req.body);
    return invites.accept(actor, params(req.params));
  });
}
