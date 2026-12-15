/**
 * 把已导出的登录态 cookies 注入回本机调试浏览器（CDP 9222）。
 *
 * 用途：每次定时任务抓取前调用，确保即使 Chrome 被关闭重开、
 * 会话 cookie 丢失，也能恢复中交 / 千里马 / 铁建云链(crccep) / 中铁采购门户(crecgec)的登录态。
 *
 * 用法：node src/inject-cookies.mjs
 *   - 需浏览器已在 9222 端口运行（任务 prompt 会先确保启动）
 *   - cookies 来自 auth-state/*.json（gitignore，不含明文密码）
 *
 * 实现：走 CDP 的 Network.setCookies，按 domain/path 注入，
 *       不依赖具体页面，也不受页面 JS 的同源限制。
 */
import puppeteer from 'puppeteer';
import fs from 'node:fs';
import path from 'node:path';

const CDP = process.env.CDP_URL || 'http://localhost:9222';
const STATE_DIR = process.env.AUTH_STATE_DIR || path.resolve('./auth-state');
const FILES = ['zjzcw-cookies.json', 'qianlima-cookies.json', 'crccep-cookies.json', 'crecgec-cookies.json'];

function loadCookies() {
  const all = [];
  for (const f of FILES) {
    const p = path.join(STATE_DIR, f);
    if (!fs.existsSync(p)) {
      console.error(`[注入] 跳过不存在的文件: ${f}`);
      continue;
    }
    try {
      const list = JSON.parse(fs.readFileSync(p, 'utf8'));
      if (!Array.isArray(list)) continue;
      // 规整成 CDP Network.setCookies 需要的字段
      for (const c of list) {
        if (!c.name || !c.domain) continue;
        const cookie = {
          name: c.name,
          value: c.value,
          domain: c.domain,
          path: c.path || '/',
          httpOnly: !!c.httpOnly,
          secure: !!c.secure,
        };
        // expires: -1 表示会话 cookie；正数保留原过期时间
        if (typeof c.expires === 'number') cookie.expires = c.expires;
        if (c.sameSite && ['Strict', 'Lax', 'None'].includes(c.sameSite)) cookie.sameSite = c.sameSite;
        all.push(cookie);
      }
      console.error(`[注入] 载入 ${f}: ${list.length} 条`);
    } catch (e) {
      console.error(`[注入] 读取 ${f} 失败: ${e.message}`);
    }
  }
  return all;
}

let browser;
try {
  browser = await puppeteer.connect({ browserURL: CDP, defaultViewport: null });
} catch (e) {
  console.error(`[注入] 无法连接浏览器 ${CDP}: ${e.message}`);
  process.exit(2);
}

const cookies = loadCookies();
if (!cookies.length) {
  console.error('[注入] 没有可注入的 cookies');
  await browser.disconnect();
  process.exit(3);
}

let injected = 0;
let failed = 0;
try {
  const pages = await browser.pages();
  const page = pages[0] || (await browser.newPage());
  const client = await page.target().createCDPSession();
  const result = await client.send('Network.setCookies', { cookies });
  // Network.setCookies 无返回内容，成功即全部设置；逐个计数仅用于日志
  injected = cookies.length;
  console.error(`[注入] 已通过 CDP 注入 ${injected} 条 cookies`);
  await client.detach();

  // 简要验证：读回目标域的 cookie 数量
  const check = await page.target().createCDPSession();
  const doms = ['.iccec.cn', '.qianlima.com', 'www.crccep.cn', 'eproport.crecgec.com'];
  const summary = {};
  for (const d of doms) {
    const r = await check.send('Network.getCookies', { urls: [`https://${d.replace(/^\./, '')}`] });
    summary[d] = r.cookies.length;
  }
  await check.detach();
  console.log(JSON.stringify({ ok: true, injected, failed, cookiesByDomain: summary }));
} catch (e) {
  console.error(`[注入] 注入失败: ${e.message}`);
  console.log(JSON.stringify({ ok: false, error: e.message, injected, failed }));
  process.exitCode = 1;
} finally {
  await browser.disconnect();
}
