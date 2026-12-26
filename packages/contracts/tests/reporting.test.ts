import test from 'node:test';
import assert from 'node:assert/strict';
import { reportQuerySchema } from '../src/reporting.js';
import { reportExcel } from '../../../apps/web/src/features/reporting/export.js';

test('reportes acotan el intervalo inclusivo y rechazan filtros incompatibles', () => {
  const q = { kind: 'agenda', from: '2026-01-01', to: '2026-12-31' };
  assert.equal(reportQuerySchema.safeParse(q).success, true);
  for (const change of [
    { to: '2027-01-02' },
    { from: '2027-01-01' },
    { to: '2026-02-30' },
    { categoryId: '00000000-0000-4000-8000-000000000001' },
    { ownerId: '00000000-0000-4000-8000-000000000001' },
  ])
    assert.equal(reportQuerySchema.safeParse({ ...q, ...change }).success, false);
});
test('Excel usa celdas de texto y escapa XML sin convertir texto en fórmulas', () => {
  const xml = reportExcel({
    generatedAt: '2026-12-14T12:00:00Z',
    query: { kind: 'overview', from: '2026-12-01', to: '2026-12-14' },
    sections: [
      {
        title: 'Prueba & <XML>',
        description: 'Texto',
        columns: ['Nombre'],
        rows: [['=HYPERLINK("https://invalid.example")'], ['<script>\u0001']],
      },
    ],
  });
  assert.ok(xml.includes('Prueba &amp; &lt;XML&gt;'));
  assert.ok(xml.includes('ss:Type="String">=HYPERLINK(&quot;'));
  assert.equal(xml.includes('ss:Formula'), false);
  assert.equal(xml.includes('<script>'), false);
  assert.equal(xml.includes('\u0001'), false);
});
