export type DigestMailItem = {
  title: string;
  comment: string;
  songUrl: string;
  coverUrl: string | null;
  approveUrl: string;
  editUrl: string;
};

function escapeHtml(value: string) {
  return value.replace(/[&<>"']/g, (char) => (
    { "&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;", "'": "&#39;" }[char] ?? char
  ));
}

function row(item: DigestMailItem) {
  const cover = item.coverUrl
    ? `<a href="${escapeHtml(item.songUrl)}"><img src="${escapeHtml(item.coverUrl)}" width="48" height="48" alt="" style="display:block;width:48px;height:48px;object-fit:cover;border-radius:6px;border:0"></a>`
    : "";
  return `<tr>
    <td width="56" valign="top" style="padding:8px 8px 8px 0">${cover}</td>
    <td valign="top" style="padding:8px 0;border-bottom:1px solid #2a2a2a">
      <a href="${escapeHtml(item.songUrl)}" style="color:#fff;font-size:14px;font-weight:700;text-decoration:none">${escapeHtml(item.title)}</a>
      <div style="margin:4px 0 6px;color:#ddd;font-size:13px;line-height:1.45">${escapeHtml(item.comment)}</div>
      <a href="${escapeHtml(item.approveUrl)}" style="color:#111;background:#ffb05c;text-decoration:none;font-size:12px;font-weight:800;padding:4px 8px;border-radius:999px">OK 發</a>
      <a href="${escapeHtml(item.editUrl)}" style="color:#ffb05c;font-size:12px;margin-left:10px">修改</a>
    </td>
  </tr>`;
}

/** Compact digest. Approve/edit links open the admin page; they do not publish. */
export function juryDigestHtml(input: { date: string; items: readonly DigestMailItem[] }) {
  const items = input.items.slice(0, 15);
  const body = items.length
    ? `<table role="presentation" width="100%" cellpadding="0" cellspacing="0">${items.map(row).join("")}</table>`
    : `<p style="color:#aaa;font-size:14px">今天沒有讀得到歌詞、尚未審過的投稿。</p>`;
  return `<!doctype html><html><body style="margin:0;background:#111;color:#eee;font-family:-apple-system,BlinkMacSystemFont,sans-serif">
<div style="max-width:560px;margin:0 auto;padding:16px 16px 28px">
  <p style="margin:0 0 6px;font-size:11px;letter-spacing:.16em;color:#ffb05c">AIPOGER 評審團</p>
  <h1 style="margin:0 0 8px;font-size:18px;font-weight:800">${escapeHtml(input.date)} 歌詞短評</h1>
  <p style="margin:0 0 12px;color:#9a9aa3;font-size:12px;line-height:1.5">最多 15 首。連結只打開審核頁，登入後按 OK 發才會排進 21:00–22:00。連結本身不會發布。</p>
  ${body}
</div></body></html>`;
}

export function juryDigestSubject(date: string, count: number) {
  return `AIPOGER 評審團 ${date} · ${count} 則待審`;
}
