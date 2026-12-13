/**
 * 云端监控主入口
 * 流程：中交直抓 → 公开搜索 → 生成日报 → 保存 → 发邮件
 * 任一环节失败都不阻断其余环节，失败如实记录。
 */
import { fetchZjzcw, filterExpired } from './zjzcw.js';
import { searchPublic } from './search.js';
import { buildReport, saveReport } from './report.js';
import { sendReport } from './mail.js';

function todayStr(d = new Date()) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

async function main() {
  const date = todayStr();
  const started = Date.now();
  console.log(`=== 云端招标监控 ${date} 开始 ===`);

  // 1. 中交网直抓（境外 IP 可能失败，优雅降级）
  let zjzcw = { ok: false, error: '未执行', rows: [], expired: [] };
  if (process.env.SKIP_ZJZCW === '1') {
    zjzcw = { ok: false, error: '按 SKIP_ZJZCW=1 跳过', rows: [], expired: [] };
    console.log('[中交] 已跳过');
  } else {
    try {
      // ZJ_USE_LOGIN=1 时走供应商登录态抓取（需 ZJ_USER / ZJ_PASS）
      const useLogin = process.env.ZJ_USE_LOGIN === '1';
      const r = await fetchZjzcw({ useLogin });
      zjzcw = { ...r, expired: filterExpired(r.rows, { sinceDays: 7 }) };
      console.log(`[中交] ok=${r.ok} 去重=${r.rows.length} 已截止=${zjzcw.expired.length}`);
    } catch (e) {
      zjzcw = { ok: false, error: e.message, rows: [], expired: [] };
      console.error(`[中交] 异常: ${e.message}`);
    }
  }

  // 2. 公开搜索（9 类）
  let search;
  try {
    search = await searchPublic({});
    console.log(`[搜索] ok=${search.ok} ${search.stats.ok}/${search.stats.queries} 组命中, 原始 ${search.stats.raw} 条`);
  } catch (e) {
    search = { ok: false, byCat: {}, stats: { ok: 0, queries: 0, raw: 0 } };
    console.error(`[搜索] 异常: ${e.message}`);
  }

  // 3. 生成日报
  const markdown = buildReport({
    date,
    byCat: search.byCat,
    searchStats: search.stats,
    zjzcw,
  });

  // 4. 保存
  const saved = saveReport(markdown, { date, dir: process.env.REPORT_DIR || './reports' });
  console.log(`[日报] 已保存: ${saved}`);

  // 5. 发邮件（本地测试可用 SKIP_MAIL=1 跳过）
  let mailResult = null;
  if (process.env.SKIP_MAIL === '1') {
    console.log('[邮件] 按 SKIP_MAIL=1 跳过');
    mailResult = { messageId: 'skipped', skipped: true };
  } else {
    try {
      mailResult = await sendReport({
        subject: `工业电气招标日报 ${date}`,
        markdown,
      });
      console.log(`[邮件] 已发送: ${mailResult.messageId}`);
    } catch (e) {
      console.error(`[邮件] 发送失败: ${e.message}`);
      console.error('[邮件] 请检查 SMTP_USER / SMTP_PASS（授权码）是否正确配置');
    }
  }

  const summary = {
    date,
    ok: { zjzcw: zjzcw.ok, search: search.ok, mail: !!mailResult },
    counts: Object.fromEntries(Object.entries(search.byCat).map(([k, v]) => [k, v.length])),
    zjzcw: { dedup: zjzcw.rows.length, expired: zjzcw.expired.length, error: zjzcw.error },
    reportFile: saved,
    elapsedSec: Math.round((Date.now() - started) / 1000),
  };
  console.log('=== 汇总 ===');
  console.log(JSON.stringify(summary, null, 2));

  // 邮件失败视为整体失败（让 GitHub Actions 标记 red，便于发现）
  if (!mailResult) process.exitCode = 1;
}

main().catch((e) => {
  console.error('致命错误:', e);
  process.exitCode = 1;
});
