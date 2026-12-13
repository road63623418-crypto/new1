/**
 * 日报生成模块：把搜索结果 + 中交数据拼成 Markdown
 * 结构对齐现有《工业电气产品招标日报》
 */
import fs from 'node:fs';
import path from 'node:path';

const CAT_NOTE = {
  '工业插座': '工业插座、插头、防爆插座',
  '连接器': '防水/工业连接器',
  '聚碳酸酯箱体': 'PC箱、塑料箱体',
  '低压配电箱': '低压配电箱、成套配电柜',
  '高压配电箱': '高压柜、高压开关柜',
  '检修电源箱': '检修箱、防爆检修箱',
  '操作箱': '操作箱、启停操作箱',
  '控制箱': '控制箱',
  '展位箱': '地面插座箱、会展电源箱',
  '岸电箱': '岸电箱、岸电插座箱、船舶岸电箱、岸电电源箱',
};

function todayStr(d = new Date()) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/** 从标题里粗判是否高度对口（用于重点提示打分） */
function relevanceScore(title, cat) {
  let s = 0;
  const t = title.toLowerCase();
  if (t.includes(cat.slice(0, 2))) s += 2;
  if (/防爆|防水|框架协议|年度协议/.test(t)) s += 1;
  if (/中标|公示/.test(t)) s -= 1;
  return s;
}

export function buildReport({ date, byCat, zjzcw, searchStats }) {
  const D = date || todayStr();
  const lines = [];
  const expRows = (zjzcw?.rows || []);
  const expired = zjzcw?.expired || [];

  // 统计数量
  const counts = {};
  let total = 0;
  for (const cat of Object.keys(CAT_NOTE)) {
    const n = (byCat[cat] || []).length;
    counts[cat] = n;
    total += n;
  }
  const zjExpiredCount = expired.length;
  total += zjExpiredCount;

  lines.push(`# 工业电气产品招标日报 ${D}`);
  lines.push('');
  lines.push(`> 云端自动生成（GitHub Actions）。数据来源：公开搜索 ${searchStats?.ok || 0}/${searchStats?.queries || 0} 组命中 + 中交招采网${zjzcw?.ok ? `直抓去重 ${expRows.length} 条、已截止近一周 ${zjExpiredCount} 条` : '（本次抓取不可用，见说明）'}。`);
  lines.push('');

  // 一、概览
  lines.push('## 一、概览');
  lines.push('');
  lines.push(`本次共抓到有效公告 **${total} 条**（公开搜索 ${Object.values(counts).reduce((a, b) => a + b, 0)} + 中交已截止 ${zjExpiredCount}），按 9 类产品统计：`);
  lines.push('');
  lines.push('| 产品类别 | 数量 | 备注 |');
  lines.push('|---|---:|---|');
  for (const [cat, note] of Object.entries(CAT_NOTE)) {
    lines.push(`| ${cat} | ${counts[cat]} | ${counts[cat] ? note : '**无新增**'} |`);
  }
  lines.push('');

  // 二、分区表格
  lines.push('## 二、分区公告表格');
  lines.push('');
  lines.push('> **对口可投公告以第四节「中交招采网专区」（浏览器直抓、字段完整）为准。** 下表为公开搜索（Google 新闻）补充的行业动态，多为新闻稿/汇总文，未经逐条核验截止时间与资质要求，仅供线索参考，点击原文核实后再跟进。');
  lines.push('');
  for (const [cat, note] of Object.entries(CAT_NOTE)) {
    const items = byCat[cat] || [];
    lines.push(`### ${cat}（${items.length} 条）`);
    lines.push('');
    if (!items.length) {
      lines.push('无新增。');
      lines.push('');
      continue;
    }
    lines.push('| 项目 | 摘要 | 发布 | 来源 |');
    lines.push('|---|---|---|---|');
    items
      .sort((a, b) => relevanceScore(b.title, cat) - relevanceScore(a.title, cat))
      .forEach((it) => {
        const title = it.title.replace(/\|/g, '/').slice(0, 70);
        const snip = (it.snippet || '').replace(/\|/g, '/').replace(/<[^>]+>/g, '').slice(0, 80);
        const pub = it.pub ? it.pub.slice(0, 16) : '—';
        lines.push(`| [${title}](${it.url}) | ${snip || '—'} | ${pub} | ${it.source === 'bing' ? 'Bing' : it.source === 'ddg' ? 'DDG' : '公开搜索'} |`);
      });
    lines.push('');
  }

  // 三、重点提示
  lines.push('## 三、重点提示');
  lines.push('');
  const ranked = [];
  for (const [cat, items] of Object.entries(byCat)) {
    for (const it of items) ranked.push({ ...it, cat, score: relevanceScore(it.title, cat) });
  }
  ranked.sort((a, b) => b.score - a.score);
  const top = ranked.slice(0, 5);
  if (top.length) {
    top.forEach((it, i) => {
      lines.push(`${i + 1}. **[${it.title.slice(0, 60)}]**（${it.cat}）——${(it.snippet || '').replace(/<[^>]+>/g, '').slice(0, 90) || '对口公告，详情见链接'} [原文](${it.url})`);
    });
  } else {
    lines.push('- 本次公开搜索未抓到可判定的重点公告。');
  }
  lines.push('');

  // 四、中交专区（只收已截止，按用户规则；无则整节不写）
  if (zjzcw?.ok && expired.length) {
    lines.push('## 四、中交招采网专区（只收已截止）');
    lines.push('');
    lines.push(`> 浏览器直抓官网，${KEYWORDS_COUNT} 组关键词去重 ${expRows.length} 条；按"只收已截止"规则列近一周 ${expired.length} 条。`);
    lines.push('');
    lines.push('| 项目 | 内容 | 编号 | 发布 | 报名/报价截止 | 状态 |');
    lines.push('|---|---|---|---|---|---|');
    expired.forEach((r) => {
      lines.push(`| ${r.name.slice(0, 45)} | ${r.cat || r.kw?.join('/') || '—'} | ${r.code} | ${r.pub || '—'} | ${r.deadline || '—'} | 🔴已截止 |`);
    });
    lines.push('');
    lines.push('**门槛提示**：中交系普遍要求供应商库合格供应商、不接受联合体、多为最低价法——已截止项目仅供复盘。');
    lines.push('');
  } else if (zjzcw && !zjzcw.ok) {
    lines.push('## 四、中交招采网专区');
    lines.push('');
    lines.push(`> 本次云端直抓不可用（${zjzcw.error || '未知原因'}）。按"无有效数据不占位"规则，本栏留空。可临时用转载站检索补充。`);
    lines.push('');
  }

  lines.push('---');
  lines.push('');
  lines.push('*本报告由云端定时任务自动生成，仅作信息整理，不代替投标决策。截止时间请以原文公告为准。*');

  return lines.join('\n');
}

const KEYWORDS_COUNT = 15;

export function saveReport(markdown, { date, dir } = {}) {
  const D = date || todayStr();
  const outDir = dir || path.resolve('./reports');
  fs.mkdirSync(outDir, { recursive: true });
  const file = path.join(outDir, `招标监控-${D}.md`);
  fs.writeFileSync(file, markdown, 'utf8');
  return file;
}

// 自测用假数据
if (import.meta.url === `file://${process.argv[1]}`) {
  const md = buildReport({
    date: todayStr(),
    byCat: {
      '工业插座': [{ title: '某地铁工业插座采购公告', url: 'https://example.com/a', snippet: '三相五极插座', pub: '2026-12-12', source: 'bing' }],
    },
    searchStats: { ok: 1, queries: 1 },
    zjzcw: { ok: true, rows: [], expired: [] },
  });
  console.log(md.slice(0, 900));
}
