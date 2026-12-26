import type { Role } from '@el-flaco/contracts';

export const publicNavigation = [
  { to: '/', label: 'Inicio' },
  { to: '/servicios', label: 'Servicios' },
  { to: '/equipo', label: 'Nuestro equipo' },
  { to: '/nosotros', label: 'Nosotros' },
  { to: '/contacto', label: 'Contacto' },
];
export const ownerNavigation = [
  { to: '/base/propietario', label: 'Inicio' },
  { to: '/base/propietario/mascotas', label: 'Mis mascotas' },
  { to: '/base/propietario/citas', label: 'Mis citas' },
  { to: '/base/propietario/notificaciones', label: 'Notificaciones' },
  { to: '/base/propietario/perfil', label: 'Perfil' },
];
export const roleLabels: Record<Role, string> = {
  owner: 'Propietario',
  veterinarian: 'Veterinario',
  cashier: 'Caja y ventas',
  administrator: 'Administración',
};
export const operationalNavigation = {
  veterinarian: [
    ['Inicio clínico', ''],
    ['Agenda y citas', '/agenda'],
    ['Pacientes y expedientes', '/pacientes'],
  ],
  cashier: [
    ['Apertura y cierre', ''],
    ['Punto de venta', '/ventas'],
    ['Despacho de recetas', '/recetas'],
    ['Historial de cobros', '/historial'],
  ],
  administrator: [
    ['Inicio administrativo', ''],
    ['Usuarios y personal', '/personal'],
    ['Servicios y precios', '/servicios'],
    ['Farmacia e inventario', '/inventario'],
    ['Reportes', '/reportes'],
  ],
} satisfies Record<Exclude<Role, 'owner'>, string[][]>;
export const rolePaths = {
  veterinarian: 'veterinario',
  cashier: 'caja',
  administrator: 'administracion',
} as const;
