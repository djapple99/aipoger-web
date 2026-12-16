"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useCallback, useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";

type JuryItem = {
  id: string;
  song_title: string;
  song_url: string;
  cover_url: string | null;
  comment_text: string;
  status: string;
  scheduled_publish_at: string | null;
};

type Focus = { id: string; intent: "approve" | "edit" } | null;

function statusLabel(status: string) {
  if (status === "draft") return "待審";
  if (status === "approved") return "已排程";
  if (status === "published") return "已發布";
  if (status === "rejected") return "不發";
  if (status === "expired") return "已過期";
  return status;
}

function JuryReviewPage() {
  const params = useSearchParams();
  const date = params.get("date") ?? "";
  const focusId = params.get("item");
  const intent = params.get("intent");
  const token = params.get("token");
  const [items, setItems] = useState<JuryItem[]>([]);
  const [focus, setFocus] = useState<Focus>(null);
  const [message, setMessage] = useState("讀取中…");
  const [editing, setEditing] = useState<string | null>(null);
  const [draftText, setDraftText] = useState("");
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const { data } = await supabase.auth.getSession();
    const access = data.session?.access_token;
    if (!access) {
      const next = `${window.location.pathname}${window.location.search}`;
      window.location.assign(`/auth?owner=1&next=${encodeURIComponent(next)}`);
      return;
    }
    const query = new URLSearchParams();
    if (date) query.set("date", date);
    if (token) query.set("token", token);
    const response = await fetch(`/api/jury/review?${query.toString()}`, {
      headers: { Authorization: `Bearer ${access}` },
      cache: "no-store",
    });
    const payload = await response.json().catch(() => null);
    if (!response.ok) {
      setMessage(payload?.error || "沒有權限。");
      setItems([]);
      return;
    }
    setItems(payload.items ?? []);
    setFocus(payload.focus ?? null);
    setMessage(payload.date ? `${payload.date} · ${payload.items?.length ?? 0} 則` : "沒有清單");
  }, [date, token]);

  useEffect(() => {
    void load();
  }, [load]);

  const act = async (id: string, action: "approve" | "reject" | "edit", comment?: string) => {
    setBusy(true);
    try {
      const { data } = await supabase.auth.getSession();
      const access = data.session?.access_token;
      if (!access) return;
      const response = await fetch("/api/jury/review", {
        method: "POST",
        headers: { Authorization: `Bearer ${access}`, "Content-Type": "application/json" },
        body: JSON.stringify({ id, action, comment }),
      });
      const payload = await response.json().catch(() => null);
      if (!response.ok) {
        setMessage(payload?.error || "沒有儲存。");
        return;
      }
      setEditing(null);
      setMessage(action === "approve" ? "已排進 21:00–22:00，還沒公開。" : action === "reject" ? "這則不發。" : "已改好，還是草稿。");
      await load();
    } finally {
      setBusy(false);
    }
  };

  return (
    <main style={{ maxWidth: 720, margin: "0 auto", padding: "28px 16px 64px", color: "#eee", fontFamily: "sans-serif" }}>
      <p style={{ margin: 0, color: "#ffb05c", letterSpacing: "0.16em", fontSize: 12 }}>AIPOGER 評審團</p>
      <h1 style={{ margin: "8px 0", fontSize: 28 }}>今日歌詞短評</h1>
      <p style={{ color: "#a1a1aa", fontSize: 14, lineHeight: 1.6 }}>
        信件裡的 OK 發只會打開這頁。按下面的按鈕才會排程，連結本身不會發布。
        {intent === "approve" ? " 這次想審的是發布。" : intent === "edit" ? " 這次想審的是修改。" : ""}
      </p>
      <p role="status">{message}</p>
      <p><Link href="/admin" style={{ color: "#ffb05c" }}>回後台</Link></p>
      <div style={{ display: "grid", gap: 12 }}>
        {items.map((item) => {
          const focused = item.id === (focus?.id || focusId);
          return (
            <article key={item.id} id={`jury-${item.id}`} style={{
              display: "grid",
              gridTemplateColumns: "56px 1fr",
              gap: 12,
              padding: 12,
              borderRadius: 12,
              border: focused ? "1px solid #ffb05c" : "1px solid rgba(255,255,255,.12)",
              background: "#161616",
            }}>
              {item.cover_url ? (
                // Covers come from storage or the linked host, not a fixed image domain.
                // eslint-disable-next-line @next/next/no-img-element
                <img src={item.cover_url} alt="" width={48} height={48} style={{ width: 48, height: 48, objectFit: "cover", borderRadius: 8 }} />
              ) : <span />}
              <div>
                <a href={item.song_url} style={{ color: "#fff", fontWeight: 800 }}>{item.song_title}</a>
                <span style={{ marginLeft: 8, color: "#ffb05c", fontSize: 12 }}>{statusLabel(item.status)}</span>
                {editing === item.id ? (
                  <textarea value={draftText} onChange={(event) => setDraftText(event.target.value)} rows={3} style={{ width: "100%", marginTop: 8, background: "#000", color: "#fff", border: "1px solid #333", borderRadius: 8, padding: 8 }} />
                ) : <p style={{ margin: "6px 0 10px", lineHeight: 1.5 }}>{item.comment_text}</p>}
                {item.status === "draft" || item.status === "approved" ? (
                  <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                    <button type="button" disabled={busy} onClick={() => void act(item.id, "approve")} style={{ background: "#ffb05c", color: "#111", border: 0, borderRadius: 999, padding: "6px 12px", fontWeight: 800 }}>OK 發</button>
                    {editing === item.id ? (
                      <button type="button" disabled={busy} onClick={() => void act(item.id, "edit", draftText)}>儲存</button>
                    ) : (
                      <button type="button" disabled={busy} onClick={() => { setEditing(item.id); setDraftText(item.comment_text); }}>修改</button>
                    )}
                    <button type="button" disabled={busy} onClick={() => void act(item.id, "reject")}>不發</button>
                  </div>
                ) : null}
                {item.scheduled_publish_at && item.status === "approved" ? <p style={{ color: "#71717a", fontSize: 12 }}>排程 {new Date(item.scheduled_publish_at).toLocaleString("zh-TW", { timeZone: "Asia/Taipei" })}</p> : null}
              </div>
            </article>
          );
        })}
      </div>
    </main>
  );
}

export default function JuryAdminPage() {
  return (
    <Suspense fallback={<p style={{ color: "#eee", padding: 24 }}>讀取審核清單…</p>}>
      <JuryReviewPage />
    </Suspense>
  );
}
