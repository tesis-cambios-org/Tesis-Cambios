import {
  demoServices,
  demoVets,
  demoOpinions,
  proposedInstitution,
} from '../features/public/data/catalog';

// Local read adapter for phase 2. Replace this boundary when public content has an API.
// No browser storage, credentials, clinical records, or simulated writes.
export const publicCatalog = {
  source: 'demonstration' as const,
  services: demoServices,
  vets: demoVets,
  opinions: demoOpinions,
  institution: proposedInstitution,
};
export type PublicService = (typeof demoServices)[number];
export type PublicVet = (typeof demoVets)[number];
export function findService(slug?: string) {
  return publicCatalog.services.find((item) => item.slug === slug);
}
export function findVet(slug?: string) {
  return publicCatalog.vets.find((item) => item.slug === slug);
}
export function bookingLink(service?: string, vet?: string) {
  const params = new URLSearchParams();
  if (service) params.set('servicio', service);
  if (vet) params.set('veterinario', vet);
  return `/agendar${params.size ? `?${params}` : ''}`;
}
