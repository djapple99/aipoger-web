import { taipeiClock } from "@/lib/jury/time";

/** Random instant in [21:00, 22:00) Taipei, not earlier than `now`. Null if the window has closed. */
export function randomPublishAt(batchDate: string, now: Date, random: () => number = Math.random) {
  const open = taipeiClock(batchDate, 21, 0).getTime();
  const close = taipeiClock(batchDate, 22, 0).getTime();
  const start = Math.max(open, now.getTime());
  if (start >= close) return null;
  const span = close - start;
  const offset = Math.floor(Math.min(0.999999, Math.max(0, random())) * span);
  return new Date(start + offset);
}
