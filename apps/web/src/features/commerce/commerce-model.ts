import type { CommerceRole } from '../../services/commerce';
import type { Sale } from '@el-flaco/contracts';
export const commerceHome = (role: CommerceRole) =>
  role === 'cashier'
    ? '/caja'
    : role === 'administrator'
      ? '/administracion/caja'
      : '/propietario/pagos';
export const paymentLabels = { cash: 'Efectivo', card: 'Tarjeta', transfer: 'Transferencia' };
export const dispatchLabels = { total: 'Total', partial: 'Parcial', none: 'No realizado' };
export const amountLabel = (amount: string) => 'C$ ' + amount;
export function receiptText(sale: Sale) {
  return [
    'EL FLACO — COMPROBANTE INTERNO SIN VALIDEZ FISCAL',
    sale.code,
    new Date(sale.createdAt).toLocaleString('es-NI'),
    sale.status === 'void' ? 'ANULADO' : 'PAGADO',
    'Cajero: ' + sale.cashierName,
    'Atención: ' + (sale.appointmentCode ?? 'Venta independiente'),
    'Propietario: ' + (sale.ownerName ?? 'Sin propietario asociado'),
    'Mascota: ' + (sale.petName ?? 'No aplica'),
    ...sale.lines.map(
      (l) =>
        `${l.name} | ${l.quantity} ${l.unit} × ${amountLabel(l.price)} = ${amountLabel(l.amount)}`,
    ),
    'Total: ' + amountLabel(sale.total),
    'Medio: ' + paymentLabels[sale.method],
    'Recibido: ' + amountLabel(sale.received),
    'Cambio: ' + amountLabel(sale.change),
    'Referencia: ' + sale.reference,
    sale.dispatch
      ? 'Despacho declarado: ' +
        dispatchLabels[sale.dispatch.outcome] +
        ' — ' +
        sale.dispatch.reason
      : 'Sin despacho de receta',
    sale.void ? 'Anulación: ' + sale.void.reason + ' — ' + sale.void.actorName : '',
  ]
    .filter(Boolean)
    .join('\n');
}
