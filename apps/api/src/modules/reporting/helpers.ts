import type { PoolClient } from 'pg';
import type { OperationalReport } from '@el-flaco/contracts';
export type ReportSection = OperationalReport['sections'][number];
export async function section(
  c: PoolClient,
  title: string,
  description: string,
  columns: string[],
  sql: string,
  values: unknown[],
): Promise<ReportSection> {
  const result = await c.query({ text: sql, values, rowMode: 'array' });
  return {
    title,
    description,
    columns,
    rows: result.rows.map((r: unknown[]) => r.map((v) => (v === null ? 'Sin datos' : String(v)))),
  };
}
export const period = (column: string) =>
  `${column} >= $1::date AT TIME ZONE 'America/Managua' AND ${column} < ($2::date+1) AT TIME ZONE 'America/Managua'`;
