const TAIPEI = "Asia/Taipei";

export function taipeiParts(now: Date) {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("en-CA", {
      timeZone: TAIPEI,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
    }).formatToParts(now).map((part) => [part.type, part.value]),
  );
  return {
    date: `${parts.year}-${parts.month}-${parts.day}`,
    hour: Number(parts.hour),
    minute: Number(parts.minute),
  };
}

/** UTC instant of YYYY-MM-DD 00:00 in Asia/Taipei. */
export function taipeiMidnight(date: string): Date {
  const [year, month, day] = date.split("-").map(Number);
  return new Date(Date.UTC(year, month - 1, day, -8, 0, 0, 0));
}

/** UTC instant of a clock time on a Taipei calendar date. */
export function taipeiClock(date: string, hour: number, minute = 0): Date {
  const [year, month, day] = date.split("-").map(Number);
  return new Date(Date.UTC(year, month - 1, day, hour - 8, minute, 0, 0));
}

export function nextTaipeiDate(date: string): string {
  const midnight = taipeiMidnight(date);
  return taipeiParts(new Date(midnight.getTime() + 36 * 60 * 60 * 1000)).date;
}

export function isTaipeiPublishHour(now: Date) {
  const { hour } = taipeiParts(now);
  return hour === 21;
}

export function taipeiReached2200(now: Date, batchDate: string) {
  return now.getTime() >= taipeiClock(batchDate, 22, 0).getTime();
}
