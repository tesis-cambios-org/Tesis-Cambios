export function dateLabel(value: string) {
  return new Intl.DateTimeFormat('es-NI', {
    dateStyle: 'medium',
    timeZone: value.length === 10 ? 'UTC' : 'America/Managua',
  }).format(new Date(value.length === 10 ? value + 'T12:00:00Z' : value));
}
