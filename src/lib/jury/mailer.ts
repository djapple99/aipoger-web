export type JuryMail = { to: string; from: string; subject: string; html: string };
export type JuryMailer = { send(mail: JuryMail): Promise<{ id: string | null }> };

type FetchLike = (input: string, init: { method: string; headers: Record<string, string>; body: string }) => Promise<{
  ok: boolean;
  status: number;
  json: () => Promise<{ id?: string; message?: string } | null>;
}>;

/** Resend HTTPS API. The key stays in RESEND_API_KEY and is never written into the message. */
export function createResendMailer(options: { apiKey: string; fetchImpl?: FetchLike }): JuryMailer {
  const fetchImpl = options.fetchImpl ?? fetch;
  return {
    async send(mail) {
      const response = await fetchImpl("https://api.resend.com/emails", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${options.apiKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ from: mail.from, to: [mail.to], subject: mail.subject, html: mail.html }),
      });
      const payload = await response.json().catch(() => null);
      if (!response.ok) throw new Error(payload?.message || `Email provider returned ${response.status}`);
      return { id: payload?.id ?? null };
    },
  };
}
