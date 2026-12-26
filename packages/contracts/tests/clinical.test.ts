import test from 'node:test';
import assert from 'node:assert/strict';
import {
  consultationContentSchema,
  consultationFinalizeSchema,
  clinicalPreventionSchema,
  prescriptionLineSchema,
  examResultInputSchema,
} from '../src/clinical.js';

const content = {
  priority: 'normal',
  reason: 'Revisión de prueba',
  symptoms: '',
  weightKg: null,
  temperatureC: null,
  observations: '',
  internalNotes: '',
  diagnoses: [],
  procedures: [],
  treatment: '',
  recommendations: '',
  followUpOn: null,
  prescription: [],
  prevention: [],
  examRequests: [],
};

test('clinical drafts permit absent measurements; finalization requires a professional diagnosis', () => {
  assert.equal(consultationContentSchema.safeParse(content).success, true);
  assert.equal(consultationFinalizeSchema.safeParse({ version: 1, content }).success, false);
  assert.equal(
    consultationFinalizeSchema.safeParse({
      version: 1,
      content: {
        ...content,
        diagnoses: [
          {
            catalogId: '10000000-0000-4000-8000-000000000001',
            certainty: 'preliminary',
            detail: '',
          },
        ],
      },
    }).success,
    true,
  );
  assert.equal(consultationContentSchema.safeParse({ ...content, weightKg: -1 }).success, false);
  assert.equal(
    consultationContentSchema.safeParse({ ...content, ownerId: 'injected' }).success,
    false,
  );
});

test('prescriptions require explicit professional instructions and do not accept stock or payment fields', () => {
  const line = {
    medication: 'Producto de prueba',
    dose: 'Indicación de prueba',
    route: 'Oral',
    frequency: 'Según indicación',
    duration: 'Según indicación',
    quantity: 1,
    unit: 'unidad',
    instructions: 'Instrucciones de prueba',
  };
  assert.equal(prescriptionLineSchema.safeParse(line).success, true);
  assert.equal(prescriptionLineSchema.safeParse({ ...line, dose: '' }).success, false);
  assert.equal(prescriptionLineSchema.safeParse({ ...line, stock: 10 }).success, false);
  assert.equal(prescriptionLineSchema.safeParse({ ...line, quantity: 0 }).success, false);
});

test('prevention dates and private attachment names reject inconsistent input', () => {
  assert.equal(
    clinicalPreventionSchema.safeParse({
      kind: 'vaccine',
      name: 'Prueba',
      lot: 'QA',
      appliedOn: '2026-12-13',
      nextDoseOn: '2026-12-12',
      observations: '',
    }).success,
    false,
  );
  assert.equal(
    examResultInputSchema.safeParse({
      version: 1,
      examRequestId: '10000000-0000-4000-8000-000000000001',
      performedOn: '2026-12-13',
      observations: '',
      filename: '../result.pdf',
      contentType: 'application/pdf',
      data: 'AAAA',
    }).success,
    false,
  );
});
