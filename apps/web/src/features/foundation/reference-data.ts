export const modulePlan = [
  { name: 'Base técnica y sistema de diseño', phase: '1', status: 'Disponible para revisión' },
  { name: 'Portal público', phase: '2', status: 'Disponible para revisión' },
  { name: 'Autenticación y permisos', phase: '3', status: 'Disponible para revisión' },
  { name: 'Portal del propietario', phase: '4', status: 'Disponible para revisión' },
  { name: 'Sistema de citas', phase: '5', status: 'Pendiente' },
  { name: 'Gestión clínica veterinaria', phase: '6', status: 'Pendiente' },
  { name: 'Administración y catálogos', phase: '7', status: 'Pendiente' },
  { name: 'Farmacia e inventario', phase: '8', status: 'Pendiente' },
  { name: 'Caja y ventas', phase: '9', status: 'Pendiente' },
  { name: 'Administración avanzada y reportes', phase: '10', status: 'Pendiente' },
];

export const speciesOptions = [
  ['dog', 'Perro'],
  ['cat', 'Gato'],
  ['rabbit', 'Conejo'],
  ['bird', 'Ave'],
  ['hamster', 'Hámster'],
  ['guinea_pig', 'Cobaya'],
  ['tortoise', 'Tortuga'],
  ['other', 'Otra especie'],
] as const;
