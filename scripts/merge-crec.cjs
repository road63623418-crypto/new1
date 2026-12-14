const fs = require("fs");

const crcc = require("./data/crcc_final.json"); // 铁建云链
const crecgecV2 = require("./data/crecgec_v2_all.json"); // 中铁门户 v2(带截止时间)
const crecgecV1 = require("./data/crecgec_all.json"); // 中铁门户 v1(补漏,如电源双切箱)

const RULES = [
  ["岸电箱", /岸电/],
  ["展位箱", /展位箱|地插|地面插座|会展电源/],
  ["聚碳酸酯箱体", /聚碳酸酯|PC箱|塑料箱体/],
  ["高压配电箱", /高压开关柜|高压柜|高压配电|高压成套/],
  ["检修电源箱", /检修箱|检修电源箱|检修插座箱/],
  ["低压配电箱", /配电箱|配电柜|开关柜|低压柜|配电屏|开关柜配件|电源双切箱/],
  ["操作箱", /操作箱|操作台/],
  ["控制箱", /控制箱|控制柜/],
  ["连接器", /连接器|插接件|航空插头/],
  ["工业插座", /插座|插头/],
];
function classify(t) { for (const [c, re] of RULES) if (re.test(t)) return c; return null; }

const EXCLUDE = /变压器软连接|锁脚连接器|锚杆垫片|接地端子|铜排|母线槽|软连接采购|防水材料|防水工程/;
const LOWARE = /辅材|元器件|配件/;
const SINCE = "2026-12-07"; // 近一周
const TODAY = process.env.REPORT_DATE || new Date().toISOString().slice(0,10);

// 合并v1+v2的中铁门户行(取并集, v2优先)
const merged = {};
for (const [kw, x] of Object.entries(crecgecV2)) merged[kw] = JSON.parse(JSON.stringify(x));
for (const [kw, x] of Object.entries(crecgecV1)) {
  if (!merged[kw] || !merged[kw].rows) merged[kw] = JSON.parse(JSON.stringify(x));
  else {
    const names = new Set(merged[kw].rows.map(r=>r.name));
    for (const r of (x.rows||[])) if (r.name && !names.has(r.name)) { merged[kw].rows.push(r); names.add(r.name); }
  }
}

const ztAll = [];
for (const kw in merged) {
  for (const r of (merged[kw].rows || [])) {
    if (!r.name || !r.date || r.date < SINCE) continue; // 近一周硬过滤
    if (EXCLUDE.test(r.name)) continue;
    const cat = classify(r.name);
    if (!cat) continue;
    let dl = r.deadline || "";
    const dm = dl.match(/(\d{4}-\d{2}-\d{2})/);
    const dlStatus = dm ? (dm[1] >= TODAY ? "open" : "closed") : "unknown";
    ztAll.push({ name: r.name, unit: r.unit, type: r.type, date: r.date, deadline: dl, dlStatus, region: r.region||"", cat, kw, low: LOWARE.test(r.name) });
  }
}
const ztSeen = new Set();
const zt = ztAll.filter(r => { if (ztSeen.has(r.name)) return false; ztSeen.add(r.name); return true; });
zt.sort((a, b) => b.date.localeCompare(a.date));

// 铁建云链(近一周硬过滤)
const tj = crcc.filter(r => r.date >= SINCE).map(r => ({ name: r.title, no: r.no, date: r.date, cat: r.cat, low: LOWARE.test(r.title) }));

// 跨平台去重
function pkey(s){return s.replace(/采购公告|招标公告|询价书|询价公告|谈判公告|集中采购|公开招标|框架协议|线上询价/g,"").replace(/[（）()\s、,，]/g,"").slice(0,18);}
let dup = 0;
for (const z of zt) {
  const zk = pkey(z.name);
  if (zk.length < 8) continue;
  const hit = tj.find(t => { const tk = pkey(t.name); return tk.length >= 8 && (zk.includes(tk.slice(0,8)) || tk.includes(zk.slice(0,8))); });
  if (hit) { z.dupWithTJ = true; dup++; }
}

const out = { zt, tj, stat: { ztCount: zt.length, tjCount: tj.length, dup, ztOpen: zt.filter(r=>r.dlStatus==="open").length, ztClosed: zt.filter(r=>r.dlStatus==="closed").length } };
fs.writeFileSync("./data/crec_merged_v2.json", JSON.stringify(out, null, 2));
console.error("中铁门户(近一周)", zt.length, "截止仍有效", out.stat.ztOpen, "/已过", out.stat.ztClosed, "铁建云链(近一周)", tj.length, "跨平台重复", dup);
const byCat = {};
[...zt, ...tj].forEach(r => byCat[r.cat] = (byCat[r.cat]||0)+1);
console.error("类分布", JSON.stringify(byCat));
console.log("done");
