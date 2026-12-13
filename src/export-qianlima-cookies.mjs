/**
 * 导出千里马登录态 cookies
 *
 * 用法：
 *   1. 在本机已开启调试端口的 Chrome（9222）里，手动登录一次 www.qianlima.com
 *   2. 运行：node src/export-qianlima-cookies.mjs
 *   3. 生成 auth-state/qianlima-cookies.json（已 gitignore，不含明文密码）
 *
 * 之后抓取脚本复用这份 cookies，就不必每次登录/过验证码。
 */
import puppeteer from 'puppeteer';
import fs from 'node:fs';
import path from 'node:path';

const STATE_DIR = process.env.AUTH_STATE_DIR || path.resolve('./auth-state');
const OUT = path.join(STATE_DIR, 'qianlima-cookies.json');
const CDP = process.env.CDP_URL || 'http://localhost:9222';

let browser;
let created = false;
let page;
try {
  browser = await puppeteer.connect({ browserURL: CDP, defaultViewport: null });
  const pages = await browser.pages();
  // 优先挑已登录的乙方宝企业版页面（含 Admin-Token），其次任意 qianlima 页；
  // 避免误抓到 vip.qianlima.com/login 这种未登录页导致导出的 cookies 无效。
  page = pages.find((p) => /new_qd_yfbsite|qiye\.qianlima/.test(p.url()))
      || pages.find((p) => /qianlima\.com/.test(p.url()) && !/\/login/.test(p.url()));
  if (!page) {
    page = await browser.newPage();
    created = true;
    await page.goto('https://www.qianlima.com/', { waitUntil: 'domcontentloaded', timeout: 40000 });
    await new Promise((r) => setTimeout(r, 2000));
  }
  const url = page.url();
  const txt = await page.evaluate(() => (document.body.innerText || '').slice(0, 600));
  // 顶部仍有"登录 | 注册"基本可判为未登录
  const loggedIn = !/登录\s*\|\s*注册/.test(txt) && /退出|会员|欢迎您|个人中心/.test(txt);
  const cookies = (await page.cookies()).filter((c) => /qianlima\.com/.test(c.domain));
  fs.mkdirSync(STATE_DIR, { recursive: true });
  fs.writeFileSync(OUT, JSON.stringify(cookies, null, 2), 'utf8');
  console.log(JSON.stringify({ ok: true, loggedIn, count: cookies.length, url, file: OUT }, null, 2));
  if (!loggedIn) console.error('警告：看起来还没登录（顶部仍有 登录|注册），请先登录再导出，否则抓取会受限。');
} catch (e) {
  console.error('导出失败:', e.message);
  process.exitCode = 1;
} finally {
  if (page && created) await page.close().catch(() => {});
  if (browser) await browser.disconnect();
}
