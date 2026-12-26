import { test } from 'node:test';
import assert from 'node:assert/strict';
import { nioAmountSchema, nioToCents, centsToNio, lineAmountCents } from '../src/money.js';

test('los importes NIO conservan centavos exactos y el rango del catálogo', () => {
  assert.equal(centsToNio(nioToCents('0.1') + nioToCents('0.2')), '0.30');
  assert.equal(nioToCents('99999999.99'), 9_999_999_999n);
  for (const amount of ['0', '0.01', '1.2', '99999999.99']) {
    assert.equal(nioToCents(centsToNio(nioToCents(amount))), nioToCents(amount));
  }
  assert.equal(centsToNio(-1n), '-0.01');
  assert.equal(centsToNio(-101n), '-1.01');
  assert.equal(centsToNio(0n), '0.00');
});

test('los importes rechazan ambigüedad, fracciones de centavo y valores no textuales', () => {
  for (const amount of [
    '',
    '01',
    '-1',
    '+1',
    '1e2',
    '1,00',
    ' 1',
    '1.',
    '.1',
    '0.001',
    '100000000',
    1,
    null,
  ]) {
    assert.equal(nioAmountSchema.safeParse(amount).success, false, String(amount));
    assert.throws(() => nioToCents(amount as string));
  }
});

test('cada línea redondea mitad hacia arriba sin redondear la cantidad base', () => {
  assert.equal(lineAmountCents(10n, 50n), 1n);
  assert.equal(lineAmountCents(10n, 49n), 0n);
  assert.equal(lineAmountCents(9999999999n, 1000000000n), 9999999999000000n);
  assert.throws(() => lineAmountCents(-1n, 1000n));
});
