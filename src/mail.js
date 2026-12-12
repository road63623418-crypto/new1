/**
 * 邮件发送模块：用 nodemailer 走 126 SMTP
 * 凭证全部从环境变量读取（GitHub Actions Secrets），代码里不写明文。
 */
import nodemailer from 'nodemailer';

const SMTP_HOST = 'smtp.126.com';
const SMTP_PORT = 465;
const SMTP_SECURE = true;

export function createTransport() {
  const user = process.env.SMTP_USER;
  const pass = process.env.SMTP_PASS;
  if (!user || !pass) throw new Error('缺少 SMTP_USER 或 SMTP_PASS 环境变量');
  return nodemailer.createTransport({
    host: SMTP_HOST,
    port: SMTP_PORT,
    secure: SMTP_SECURE,
    auth: { user, pass },
  });
}

/** 发送日报邮件 */
export async function sendReport({ subject, markdown, to }) {
  const user = process.env.SMTP_USER;
  const recipient = to || process.env.MAIL_TO || user;
  const transporter = createTransport();

  // 正文：Markdown 直接作为纯文本发送（126 客户端可读），另附 HTML 简单转换
  const text = markdown;
  const html = markdownToHtml(markdown);

  const info = await transporter.sendMail({
    from: `"工业电气招标监控" <${user}>`,
    to: recipient,
    subject: subject || `工业电气招标日报 ${new Date().toISOString().slice(0, 10)}`,
    text,
    html,
  });
  return { messageId: info.messageId, accepted: info.accepted, rejected: info.rejected };
}

/** 极简 Markdown→HTML（标题/表格/列表/加粗/链接），够邮件阅读 */
function markdownToHtml(md) {
  const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const inline = (s) =>
    esc(s)
      .replace(/\[([^\]]+)\]\(([^)]+)\)/g, '<a href="$2">$1</a>')
      .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');

  const lines = md.split('\n');
  const out = [];
  let inTable = false;
  for (const raw of lines) {
    const line = raw.trimEnd();
    if (line.startsWith('|')) {
      const cells = line.split('|').slice(1, -1).map((c) => inline(c.trim()));
      if (!inTable) { out.push('<table border="1" cellpadding="4" cellspacing="0" style="border-collapse:collapse">'); inTable = true; }
      if (/^\|[\s:|-]+\|$/.test(line)) continue;
      out.push('<tr>' + cells.map((c) => `<td>${c}</td>`).join('') + '</tr>');
      continue;
    }
    if (inTable) { out.push('</table>'); inTable = false; }
    if (/^### /.test(line)) out.push(`<h3>${inline(line.slice(4))}</h3>`);
    else if (/^## /.test(line)) out.push(`<h2>${inline(line.slice(3))}</h2>`);
    else if (/^# /.test(line)) out.push(`<h1>${inline(line.slice(2))}</h1>`);
    else if (/^> /.test(line)) out.push(`<blockquote style="color:#666">${inline(line.slice(2))}</blockquote>`);
    else if (/^\d+\. /.test(line)) out.push(`<div>${inline(line)}</div>`);
    else if (/^- /.test(line)) out.push(`<div>${inline(line)}</div>`);
    else if (line === '') out.push('<br>');
    else out.push(`<div>${inline(line)}</div>`);
  }
  if (inTable) out.push('</table>');
  return `<div style="font-family:system-ui,-apple-system,sans-serif;font-size:14px;line-height:1.6">${out.join('')}</div>`;
}

// 自测：需配置环境变量
if (import.meta.url === `file://${process.argv[1]}`) {
  const res = await sendReport({
    subject: '云端监控发信自测',
    markdown: '# 测试\n\n这是一封云端监控发信自测邮件。',
  });
  console.log(JSON.stringify(res, null, 2));
}
