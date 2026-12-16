import { createHmac, timingSafeEqual } from "node:crypto";
import { JURY_TOKEN_TTL_SECONDS } from "@/lib/jury/constants";

export type JuryLinkIntent = "approve" | "edit";

type TokenPayload = {
  id: string;
  date: string;
  intent: JuryLinkIntent;
  exp: number;
};

function sign(body: string, secret: string) {
  return createHmac("sha256", secret).update(body).digest("base64url");
}

export function signJuryToken(input: { id: string; date: string; intent: JuryLinkIntent }, secret: string, now = Date.now()) {
  const payload: TokenPayload = {
    id: input.id,
    date: input.date,
    intent: input.intent,
    exp: Math.floor(now / 1000) + JURY_TOKEN_TTL_SECONDS,
  };
  const body = Buffer.from(JSON.stringify(payload)).toString("base64url");
  return `${body}.${sign(body, secret)}`;
}

export function verifyJuryToken(token: string, secret: string, now = Date.now()): TokenPayload | null {
  const [body, mac] = token.split(".");
  if (!body || !mac || token.split(".").length !== 2) return null;
  const expected = sign(body, secret);
  const left = Buffer.from(mac);
  const right = Buffer.from(expected);
  if (left.length !== right.length || !timingSafeEqual(left, right)) return null;
  try {
    const payload = JSON.parse(Buffer.from(body, "base64url").toString("utf8")) as TokenPayload;
    if (!payload || typeof payload.id !== "string" || typeof payload.date !== "string") return null;
    if (payload.intent !== "approve" && payload.intent !== "edit") return null;
    if (!Number.isFinite(payload.exp) || payload.exp * 1000 <= now) return null;
    return payload;
  } catch {
    return null;
  }
}

/** Email links open the admin page. They never call the publisher. */
export function juryReviewUrl(siteUrl: string, input: { id: string; date: string; intent: JuryLinkIntent; token: string }) {
  const url = new URL("/admin/jury", siteUrl);
  url.searchParams.set("date", input.date);
  url.searchParams.set("item", input.id);
  url.searchParams.set("intent", input.intent);
  url.searchParams.set("token", input.token);
  return url.toString();
}
