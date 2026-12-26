import type { CatalogKind } from '@el-flaco/contracts';
export const catalogLabels: Record<CatalogKind, string> = {
  services: 'Servicios',
  diagnoses: 'Diagnósticos',
  specialties: 'Especialidades',
  categories: 'Categorías',
  suppliers: 'Proveedores',
  products: 'Productos',
};
export const adminRoleLabels = {
  owner: 'Propietario',
  veterinarian: 'Veterinario',
  cashier: 'Cajero',
  administrator: 'Administrador',
};
export const formText = (data: FormData, key: string) => String(data.get(key) ?? '').trim();
export const formFlag = (data: FormData, key: string) => data.get(key) === 'on';
export const auditActionLabels: Record<string, string> = {
  create: 'Creación',
  update: 'Actualización',
  invite: 'Invitación',
  revoke: 'Revocación',
  accept: 'Aceptación',
  bootstrap: 'Instalación inicial',
};
export const auditEntityLabels: Record<string, string> = {
  ...catalogLabels,
  account: 'Cuenta',
  pet: 'Mascota',
  schedule: 'Horario',
  staff_invitation: 'Invitación de personal',
  feedback: 'Valoración o queja',
  content: 'Contenido público',
};
