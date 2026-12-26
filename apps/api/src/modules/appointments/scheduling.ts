// Documentary rules only. Working days, breaks and hold duration have no defaults:
// callers must supply an explicitly configured policy before enabling bookings.
export const appointmentTimeZone = 'America/Managua';
const minute = 60_000;
const hour = 60 * minute;
const localParts = new Intl.DateTimeFormat('en-CA', {
  timeZone: appointmentTimeZone,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
});

export interface AppointmentInterval {
  startsAt: Date;
  endsAt: Date;
}
export interface SchedulingPolicy {
  /** JavaScript weekday numbers: Sunday=0, Saturday=6. Empty means closed. */
  workingDays: readonly number[];
  /** Local minutes since midnight. Empty means explicitly no breaks. */
  breaks: readonly { fromMinute: number; toMinute: number }[];
}

function instant(value: Date): number {
  const result = value.getTime();
  if (!Number.isFinite(result)) throw new RangeError('Invalid appointment instant.');
  return result;
}
function calendarDate(value: string): number {
  if (!/\d{4}-\d{2}-\d{2}/.test(value) || value.length !== 10)
    throw new RangeError('Use a complete ISO calendar date.');
  const result = Date.parse(`${value}T12:00:00Z`);
  if (!Number.isFinite(result) || new Date(result).toISOString().slice(0, 10) !== value)
    throw new RangeError('Invalid calendar date.');
  return result;
}
function parts(value: Date): Record<string, string> {
  return Object.fromEntries(localParts.formatToParts(value).map((part) => [part.type, part.value]));
}
function interval(value: AppointmentInterval): void {
  if (instant(value.endsAt) <= instant(value.startsAt))
    throw new RangeError('An interval must have a positive duration.');
}

/** Convert a one-hour local slot to absolute instants without using the host timezone. */
export function appointmentSlot(date: string, startHour: number): AppointmentInterval {
  if (!Number.isInteger(startHour) || startHour < 8 || startHour > 16)
    throw new RangeError('Appointment slots start on the hour between 08:00 and 16:00.');
  const anchor = calendarDate(date);
  const local = parts(new Date(anchor));
  const localDate = `${local.year}-${local.month}-${local.day}`;
  const localNoon = calendarDate(localDate);
  const offsetMinutes =
    (localNoon - anchor) / minute + Number(local.hour) * 60 + Number(local.minute) - 12 * 60;
  const startsAt = new Date(anchor + (startHour * 60 - 12 * 60 - offsetMinutes) * minute);
  const check = parts(startsAt);
  if (
    `${check.year}-${check.month}-${check.day}` !== date ||
    Number(check.hour) !== startHour ||
    Number(check.minute) !== 0
  )
    throw new RangeError('The requested local slot does not exist.');
  return { startsAt, endsAt: new Date(startsAt.getTime() + hour) };
}

/** Half-open intervals: adjacent 08:00–09:00 and 09:00–10:00 do not collide. */
export function appointmentIntervalsOverlap(
  left: AppointmentInterval,
  right: AppointmentInterval,
): boolean {
  interval(left);
  interval(right);
  return left.startsAt < right.endsAt && right.startsAt < left.endsAt;
}

/** The caller must use server time and still enforce ownership, state and DB concurrency. */
export function ownerChangeWithinDeadline(startsAt: Date, serverNow: Date): boolean {
  return instant(startsAt) - instant(serverNow) >= 24 * hour;
}

/** Used only when an expiring-hold policy has been configured explicitly. */
export function temporaryHoldDeadline(
  startsAt: Date,
  serverNow: Date,
  configuredMinutes: number,
): Date {
  const start = instant(startsAt);
  const now = instant(serverNow);
  if (!Number.isSafeInteger(configuredMinutes) || configuredMinutes <= 0 || start <= now)
    throw new RangeError('A future appointment and positive hold duration are required.');
  const requestedEnd = now + configuredMinutes * minute;
  if (!Number.isSafeInteger(requestedEnd)) throw new RangeError('Invalid hold duration.');
  return new Date(Math.min(start, requestedEnd));
}

/** Read-time candidates only; this function does not reserve a slot. */
export function availableAppointmentSlots(
  date: string,
  policy: SchedulingPolicy,
  unavailable: readonly AppointmentInterval[],
  serverNow: Date,
): AppointmentInterval[] {
  const day = new Date(calendarDate(date)).getUTCDay();
  const now = instant(serverNow);
  if (
    policy.workingDays.some((value) => !Number.isInteger(value) || value < 0 || value > 6) ||
    policy.breaks.some(
      (value) =>
        !Number.isInteger(value.fromMinute) ||
        !Number.isInteger(value.toMinute) ||
        value.fromMinute < 0 ||
        value.toMinute > 24 * 60 ||
        value.fromMinute >= value.toMinute,
    )
  )
    throw new RangeError('Invalid explicitly configured schedule.');
  unavailable.forEach(interval);
  if (!policy.workingDays.includes(day)) return [];
  return Array.from({ length: 9 }, (_, index) => index + 8)
    .filter(
      (startHour) =>
        !policy.breaks.some(
          (pause) => startHour * 60 < pause.toMinute && pause.fromMinute < (startHour + 1) * 60,
        ),
    )
    .map((startHour) => appointmentSlot(date, startHour))
    .filter(
      (slot) =>
        slot.startsAt.getTime() > now &&
        !unavailable.some((busy) => appointmentIntervalsOverlap(slot, busy)),
    );
}
