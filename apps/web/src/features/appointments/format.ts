export const appointmentDate = (value: string) =>
  new Intl.DateTimeFormat('es-NI', {
    dateStyle: 'full',
    timeStyle: 'short',
    timeZone: 'America/Managua',
  }).format(new Date(value));
export const localDateToday = () =>
  new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Managua',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
export const hourLabel = (hour: number) =>
  `${String(hour).padStart(2, '0')}:00–${String(hour + 1).padStart(2, '0')}:00`;
