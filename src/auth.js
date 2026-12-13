/**
 * 中交招采网登录态管理模块
 *
 * 背景（2026-12-13 实测）：
 *   - 登录入口 https://mla.iccec.cn/login?redirectUrl=... （中交统一认证）
 *   - 登录页三种身份：会员登录 / 分包商登录 / 供应商登录（老爷用「供应商登录」）
 *   - 表单：input#username1（用户名）+ input#password1（密码）
 *   - 验证码：阿里云滑块 #aliyunCaptcha-sliding-slider，需拖到最右
 *   - 游客态只能读列表的一部分，「看全」需供应商登录态
 *
 * 策略（优先复用登录态，避免每次过滑块）：
 *   1. 若有已保存的 cookies 且仍有效 → 直接复用
 *   2. 失效或不存在 → 用账号密码登录（含滑块）→ 保存新 cookies
 *   cookies 落盘在 AUTH_STATE_DIR（国内服务器有持久磁盘，GitHub Actions 没有——
 *   这也是必须换有状态服务器的原因之一）。
 */
import fs from 'node:fs';
import path from 'node:path';

const LOGIN_URL = 'https://mla.iccec.cn/login?redirectUrl=https%3A%2F%2Fzjzcw.iccec.cn%2F';
const STATE_DIR = process.env.AUTH_STATE_DIR || path.resolve('./auth-state');
const STATE_FILE = path.join(STATE_DIR, 'zjzcw-cookies.json');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** 加载已保存的登录态 cookies 到 page */
export async function loadAuthState(page) {
  try {
    if (!fs.existsSync(STATE_FILE)) return false;
    const cookies = JSON.parse(fs.readFileSync(STATE_FILE, 'utf8'));
    if (!Array.isArray(cookies) || !cookies.length) return false;
    await page.setCookie(...cookies);
    console.error(`[登录] 已加载 ${cookies.length} 条保存的 cookies`);
    return true;
  } catch (e) {
    console.error(`[登录] 加载登录态失败: ${e.message}`);
    return false;
  }
}

/** 保存当前 page 的 cookies 到磁盘 */
export async function saveAuthState(page) {
  try {
    const cookies = await page.cookies();
    fs.mkdirSync(STATE_DIR, { recursive: true });
    fs.writeFileSync(STATE_FILE, JSON.stringify(cookies, null, 2), 'utf8');
    console.error(`[登录] 已保存 ${cookies.length} 条 cookies`);
    return true;
  } catch (e) {
    console.error(`[登录] 保存登录态失败: ${e.message}`);
    return false;
  }
}

/** 检测当前是否已登录：中交 API 有 /user/info 之类，这里用页面 DOM 特征判断 */
export async function isLoggedIn(page) {
  try {
    const info = await page.evaluate(() => {
      const txt = document.body.innerText || '';
      // 已登录时顶部通常是用户名/退出，未登录显示"登录 注册"
      const loggedIn = /退出登录|个人中心|会员中心/.test(txt) && !/^\s*登录\s*$/m.test(txt);
      return { loggedIn, hasLoginBtn: /登录\s*注册/.test(txt) };
    });
    return info.loggedIn;
  } catch {
    return false;
  }
}

/** 模拟人类轨迹拖动阿里云滑块 */
async function slideCaptcha(page) {
  try {
    const slider = await page.$('#aliyunCaptcha-sliding-slider');
    if (!slider) {
      // 有些时候滑块用 iframe 或动态 id，尽力找
      const alt = await page.$('[id*="sliding-slider"], .aliyunCaptcha-sliding-slider');
      if (!alt) return false;
      return slideElement(page, alt);
    }
    return slideElement(page, slider);
  } catch (e) {
    console.error(`[登录] 滑块定位失败: ${e.message}`);
    return false;
  }
}

async function slideElement(page, el) {
  const box = await el.boundingBox();
  if (!box) return false;
  const startX = box.x + box.width / 2;
  const startY = box.y + box.height / 2;
  // 目标：拖到滑轨最右侧（滑块宽度约 40-60，滑轨约 300+）
  const endX = startX + 280;
  await page.mouse.move(startX, startY);
  await page.mouse.down();
  // 先慢后快，带轻微纵向抖动，模拟真人
  const steps = 24;
  for (let i = 1; i <= steps; i++) {
    const p = i / steps;
    const ease = p < 0.3 ? p * 0.5 : 0.15 + (p - 0.3) * 1.2;
    const x = startX + (endX - startX) * Math.min(ease, 1);
    const y = startY + (Math.random() - 0.5) * 2.5;
    await page.mouse.move(x, y, { steps: 1 });
    await sleep(15 + Math.random() * 25);
  }
  await page.mouse.up();
  await sleep(1500);
  return true;
}

/** 用账号密码登录（含滑块） */
export async function loginWithCredentials(page, { user, pass }) {
  if (!user || !pass) throw new Error('缺少中交账号或密码（ZJ_USER / ZJ_PASS）');
  console.error('[登录] 打开登录页...');
  await page.goto(LOGIN_URL, { waitUntil: 'domcontentloaded', timeout: 45000 });
  await sleep(2500);

  // 切到「供应商登录」tab
  await page.evaluate(() => {
    const tabs = [...document.querySelectorAll('*')].filter(
      (x) => (x.innerText || '').trim() === '供应商登录' && x.children.length === 0
    );
    if (tabs.length) tabs[0].click();
  });
  await sleep(800);

  // 填用户名密码（走原生 setter，兼容 Vue 响应式）
  await page.evaluate(({ u, p }) => {
    const setVal = (el, v) => {
      const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set;
      setter.call(el, v);
      el.dispatchEvent(new Event('input', { bubbles: true }));
      el.dispatchEvent(new Event('change', { bubbles: true }));
    };
    const userEl = document.querySelector('#username1') || document.querySelector('input.username');
    const passEl = document.querySelector('#password1') || document.querySelector('input.password');
    if (userEl) setVal(userEl, u);
    if (passEl) setVal(passEl, p);
  }, { u: user, p: pass });
  await sleep(500);

  // 过滑块（可能需要重试）
  for (let attempt = 1; attempt <= 3; attempt++) {
    const ok = await slideCaptcha(page);
    console.error(`[登录] 滑块尝试 ${attempt}/3: ${ok}`);
    await sleep(1200);
    if (await isLoggedIn(page)) break;
  }

  await sleep(2000);
  const logged = await isLoggedIn(page);
  if (logged) {
    await saveAuthState(page);
    return { ok: true, method: 'credentials' };
  }
  return { ok: false, error: '登录后仍未检测到登录态（可能滑块未通过或账号密码错误）' };
}

/**
 * 确保登录：优先复用保存的 cookies，失效则用账号密码登录。
 * @returns {{ok:boolean, method?:string, error?:string}}
 */
export async function ensureLogin(page, { user, pass, forceRelogin = false } = {}) {
  if (!forceRelogin) {
    const loaded = await loadAuthState(page);
    if (loaded) {
      await page.goto('https://zjzcw.iccec.cn/procurementNotice', { waitUntil: 'domcontentloaded', timeout: 45000 });
      await sleep(2000);
      if (await isLoggedIn(page)) return { ok: true, method: 'cookie' };
      console.error('[登录] 保存的 cookies 已失效，重新登录');
    }
  }
  return loginWithCredentials(page, { user, pass });
}

// 自测入口
if (import.meta.url === `file://${process.argv[1]}`) {
  const user = process.env.ZJ_USER;
  const pass = process.env.ZJ_PASS;
  console.log('登录模块自测（需要 ZJ_USER / ZJ_PASS 环境变量）');
  const puppeteer = (await import('puppeteer')).default;
  const browser = await puppeteer.launch({
    headless: false,
    args: ['--no-sandbox', '--disable-dev-shm-usage'],
    executablePath: process.env.CHROME_PATH || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  });
  const page = await browser.newPage();
  const r = await ensureLogin(page, { user, pass });
  console.log(JSON.stringify(r, null, 2));
  await browser.close();
}
