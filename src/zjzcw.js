/**
 * 中交招采网抓取模块（云端无头浏览器版）
 * 站点：https://zjzcw.iccec.cn
 * 已验证：游客态即可读取公告列表，无需登录/账号密码。
 * 关键：站内搜索必须走 UI 交互（直接改 URL 的 ?name= 参数无效）。
 */
import puppeteer from 'puppeteer';
import fs from 'node:fs';
import { ensureLogin } from './auth.js';

const BASE = 'https://zjzcw.iccec.cn';

/** 自动探测可用的 Chrome/Chromium 可执行文件（云端 Actions 自带系统 Chrome） */
function detectChrome() {
  if (process.env.CHROME_PATH && fs.existsSync(process.env.CHROME_PATH)) return process.env.CHROME_PATH;
  const candidates = [
    '/usr/bin/google-chrome',
    '/usr/bin/google-chrome-stable',
    '/usr/bin/chromium',
    '/usr/bin/chromium-browser',
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  ];
  for (const p of candidates) if (fs.existsSync(p)) return p;
  return undefined; // 交回 puppeteer 用自带 Chromium
}
const LIST_URL = BASE + '/procurementNotice';

// 关注的 10 类产品对应的搜索关键词
export const KEYWORDS = [
  '配电箱', '配电柜', '开关柜', '电源箱', '检修箱', '操作箱',
  '插座', '连接器', '防水', '控制箱', '展位箱', '地插箱',
  'PC箱', '聚碳酸酯', '岸电箱',
];

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/**
 * 抓取中交网公告列表
 * @returns {{ok:boolean, error?:string, rows:Array, stats:object}}
 */
export async function fetchZjzcw({ keywords = KEYWORDS, headless = true, useLogin = false } = {}) {
  const launchOpts = {
    headless,
    args: ['--no-sandbox', '--disable-setuid-sandbox', '--disable-dev-shm-usage'],
  };
  const chromePath = detectChrome();
  if (chromePath) launchOpts.executablePath = chromePath;

  let browser;
  const all = new Map();
  const stats = { searched: 0, succeeded: 0, failed: [] };

  try {
    browser = await puppeteer.launch(launchOpts);
    const page = await browser.newPage();
    await page.setUserAgent(
      'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/158.0.0.0 Safari/537.36'
    );
    await page.setDefaultNavigationTimeout(45000);

    await page.goto(LIST_URL, { waitUntil: 'domcontentloaded', timeout: 45000 });
    await sleep(2500);

    // 可选：先登录（供应商身份，复用 cookies 或账号密码登录）
    let loginInfo = null;
    if (useLogin) {
      loginInfo = await ensureLogin(page, {
        user: process.env.ZJ_USER,
        pass: process.env.ZJ_PASS,
      });
      console.error(`[中交] 登录: ${JSON.stringify(loginInfo)}`);
      await page.goto(LIST_URL, { waitUntil: 'domcontentloaded', timeout: 45000 });
      await sleep(2000);
    }

    // 确认搜索框存在（页面是否加载成功）
    const hasInput = await page.evaluate(() =>
      [...document.querySelectorAll('input')].some((x) => x.placeholder && x.placeholder.includes('搜索 采购公告'))
    );
    if (!hasInput) {
      throw new Error('未找到搜索框，页面可能未正常加载或境外 IP 被拦截' + (loginInfo ? `（登录:${loginInfo.ok}）` : ''));
    }

    for (const kw of keywords) {
      stats.searched++;
      try {
        // 走 UI 交互：原生 setter + input 事件 + 点搜索按钮
        await page.evaluate((keyword) => {
          const inp = [...document.querySelectorAll('input')].find(
            (x) => x.placeholder && x.placeholder.includes('搜索 采购公告')
          );
          if (!inp) return false;
          const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set;
          setter.call(inp, keyword);
          inp.dispatchEvent(new Event('input', { bubbles: true }));
          return true;
        }, kw);
        await page.click('button.search-btn');
        await sleep(1600);

        // 提取表格行
        const data = await page.evaluate(() => {
          const rows = [];
          document.querySelectorAll('tr').forEach((tr) => {
            const tds = [...tr.querySelectorAll('td')].map((td) =>
              td.innerText.trim().replace(/\s+/g, ' ')
            );
            if (tds.length >= 8 && /^FA|^ZXGC/.test(tds[1] || '')) {
              rows.push({
                code: tds[1], name: tds[2], area: tds[3], cat: tds[4],
                method: tds[5], pub: tds[6], deadline: tds[7], status: tds[8] || '',
              });
            }
          });
          return rows;
        });

        data.forEach((r) => {
          if (!all.has(r.code)) all.set(r.code, { ...r, kw: [kw] });
          else {
            const x = all.get(r.code);
            if (!x.kw.includes(kw)) x.kw.push(kw);
          }
        });
        stats.succeeded++;
        console.error(`[中交] ${kw}: ${data.length} 行`);
      } catch (e) {
        stats.failed.push(`${kw}: ${e.message}`);
        console.error(`[中交] ${kw} 失败: ${e.message}`);
      }
    }

    const rows = [...all.values()];
    return { ok: true, rows, stats };
  } catch (e) {
    return { ok: false, error: e.message, rows: [], stats };
  } finally {
    if (browser) await browser.close();
  }
}

/**
 * 从抓取结果中筛出「已截止」对口公告（按用户规则：只收已截止）
 * 默认只保留近 N 天发布的，避免老公告淹没重点；N=0 表示不限。
 */
export function filterExpired(rows, { sinceDays = 7 } = {}) {
  const cutoff = new Date();
  cutoff.setDate(cutoff.getDate() - sinceDays);
  const cutoffStr = `${cutoff.getFullYear()}-${String(cutoff.getMonth() + 1).padStart(2, '0')}-${String(cutoff.getDate()).padStart(2, '0')}`;

  return rows
    .filter((r) => /已结束|已截止/.test(r.status || ''))
    .filter((r) => !sinceDays || (r.pub || '') >= cutoffStr)
    .sort((a, b) => (b.pub || '').localeCompare(a.pub || ''));
}

// 直接运行时做一次自测
if (import.meta.url === `file://${process.argv[1]}`) {
  const res = await fetchZjzcw({ keywords: ['配电箱', '插座'] });
  console.log(JSON.stringify({ ok: res.ok, error: res.error, stats: res.stats, sample: res.rows.slice(0, 3) }, null, 2));
}
