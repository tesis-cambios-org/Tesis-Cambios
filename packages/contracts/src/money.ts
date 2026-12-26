import { z } from 'zod';

// Same nonnegative range and precision as the existing NIO price catalogue.
// This validates amounts; it does not decide how fractional quantities are billed.
export const nioAmountSchema = z
  .string()
  .regex(/^(0|[1-9]\d{0,7})(\.\d{1,2})?$/, 'Usa un importe con hasta dos decimales.');

export function nioToCents(value: string): bigint {
  const [whole, fraction = ''] = nioAmountSchema.parse(value).split('.');
  return BigInt(whole!) * 100n + BigInt(fraction.padEnd(2, '0'));
}

// Signed totals are useful for differences and reversals. BigInt never enters JSON.
export function centsToNio(value: bigint): string {
  const absolute = value < 0n ? -value : value;
  return `${value < 0n ? '-' : ''}${absolute / 100n}.${(absolute % 100n).toString().padStart(2, '0')}`;
}

// Positive thousandths of one explicit base unit, rounded once per sale line.
export function lineAmountCents(unitPrice: bigint, quantityMillis: bigint): bigint {
  if (unitPrice < 0n || quantityMillis <= 0n) throw new RangeError('Invalid sale amount');
  return (unitPrice * quantityMillis + 500n) / 1000n;
}
