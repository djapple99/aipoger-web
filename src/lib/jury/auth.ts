import { timingSafeEqual } from "node:crypto";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { NextRequest, NextResponse } from "next/server";
import { isAdminEmail } from "@/lib/admin-emails";
import { readJuryConfig } from "@/lib/jury/config";

export function secretsMatch(provided: string, expected: string | null) {
  if (!expected) return false;
  const left = Buffer.from(provided);
  const right = Buffer.from(expected);
  if (left.length !== right.length) return false;
  return timingSafeEqual(left, right);
}

export function cronAuthorized(request: NextRequest) {
  const secret = process.env.CRON_SECRET?.trim();
  return secretsMatch(request.headers.get("authorization") ?? "", secret ? `Bearer ${secret}` : null);
}

export function digestAuthorized(request: NextRequest) {
  return secretsMatch(request.headers.get("x-aipoger-jury-secret") ?? "", readJuryConfig(process.env).digestSecret);
}

export function juryService(): SupabaseClient | null {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY ?? process.env.SUPABASE_SERVICE_KEY;
  if (!url || !key) return null;
  return createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
}

export async function requireJuryAdmin(request: NextRequest) {
  const token = request.headers.get("authorization")?.match(/^Bearer (.+)$/)?.[1];
  if (!token) return { error: NextResponse.json({ error: "請先登入。" }, { status: 401 }) };
  const admin = juryService();
  if (!admin) return { error: NextResponse.json({ error: "缺少服務設定。" }, { status: 500 }) };
  const { data, error } = await admin.auth.getUser(token);
  const email = data.user?.email?.trim().toLowerCase();
  if (error || !email) return { error: NextResponse.json({ error: "登入狀態已過期。" }, { status: 401 }) };
  const allowlist = readJuryConfig(process.env).adminEmails;
  const allowed = allowlist.length > 0 ? allowlist.includes(email) : isAdminEmail(email);
  if (!allowed) return { error: NextResponse.json({ error: "沒有評審團後台權限。" }, { status: 403 }) };
  return { admin, email };
}
