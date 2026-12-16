import type { SubmissionWindow } from "@/lib/jury/config";
import { JURY_DAILY_LIMIT } from "@/lib/jury/constants";
import { taipeiMidnight, taipeiParts } from "@/lib/jury/time";

export type JuryTrackCandidate = {
  id: string;
  createdAt: string;
  instrumental: boolean;
  alreadyReviewed: boolean;
  workKind?: string | null;
};

export function submissionCutoff(now: Date, window: SubmissionWindow) {
  if (window === "before_today") {
    return { inclusive: false as const, instant: taipeiMidnight(taipeiParts(now).date) };
  }
  return { inclusive: true as const, instant: now };
}

export function createdBeforeCutoff(createdAt: string, cutoff: ReturnType<typeof submissionCutoff>) {
  const time = new Date(createdAt).getTime();
  if (!Number.isFinite(time)) return false;
  return cutoff.inclusive ? time <= cutoff.instant.getTime() : time < cutoff.instant.getTime();
}

/** Recent eligible tracks, newest first, before lyric readability is checked. */
export function selectJuryCandidates(
  tracks: readonly JuryTrackCandidate[],
  now: Date,
  window: SubmissionWindow,
  limit = JURY_DAILY_LIMIT,
) {
  const cutoff = submissionCutoff(now, window);
  return tracks
    .filter((track) => track.workKind !== "album")
    .filter((track) => !track.instrumental && !track.alreadyReviewed)
    .filter((track) => createdBeforeCutoff(track.createdAt, cutoff))
    .sort((left, right) => new Date(right.createdAt).getTime() - new Date(left.createdAt).getTime())
    .slice(0, limit);
}
