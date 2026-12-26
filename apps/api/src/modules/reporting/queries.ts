import {
  reportSchema,
  reportFiltersSchema,
  petSpeciesLabels,
  type ReportQuery,
} from '@el-flaco/contracts';
import { AdminRepository } from '../administration/repository.js';
import { section, period, type ReportSection } from './helpers.js';
import { clinicalSections } from './clinical.js';

type Section = ReportSection;
const valueLabels: Record<string, string> = {
  pending: 'Pendiente',
  in_review: 'En revisión',
  resolved: 'Resuelta',
  confirmed: 'Confirmada',
  rejected: 'Rechazada',
  rescheduling_pending: 'Cambio propuesto',
  in_consultation: 'En consulta',
  completed: 'Completada',
  cancelled: 'Cancelada',
  no_show: 'Ausencia',
  paid: 'Pagada',
  void: 'Anulada',
  product: 'Productos',
  service: 'Servicios',
  cash: 'Efectivo',
  card: 'Tarjeta',
  transfer: 'Transferencia',
  receipt: 'Reposición',
  adjustment: 'Ajuste',
  consumption: 'Consumo clínico',
  reversal: 'Reversión',
  sale: 'Salida por venta',
  lot_status: 'Estado de lote',
};
const appointments = `SELECT a.*,p.species FROM agenda_appointment a JOIN owner_pet p ON p.id=a.pet_id WHERE ${period('a.starts_at')} AND ($3::uuid IS NULL OR a.veterinarian_id=$3) AND ($4::text IS NULL OR p.species=$4) AND ($5::uuid IS NULL OR a.service_id=$5)`;

export class ReportingQueries {
  constructor(readonly repo: AdminRepository) {}
  filters(actor: string) {
    return this.repo.read(actor, async (c) =>
      reportFiltersSchema.parse({
        veterinarians: (
          await c.query(
            'SELECT u.id,u.name FROM auth_user u JOIN agenda_veterinarian v ON v.user_id=u.id ORDER BY u.name,u.id',
          )
        ).rows,
        services: (await c.query('SELECT id,name FROM agenda_service ORDER BY name,id')).rows,
        categories: (
          await c.query(
            "SELECT id,name FROM admin_catalog WHERE kind='categories' ORDER BY name,id",
          )
        ).rows,
      }),
    );
  }
  report(actor: string, q: ReportQuery) {
    return this.repo.read(
      actor,
      async (c) => {
        // One snapshot across all sections, including cash, stock and historical lines.
        // AdminRepository has already taken the actor lock; no business mutation here.
        const sections: Section[] = [];
        const dates = [q.from, q.to],
          filters = [...dates, q.veterinarianId ?? null, q.species ?? null, q.serviceId ?? null];
        if (q.kind === 'clinical' || q.kind === 'staff')
          sections.push(...(await clinicalSections(c, q)));
        if (q.kind === 'overview') {
          sections.push(
            await section(
              c,
              'Operación del período',
              'Citas por fecha programada; consultas finalizadas y ventas por fecha de registro. Cuentas y mascotas son totales actuales.',
              ['Indicador', 'Cantidad'],
              `
          SELECT 'Propietarios actuales',count(*)::text FROM auth_user WHERE role='owner'
          UNION ALL SELECT 'Mascotas registradas',count(*)::text FROM owner_pet
          UNION ALL SELECT 'Veterinarios activos',count(*)::text FROM auth_user u JOIN agenda_veterinarian v ON v.user_id=u.id WHERE u.active AND u."emailVerified" AND v.enabled
          UNION ALL SELECT 'Citas programadas',count(*)::text FROM agenda_appointment WHERE ${period('starts_at')}
          UNION ALL SELECT 'Consultas finalizadas',count(*)::text FROM clinical_consultation WHERE ${period('completed_at')}
          UNION ALL SELECT 'Ventas registradas',count(*)::text FROM commerce_sale WHERE ${period('created_at')}
          UNION ALL SELECT 'Ingresos vigentes C$',round(COALESCE(sum(total) FILTER(WHERE status='paid'),0),2)::text FROM commerce_sale WHERE ${period('created_at')}`,
              dates,
            ),
          );
        }
        if (q.kind === 'overview') {
          sections.push(
            await section(
              c,
              'Satisfacción y solicitudes',
              'Opiniones/quejas por fecha de envío y estado vigente. Promedio solo de valoraciones aprobadas. Ningún indicador determina calidad médica.',
              ['Indicador', 'Resultado'],
              `SELECT 'Valoraciones aprobadas',count(*)::text FROM feedback_case WHERE kind='review' AND status='approved' AND ${period('created_at')} UNION ALL SELECT 'Promedio aprobado / 5',round(avg(score),2)::text FROM feedback_case WHERE kind='review' AND status='approved' AND ${period('created_at')} UNION ALL SELECT 'Valoraciones por moderar',count(*)::text FROM feedback_case WHERE kind='review' AND status='pending' AND ${period('created_at')} UNION ALL SELECT 'Quejas pendientes/en revisión',count(*)::text FROM feedback_case WHERE kind='complaint' AND status IN ('pending','in_review') AND ${period('created_at')}`,
              dates,
            ),
          );
          sections.push(
            await section(
              c,
              'Alertas actuales de inventario',
              'Estado actual, independiente del período de actividad. Existencias aptas según fecha local de hoy, bloqueo y actividad actuales; productos activos.',
              ['Alerta', 'Productos'],
              `WITH lb AS (SELECT l.*,COALESCE(sum(m.delta),0) balance FROM inventory_lot l LEFT JOIN inventory_movement m ON m.lot_id=l.id GROUP BY l.id), p AS (SELECT ap.id,ap.minimum_stock,COALESCE(sum(lb.balance) FILTER(WHERE NOT lb.blocked AND (lb.expires_on IS NULL OR lb.expires_on>=(clock_timestamp() AT TIME ZONE 'America/Managua')::date)),0) available,COALESCE(bool_or(lb.balance>0 AND lb.expires_on<(clock_timestamp() AT TIME ZONE 'America/Managua')::date),false) expired,COALESCE(bool_or(lb.balance>0 AND lb.expires_on BETWEEN (clock_timestamp() AT TIME ZONE 'America/Managua')::date AND (clock_timestamp() AT TIME ZONE 'America/Managua')::date+ap.expiry_warning_days),false) expiring FROM admin_product ap JOIN admin_catalog a ON a.id=ap.id LEFT JOIN lb ON lb.product_id=ap.id WHERE a.active GROUP BY ap.id) SELECT 'Agotados',count(*) FROM p WHERE available=0 UNION ALL SELECT 'En mínimo o por debajo',count(*) FROM p WHERE available<=minimum_stock UNION ALL SELECT 'Con lotes vencidos',count(*) FROM p WHERE expired UNION ALL SELECT 'Con vencimiento próximo',count(*) FROM p WHERE expiring`,
              [],
            ),
          );
        }
        if ((q.kind === 'commerce' && !q.categoryId) || q.kind === 'overview') {
          sections.push(
            await section(
              c,
              'Consultas finalizadas sin cobro vigente',
              'Atenciones finalizadas en el período sin venta pagada vigente. Conteo administrativo; no se suman tarifas actuales como deuda ni se incluye receta como compra obligatoria.',
              ['Servicio', 'Atenciones sin cobrar'],
              `SELECT s.name,count(*) FROM clinical_consultation cc JOIN agenda_appointment a ON a.id=cc.appointment_id JOIN agenda_service s ON s.id=a.service_id WHERE ${period('cc.completed_at')} AND NOT EXISTS(SELECT 1 FROM commerce_sale cs WHERE cs.appointment_id=a.id AND cs.status='paid') GROUP BY s.id ORDER BY count(*) DESC,s.name`,
              dates,
            ),
          );
        }
        if (q.kind === 'agenda') {
          sections.push(
            await section(
              c,
              'Estados de citas',
              'Estado actual de citas programadas en el período. Las reservas vencidas se muestran según el último estado persistido.',
              ['Estado', 'Citas'],
              `WITH a AS (${appointments}) SELECT status,count(*) FROM a GROUP BY status ORDER BY status`,
              filters,
            ),
          );
          sections.push(
            await section(
              c,
              'Servicios solicitados',
              'Incluye todos los estados; no equivale a servicios cobrados.',
              ['Servicio', 'Citas'],
              `WITH a AS (${appointments}) SELECT s.name,count(*) FROM a JOIN agenda_service s ON s.id=a.service_id GROUP BY s.id ORDER BY count(*) DESC,s.name`,
              filters,
            ),
          );
          sections.push(
            await section(
              c,
              'Supervisión de agenda',
              'Identificadores operativos sin motivo de consulta, notas ni expediente. Máximo 500 filas; acota fechas si se alcanza el límite.',
              ['Código', 'Inicio local', 'Estado', 'Veterinario', 'Servicio'],
              `WITH a AS (${appointments}) SELECT a.code,to_char(a.starts_at AT TIME ZONE 'America/Managua','YYYY-MM-DD HH24:MI'),a.status,u.name,s.name FROM a JOIN auth_user u ON u.id=a.veterinarian_id JOIN agenda_service s ON s.id=a.service_id ORDER BY a.starts_at,a.id LIMIT 500`,
              filters,
            ),
          );
        }
        if (q.kind === 'inventory') {
          const vals = [...dates, q.categoryId ?? null];
          sections.push(
            await section(
              c,
              'Existencias al terminar el período',
              'Reconstrucción de movimientos hasta la fecha final; aptitud usa estado actual del lote/producto y vencimiento a esa fecha. No es una fotografía histórica del bloqueo. Máximo 500 productos.',
              ['Código', 'Producto', 'Unidad', 'Física', 'Apta', 'Vencida', 'Mínimo', 'Alerta'],
              `WITH lb AS (SELECT l.*,COALESCE(sum(m.delta) FILTER(WHERE o.created_at < ($2::date+1) AT TIME ZONE 'America/Managua'),0) balance FROM inventory_lot l LEFT JOIN inventory_movement m ON m.lot_id=l.id LEFT JOIN inventory_operation o ON o.id=m.operation_id GROUP BY l.id), stock AS (SELECT p.id,p.code,p.name,ap.unit,ap.minimum_stock,COALESCE(sum(lb.balance),0) physical,COALESCE(sum(lb.balance) FILTER(WHERE p.active AND NOT lb.blocked AND (lb.expires_on IS NULL OR lb.expires_on >= $2::date)),0) available,COALESCE(sum(lb.balance) FILTER(WHERE lb.expires_on < $2::date),0) expired FROM admin_catalog p JOIN admin_product ap ON ap.id=p.id LEFT JOIN lb ON lb.product_id=p.id WHERE ($3::uuid IS NULL OR ap.category_id=$3) AND p.id IS NOT NULL AND $1::date <= $2::date GROUP BY p.id,ap.id) SELECT code,name,unit,physical,available,expired,minimum_stock,CASE WHEN available=0 THEN 'Agotado' WHEN available<=minimum_stock THEN 'Bajo mínimo' ELSE 'Sin alerta de mínimo' END FROM stock ORDER BY code LIMIT 500`,
              vals,
            ),
          );
          sections.push(
            await section(
              c,
              'Movimientos por producto',
              'Cantidades por unidad base. Consumo clínico y salida comercial permanecen separados; una anulación no devuelve stock. Máximo 2000 grupos.',
              ['Producto', 'Unidad', 'Tipo', 'Cantidad neta'],
              `SELECT m.product_name,m.unit,o.kind,sum(m.delta) FROM inventory_movement m JOIN inventory_operation o ON o.id=m.operation_id JOIN inventory_lot l ON l.id=m.lot_id JOIN admin_product p ON p.id=l.product_id WHERE ${period('o.created_at')} AND ($3::uuid IS NULL OR p.category_id=$3) GROUP BY l.product_id,m.product_name,m.unit,o.kind ORDER BY m.product_name,o.kind LIMIT 2000`,
              vals,
            ),
          );
          sections.push(
            await section(
              c,
              'Lotes y vencimientos',
              'Lotes con saldo positivo al cierre del período; estado de bloqueo actual. Máximo 1000 lotes.',
              ['Producto', 'Lote', 'Vence', 'Unidad', 'Saldo', 'Estado'],
              `SELECT p.name,l.code,l.expires_on::text,l.unit,sum(m.delta),CASE WHEN l.expires_on<$2::date THEN 'Vencido' WHEN l.blocked THEN 'Bloqueado' WHEN l.expires_on<=$2::date+ap.expiry_warning_days THEN 'Próximo a vencer' ELSE 'Sin alerta de vencimiento' END FROM inventory_lot l JOIN admin_catalog p ON p.id=l.product_id JOIN admin_product ap ON ap.id=p.id JOIN inventory_movement m ON m.lot_id=l.id JOIN inventory_operation o ON o.id=m.operation_id WHERE o.created_at<($2::date+1) AT TIME ZONE 'America/Managua' AND $1::date<=$2::date AND ($3::uuid IS NULL OR ap.category_id=$3) GROUP BY l.id,p.id,ap.id HAVING sum(m.delta)>0 ORDER BY l.expires_on NULLS LAST,l.id LIMIT 1000`,
              vals,
            ),
          );
        }
        if (q.kind === 'commerce') {
          const vals = [...dates, q.categoryId ?? null];
          const lines = `SELECT s.*,l.kind,l.amount,l.quantity,l.product_id,l.service_id,p.method FROM commerce_sale s JOIN commerce_line l ON l.sale_id=s.id JOIN commerce_payment p ON p.sale_id=s.id LEFT JOIN admin_product ap ON ap.id=l.product_id WHERE ${period('s.created_at')} AND ($3::uuid IS NULL OR ap.category_id=$3)`;
          sections.push(
            await section(
              c,
              'Ingresos por tipo',
              'Fecha de venta y estado actual: cobrado vigente separado de ventas anuladas. Categoría filtra solo líneas de productos; no distribuye pagos completos entre categorías.',
              ['Tipo', 'Estado', 'Importe C$'],
              `WITH l AS (${lines}) SELECT kind,status,sum(amount) FROM l GROUP BY kind,status ORDER BY kind,status`,
              vals,
            ),
          );
          sections.push(
            await section(
              c,
              'Cobros por cajero y medio',
              'Importes por líneas seleccionadas, netos de anulaciones según estado actual; no incluye saldo inicial de caja.',
              ['Cajero', 'Medio', 'Estado', 'Ventas distintas', 'Importe C$'],
              `WITH l AS (${lines}) SELECT u.name,l.method,l.status,count(DISTINCT l.id),sum(l.amount) FROM l JOIN auth_user u ON u.id=l.cashier_id GROUP BY u.id,l.method,l.status ORDER BY u.name,l.method,l.status`,
              vals,
            ),
          );
          sections.push(
            await section(
              c,
              'Productos vendidos',
              'Más vendidos por número de ventas vigentes y cantidad en su unidad base, sin conversiones. Selecciona la categoría de medicamentos para ese subconjunto; no todos los productos son medicamentos. No equivale a recetado ni a consumo clínico. Máximo 1000 grupos.',
              ['Producto', 'Unidad', 'Cantidad', 'Importe C$', 'Ventas', 'Categoría'],
              `WITH l AS (${lines}) SELECT ac.name,ap.unit,sum(l.quantity),sum(l.amount),count(DISTINCT l.id),cat.name FROM l JOIN admin_product ap ON ap.id=l.product_id JOIN admin_catalog ac ON ac.id=ap.id JOIN admin_catalog cat ON cat.id=ap.category_id WHERE status='paid' GROUP BY ac.id,ap.id,cat.id ORDER BY count(DISTINCT l.id) DESC,sum(l.quantity) DESC,ac.name LIMIT 1000`,
              vals,
            ),
          );
          if (!q.categoryId) {
            sections.push(
              await section(
                c,
                'Conciliación de cajas cerradas',
                'Cajas por fecha de cierre: saldo inicial no equivale a ingreso. Diferencias conservadas de cada cierre.',
                ['Cajero', 'Cajas', 'Inicial C$', 'Esperado C$', 'Contado C$', 'Diferencia C$'],
                `SELECT u.name,count(*),sum(s.opening),sum(s.expected),sum(s.counted),sum(s.difference) FROM commerce_session s JOIN auth_user u ON u.id=s.cashier_id WHERE ${period('s.closed_at')} GROUP BY u.id ORDER BY u.name`,
                dates,
              ),
            );
            sections.push(
              await section(
                c,
                'Anulaciones registradas',
                'Por fecha de anulación, independiente del período de venta; reversiones por medio original, sin retorno físico.',
                ['Medio', 'Anulaciones', 'Importe revertido C$'],
                `SELECT p.method,count(*),sum(s.total) FROM commerce_void v JOIN commerce_sale s ON s.id=v.sale_id JOIN commerce_payment p ON p.sale_id=s.id WHERE ${period('v.created_at')} GROUP BY p.method ORDER BY p.method`,
                dates,
              ),
            );
          }
        }
        for (const s of sections)
          s.rows = s.rows.map((row) =>
            row.map((v, index) =>
              ['Estado', 'Tipo', 'Medio'].includes(s.columns[index] ?? '')
                ? (valueLabels[v] ?? v)
                : s.columns[index] === 'Especie'
                  ? (petSpeciesLabels[v as keyof typeof petSpeciesLabels] ?? v)
                  : v,
            ),
          );
        const names = {
          overview: 'Resumen operativo',
          agenda: 'Agenda y servicios',
          clinical: 'Actividad clínica',
          staff: 'Actividad del personal',
          inventory: 'Inventario',
          commerce: 'Ventas y caja',
        };
        const filterSummary = [
          { label: 'Reporte', value: names[q.kind] },
          { label: 'Desde', value: q.from },
          { label: 'Hasta', value: q.to },
        ];
        if (q.veterinarianId)
          filterSummary.push({
            label: 'Veterinario',
            value:
              (await c.query('SELECT name FROM auth_user WHERE id=$1', [q.veterinarianId])).rows[0]
                ?.name ?? 'Sin coincidencia',
          });
        if (q.serviceId)
          filterSummary.push({
            label: 'Servicio',
            value:
              (await c.query('SELECT name FROM agenda_service WHERE id=$1', [q.serviceId])).rows[0]
                ?.name ?? 'Sin coincidencia',
          });
        if (q.categoryId)
          filterSummary.push({
            label: 'Categoría',
            value:
              (await c.query('SELECT name FROM admin_catalog WHERE id=$1', [q.categoryId])).rows[0]
                ?.name ?? 'Sin coincidencia',
          });
        if (q.species)
          filterSummary.push({
            label: 'Especie',
            value: {
              dog: 'Perro',
              cat: 'Gato',
              rabbit: 'Conejo',
              bird: 'Ave',
              hamster: 'Hámster',
              guinea_pig: 'Cobaya',
              tortoise: 'Tortuga',
              other: 'Otra',
            }[q.species],
          });
        return reportSchema.parse({
          generatedAt: new Date().toISOString(),
          query: q,
          filterSummary,
          sections,
        });
      },
      true,
    );
  }
}
