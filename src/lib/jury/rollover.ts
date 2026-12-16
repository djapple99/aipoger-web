import type { UnapprovedRollover } from "@/lib/jury/config";
import { nextTaipeiDate, taipeiReached2200 } from "@/lib/jury/time";

export type DraftDisposition = "leave" | "roll" | "expire";

/**
 * Unapproved drafts are only touched at 22:00 Taipei.
 * When the owner has not chosen roll vs expire, they stay put.
 */
export function unapprovedDisposition(
  now: Date,
  batchDate: string,
  rollover: UnapprovedRollover | null,
): DraftDisposition {
  if (!taipeiReached2200(now, batchDate)) return "leave";
  if (rollover === "roll") return "roll";
  if (rollover === "expire") return "expire";
  return "leave";
}

export function rolledBatchDate(batchDate: string) {
  return nextTaipeiDate(batchDate);
}
