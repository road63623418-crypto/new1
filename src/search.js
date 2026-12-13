/**
 * 公开招标信息搜索模块（云端版）
 *
 * 实测结论（2026-12-12，云端/本机 IP 均验证）：
 *   - Bing RSS/网页：中文长查询被污染（"低压配电箱"→血压医疗），不可用
 *   - 百度/搜狗网页：触发验证码，云端必挂，不可用
 *   - 剑鱼/政府采购网/千里马等聚合站：403 反爬，不可用
 *   - Google News RSS：稳定可用，对"配电箱/开关柜/招标"有覆盖，
 *     但对"工业插座/防水连接器"等垂直细类零覆盖
 *
 * 因此本模块采用 Google News RSS 作公开补充源，并做严格相关性过滤；
 * 真正的主力对口公告来自 zjzcw.js 中交网直抓（游客态稳定、无需 key）。
 * 能力边界已如实写进日报，不做虚假承诺。
 */
import * as cheerio from 'cheerio';

// 10 类产品 → Google News RSS 查询词（挑覆盖较好的通用词，垂直细类交中交网）
export const PRODUCTS = [
  { cat: '工业插座', kws: ['工业插座 招标', '工业插头 采购'] },
  { cat: '连接器', kws: ['防水连接器 采购', '工业连接器 招标'] },
  { cat: '聚碳酸酯箱体', kws: ['聚碳酸酯 箱体 招标', 'PC箱 采购'] },
  { cat: '低压配电箱', kws: ['低压配电箱 招标', '配电柜 采购公告'] },
  { cat: '高压配电箱', kws: ['高压开关柜 招标', '高压柜 采购'] },
  { cat: '检修电源箱', kws: ['检修电源箱 招标', '防爆检修箱 采购'] },
  { cat: '操作箱', kws: ['操作箱 招标 采购'] },
  { cat: '控制箱', kws: ['控制箱 招标 采购'] },
  { cat: '展位箱', kws: ['展位箱 采购', '地面插座箱 招标'] },
  { cat: '岸电箱', kws: ['岸电箱 招标', '岸电插座箱 采购'] },
];

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/158.0.0.0 Safari/537.36';

async function fetchText(url, timeout = 20000) {
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(), timeout);
  try {
    const r = await fetch(url, {
      headers: { 'User-Agent': UA, 'Accept-Language': 'zh-CN,zh;q=0.9' },
      signal: ctl.signal,
    });
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    return await r.text();
  } finally {
    clearTimeout(t);
  }
}

/** Google News RSS 搜索 */
async function googleNews(query) {
  const url = `https://news.google.com/rss/search?q=${encodeURIComponent(query)}&hl=zh-CN&gl=CN&ceid=CN:zh-Hans`;
  const xml = await fetchText(url);
  if (!xml.includes('<rss')) throw new Error('非 RSS 响应');
  const $ = cheerio.load(xml, { xmlMode: true });
  const items = [];
  $('item').each((_, el) => {
    const title = $(el).find('title').text().trim();
    const link = $(el).find('link').text().trim();
    const pub = $(el).find('pubDate').text().trim();
    // 标题形如「标题 - 来源」，拆出来源
    const m = title.match(/^(.*?)\s+-\s+([^-]+)$/);
    const cleanTitle = m ? m[1].trim() : title;
    const sourceName = m ? m[2].trim() : '';
    if (title && link) items.push({ title: cleanTitle, url: link, pub, snippet: `来源：${sourceName}`, source: 'gnews' });
  });
  return items;
}

/**
 * 严格过滤：必须是招标/采购/中标类，且标题含产品相关词，
 * 排除医疗/百科/股价等噪音（Bing 污染问题在 RSS 里也要防）。
 */
function isRelevant(title, cat) {
  const t = title.toLowerCase();
  // 噪音主题直接排除
  if (/血压|舒张压|健康|医学科普|百度百科|知乎|股价|预中标.*电气股份|财报|多空辩论/.test(t)) return false;
  // 必须有招标/采购/中标信号
  if (!/招标|采购|投标|询价|询比|中标|公告|框架协议|比选|磋商|预中标/.test(t)) return false;
  // 电气行业上下文词（标题或摘要命中任一即可，新闻标题常不含精确产品名）
  const context = /电气|电力|配电|开关柜|变电|供电|电网|电器|插座|连接器|照明|机电/.test(t);
  if (!context) return false;
  return true;
}

/** 主入口：按 9 类搜索并归类去重 */
export async function searchPublic({ perKw = 10 } = {}) {
  const seen = new Set();
  const byCat = {};
  const stats = { queries: 0, ok: 0, raw: 0 };

  for (const p of PRODUCTS) {
    byCat[p.cat] = [];
    for (const kw of p.kws) {
      stats.queries++;
      try {
        const items = await googleNews(kw);
        if (items.length) stats.ok++;
        for (const it of items.slice(0, perKw)) {
          if (!isRelevant(it.title, p.cat)) continue;
          const key = it.url.replace(/[?#].*$/, '');
          if (seen.has(key)) continue;
          seen.add(key);
          stats.raw++;
          byCat[p.cat].push(it);
        }
      } catch (e) {
        console.error(`[搜索] ${kw} 失败: ${e.message}`);
      }
      await sleep(300);
    }
  }

  return { ok: stats.ok > 0, byCat, stats };
}

// 直接运行：带一个查询词则测单查询，否则跑全量
if (import.meta.url === `file://${process.argv[1]}`) {
  if (process.argv[2]) {
    const items = await googleNews(process.argv[2]);
    console.log(JSON.stringify({ kw: process.argv[2], count: items.length, sample: items.slice(0, 5) }, null, 2));
  } else {
    const res = await searchPublic({});
    console.log(JSON.stringify(res, null, 2).slice(0, 2000));
  }
}
