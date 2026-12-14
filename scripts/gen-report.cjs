const fs = require('fs');
const zj = require('./data/zj_final.json');       // 中交 20 条已截止(近14天)
const ql = require('./data/ql_clean.json');       // 千里马 18 条对口(近一周)

const path = require("path");
const REPORTS_DIR = process.env.REPORTS_DIR || path.resolve(__dirname, "../reports");
const DATE = process.env.REPORT_DATE || new Date().toISOString().slice(0,10);

// 门槛提示规则
function zjThreshold(r) {
  const t = r.name;
  const hs = [];
  if (/框架协议|年度框架|框架价/.test(t)) hs.push('框架协议');
  if (/公开招标|其他途径公开招标/.test(r.method)) hs.push('需入供应商库');
  if (/最低价|询比|询价/.test(r.method)) hs.push('多为最低价法');
  if (/联合体/.test(t)) hs.push('核对联合体条款');
  if (!hs.length) hs.push('核对供应商库资格');
  return '中交系门槛：' + hs.join('、');
}

// 中交链接: 列表页搜索定位(编号唯一), 用编号构造站内检索入口
function zjLink(r) {
  return `https://zjzcw.iccec.cn/procurementNotice?name=${encodeURIComponent(r.no)}`;
}

// 按类别排序(10类顺序)
const CAT_ORDER = ['工业插座','连接器','聚碳酸酯箱体','低压配电箱','高压配电箱','检修电源箱','操作箱','控制箱','展位箱','岸电箱'];
const catIdx = c => CAT_ORDER.indexOf(c);

let md = `# 工业电气产品招标日报 ${DATE}\n\n`;
md += `> 生成时间：${DATE}　|　数据源：中交招采网、千里马招标网官网一手列表（本机浏览器直抓）\n\n`;

// 概览
const zjCount = zj.length;
const qlCount = ql.length;
md += `## 概览\n\n`;
md += `- **中交招采网（已截止口径）**：近 14 天内报名/报价已截止（状态标注"已结束/已截止"）且命中 10 类产品的对口公告 **${zjCount} 条**。\n`;
md += `- **千里马招标网（对口线索口径）**：近 1 周内发布、标题命中 10 类产品的对口线索 **${qlCount} 条**（平台列表无截止状态字段，需点原文核实）。\n`;
md += `- 两个平台统计口径不同，分别列示、不相加。中交为重点已截止公告（可用于复盘成交/摸清采购节奏）；千里马为在跟进线索（需原文核实是否仍可报名）。\n\n`;

// 一、中交
md += `## 一、中交招采网专区（已截止）\n\n`;
md += `收录口径：仅收录报名/报价/投标截止时间已过、状态明确标注"已截止/已结束"的对口公告；报名中/公示中一律不写。按发布时间倒序，聚焦近 14 天。\n\n`;
md += `| 项目 | 类别 | 编号 | 地区 | 发布日期 | 报名/报价截止 | 状态 | 门槛提示 | 原文链接 |\n`;
md += `|---|---|---|---|---|---|---|---|---|\n`;
const zjSorted = zj.slice().sort((a, b) => b.publish.localeCompare(a.publish) || catIdx(a.cat) - catIdx(b.cat));
for (const r of zjSorted) {
  const name = r.name.replace(/\|/g, '｜');
  const dl = r.deadline || '—';
  md += `| ${name} | ${r.cat} | ${r.no} | ${r.province || '—'} | ${r.publish.slice(0, 10)} | ${dl} | 🔴已截止 | ${zjThreshold(r)} | [查看公告](${zjLink(r)}) |\n`;
}
md += `\n`;

// 二、千里马
md += `## 二、千里马招标网专区（对口线索·需核实）\n\n`;
md += `> 本平台列表层无"报名中/已截止"状态字段，也未展示截止时间，详情页会触发人机验证故未逐条点开。以下为近 1 周内发布、标题命中 10 类产品的对口线索，**是否仍在报名请点原文确认**。每条均标注 ⚠️ 需原文核实截止时间。\n\n`;
md += `| 项目 | 类别 | 地区 | 发布日期 | 类型 | 状态说明 | 原文链接 |\n`;
md += `|---|---|---|---|---|---|---|\n`;
const qlSorted = ql.slice().sort((a, b) => b.date.localeCompare(a.date) || catIdx(a.cat) - catIdx(b.cat));
for (const r of qlSorted) {
  const name = r.realTitle.replace(/\|/g, '｜');
  const tg = /展位箱|地插|地面插座/.test(name) || /检修箱|检修电源箱/.test(name) || /插座箱/.test(name) ? ' ⭐已订阅词' : '';
  md += `| ${name}${tg} | ${r.cat} | ${r.province || '—'} | ${r.date} | ${r.type} | ⚠️ 需原文核实截止时间 | [查看原文](${r.href}) |\n`;
}
md += `\n`;

// 三、重点提示
md += `## 三、重点提示\n\n`;
md += `1. **振华重工系列（中交·已截止）**：12-03 至 12-07 密集出现吊具插头插座年度框架协议、电源转接插座、充电连接器等采购（FA00000761531、FA00000763114、FA00000763924 等），对口度高且为集团级批量需求——虽已截止，但契合"插头插座/岸电/连接器"主营，建议复盘成交价并盯紧下一轮框架招标。\n`;
md += `2. **良业科技系·北二环景观照明控制箱（中交·已截止）**：FA00000764878「北二环景观照明提升项目控制箱询比采购」12-13 截止，北京西城、景观照明场景，与历史重点买家良业科技画像高度一致；此类项目复购性强，值得跟踪后续增补。\n`;
md += `3. **中交苏南公司 12 月配电箱公开招标（中交·已截止）**：FA00000760797，江苏、公开招标、12-08 截止，是少见的月度集中招标；建议摸清中标供应商与价格，为下一月度招标做准备。\n`;
md += `4. **智能岸电箱采购（千里马·对口线索）**：12-08「又来沙港池工程智能岸电箱采购公开竞价公告」（江苏南通）、12-10「CCT港区岸电箱盖板改造」（广东广州），岸电箱属主营稀缺品类、竞争相对小，⚠️ 需点原文核实截止时间与报名条件。\n`;
md += `5. **低压配电箱线索集中（千里马·对口线索）**：12-14 单日出现防爆配电箱、低压配电柜、智能化配电箱等 7 条，含"中铁四局智能电气低压开关柜配件"（安徽淮南）；对口度高但需逐条核实是否仍可报名，避免错过窗口。\n\n`;

// 页脚
md += `---\n\n`;
md += `*数据来自中交招采网、千里马招标网官网一手列表，经本机浏览器直抓、按编号/项目去重并按 10 类产品归类。截止时间、报名资格、技术要求均以公告原文为准；本报告仅供信息整理，不代替投标决策，也不代表联系采购方。*\n`;

const outPath = `${REPORTS_DIR}/招标监控-${DATE}.md`;
fs.mkdirSync(REPORTS_DIR, { recursive: true });
fs.writeFileSync(outPath, md, 'utf8');
console.log('WROTE', outPath, md.length, 'chars');
console.log('中交', zjCount, '千里马', qlCount);
module.exports = { md, outPath, zjCount, qlCount };
