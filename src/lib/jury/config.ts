import { JURY_DAILY_LIMIT } from "@/lib/jury/constants";

/**
 * Owner has not chosen these yet. Unset means the job reports a pending
 * decision and does not pick a side.
 */
export type SubmissionWindow = "before_today" | "include_today";
export type UnapprovedRollover = "roll" | "expire";

export type JuryConfig = {
  enabled: boolean;
  submissionWindow: SubmissionWindow | null;
  unapprovedRollover: UnapprovedRollover | null;
  sunoLyricsEnabled: boolean;
  model: string | null;
  digestSecret: string | null;
  tokenSecret: string | null;
  digestEmail: string | null;
  emailFrom: string | null;
  resendApiKey: string | null;
  adminEmails: string[];
  siteUrl: string;
  dailyLimit: number;
};

export type JuryEnv = Record<string, string | undefined>;

function clean(value: string | undefined) {
  const text = value?.trim();
  return text ? text : null;
}

export function parseSubmissionWindow(value: string | undefined): SubmissionWindow | null {
  const text = value?.trim();
  if (text === "before_today" || text === "include_today") return text;
  return null;
}

export function parseUnapprovedRollover(value: string | undefined): UnapprovedRollover | null {
  const text = value?.trim().toLowerCase();
  if (text === "roll" || text === "true") return "roll";
  if (text === "expire" || text === "false") return "expire";
  return null;
}

export function readJuryConfig(env: JuryEnv): JuryConfig {
  const site = (clean(env.NEXT_PUBLIC_SITE_URL) ?? "https://aipoger.com").replace(/\/$/, "");
  return {
    enabled: env.AIPOGER_JURY_ENABLED?.trim() === "true",
    submissionWindow: parseSubmissionWindow(env.AIPOGER_JURY_SUBMISSION_WINDOW),
    unapprovedRollover: parseUnapprovedRollover(env.AIPOGER_JURY_UNAPPROVED_ROLLOVER),
    sunoLyricsEnabled: env.AIPOGER_JURY_SUNO_LYRICS?.trim() === "true",
    model: clean(env.AIPOGER_JURY_MODEL),
    digestSecret: clean(env.AIPOGER_JURY_DIGEST_SECRET),
    tokenSecret: clean(env.AIPOGER_JURY_TOKEN_SECRET),
    digestEmail: clean(env.AIPOGER_JURY_DIGEST_EMAIL),
    emailFrom: clean(env.AIPOGER_JURY_EMAIL_FROM),
    resendApiKey: clean(env.RESEND_API_KEY),
    adminEmails: (env.AIPOGER_JURY_ADMIN_EMAILS ?? "")
      .split(",")
      .map((item) => item.trim().toLowerCase())
      .filter(Boolean),
    siteUrl: site.replace("://www.aipoger.com", "://aipoger.com"),
    dailyLimit: JURY_DAILY_LIMIT,
  };
}

export function pendingJuryDecisions(config: JuryConfig) {
  const pending: string[] = [];
  if (!config.submissionWindow) pending.push("AIPOGER_JURY_SUBMISSION_WINDOW");
  return pending;
}
