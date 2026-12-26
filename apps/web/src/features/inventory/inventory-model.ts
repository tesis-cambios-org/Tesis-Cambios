import type { InventoryRole } from '../../services/inventory';
export const inventoryHome = (role: InventoryRole) =>
  (role === 'administrator'
    ? '/administracion'
    : role === 'veterinarian'
      ? '/veterinario'
      : '/caja') + '/inventario';
export function quantityLabel(value: string) {
  const [whole, fraction = ''] = value.split('.');
  const rest = fraction.replace(/0+$/, '');
  return whole + (rest ? '.' + rest : '');
}
export const operationLabels = {
  receipt: 'Reposición',
  adjustment: 'Ajuste',
  consumption: 'Consumo clínico',
  reversal: 'Reversión',
  lot_status: 'Estado del lote',
  sale: 'Salida por venta',
};
