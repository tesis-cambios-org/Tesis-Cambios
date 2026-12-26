import { z } from 'zod';

export const reportKindSchema = z.enum([
  'overview',
  'agenda',
  'clinical',
  'staff',
  'inventory',
  'commerce',
]);
const date = z.iso.date().refine((s) => s >= '1000-01-01' && s <= '9998-12-31');
export const reportQuerySchema = z
  .object({
    kind: reportKindSchema,
    from: date,
    to: date,
    veterinarianId: z.uuid().optional(),
    species: z
      .enum(['dog', 'cat', 'rabbit', 'bird', 'hamster', 'guinea_pig', 'tortoise', 'other'])
      .optional(),
    serviceId: z.uuid().optional(),
    categoryId: z.uuid().optional(),
  })
  .strict()
  .superRefine((q, ctx) => {
    const days = (Date.parse(q.to) - Date.parse(q.from)) / 86400000;
    if (days < 0 || days > 365)
      ctx.addIssue({ code: 'custom', message: 'Selecciona entre 1 y 366 días.', path: ['to'] });
    if (q.categoryId && !['inventory', 'commerce'].includes(q.kind))
      ctx.addIssue({
        code: 'custom',
        message: 'Categoría solo en inventario o ventas.',
        path: ['categoryId'],
      });
    if (
      (q.veterinarianId || q.species || q.serviceId) &&
      !['agenda', 'clinical', 'staff'].includes(q.kind)
    )
      ctx.addIssue({
        code: 'custom',
        message: 'Estos filtros corresponden a agenda, clínica o personal.',
        path: ['kind'],
      });
  });
export type ReportQuery = z.infer<typeof reportQuerySchema>;
export const reportSchema = z.object({
  generatedAt: z.iso.datetime({ offset: true }),
  query: reportQuerySchema,
  filterSummary: z.array(z.object({ label: z.string(), value: z.string() })).optional(),
  sections: z.array(
    z.object({
      title: z.string(),
      description: z.string(),
      columns: z.array(z.string()),
      rows: z.array(z.array(z.string())),
    }),
  ),
});
export type OperationalReport = z.infer<typeof reportSchema>;
export const reportFiltersSchema = z.object({
  veterinarians: z.array(z.object({ id: z.uuid(), name: z.string() })),
  services: z.array(z.object({ id: z.uuid(), name: z.string() })),
  categories: z.array(z.object({ id: z.uuid(), name: z.string() })),
});
