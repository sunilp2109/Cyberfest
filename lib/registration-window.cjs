const defaultTimeZone = 'Asia/Kolkata';

function localDateTime(now, timeZone) {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23'
  }).formatToParts(now);
  const values = Object.fromEntries(parts.map(({ type, value }) => [type, value]));
  return `${values.year.padStart(4, '0')}-${values.month}-${values.day}T${values.hour}:${values.minute}`;
}

function isoDate(date) { return date.toISOString().slice(0, 10); }

function zonedInstant(local, timeZone) {
  const wallTime = Date.parse(`${local}Z`);
  const offsets = [wallTime - 36 * 3600000, wallTime + 36 * 3600000].map(instant =>
    Date.parse(`${localDateTime(new Date(instant), timeZone)}Z`) - instant);
  const candidates = offsets.map(offset => wallTime - offset).sort((a, b) => a - b);
  // Use the earlier instant for a repeated time and move a skipped time forward by the clock change.
  return candidates.find(instant => localDateTime(new Date(instant), timeZone) === local) ?? candidates.at(-1);
}

function validSchedule(date, time, timeZone) {
  if (typeof date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return false;
  const day = new Date(`${date}T00:00:00Z`);
  if (!Number.isFinite(day.valueOf()) || isoDate(day) !== date || day.getUTCFullYear() < 1) return false;
  if (typeof time !== 'string' || !/^([01]\d|2[0-3]):[0-5]\d$/.test(time)) return false;
  if (typeof timeZone !== 'string' || !timeZone || timeZone.length > 80) return false;
  try { localDateTime(day, timeZone); } catch { return false; }
  return true;
}

function sampleSchedule(now = new Date()) {
  const date = new Date(`${localDateTime(now, defaultTimeZone).slice(0, 10)}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + 28);
  return { date: isoDate(date), time: '09:00', timeZone: defaultTimeZone };
}

function registrationWindow(schedule, now = new Date()) {
  if (!schedule) return { status: 'unconfigured', accepting_registrations: false, time_zone: defaultTimeZone };
  const { date, time, timeZone } = schedule;
  const opening = new Date(`${date}T00:00:00Z`);
  const day = opening.getUTCDate();
  opening.setUTCMonth(opening.getUTCMonth() - 2, 1);
  const lastDay = new Date(opening);
  lastDay.setUTCMonth(lastDay.getUTCMonth() + 1, 0);
  opening.setUTCDate(Math.min(day, lastDay.getUTCDate()));
  const closing = new Date(`${date}T00:00:00Z`);
  closing.setUTCDate(closing.getUTCDate() - 7);
  const opensAt = `${isoDate(opening)}T${time}`;
  const closesAt = `${isoDate(closing)}T${time}`;
  const opensAtUtc = zonedInstant(opensAt, timeZone);
  const closesAtUtc = zonedInstant(closesAt, timeZone);
  const status = now < opensAtUtc ? 'upcoming' : now < closesAtUtc ? 'open' : 'closed';
  return {
    event_starts_at: `${date}T${time}`, opens_at: opensAt, closes_at: closesAt,
    opens_at_utc: new Date(opensAtUtc).toISOString(), closes_at_utc: new Date(closesAtUtc).toISOString(),
    time_zone: timeZone, status, accepting_registrations: status === 'open'
  };
}

module.exports = { validSchedule, sampleSchedule, registrationWindow };
