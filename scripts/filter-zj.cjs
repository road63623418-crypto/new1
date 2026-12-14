const d = require('./data/zj_all.json');

// tds: [1]编号 [2]名称 [3]省市 [4]类别 [5]方式 [6]发布时间 [7]报名截止 [8]状态
// 10类产品归类(优先级从高到低, 先命中先归类)
const RULES = [
  ['岸电箱', /岸电/],
  ['展位箱', /展位箱|地插|地面插座|会展电源|地面电源箱/],
  ['聚碳酸酯箱体', /聚碳酸酯|PC箱|塑料箱体|塑料箱/],
  ['高压配电箱', /高压柜|高压开关柜|高压配电|高压成套|高压控制柜/],
  ['检修电源箱', /检修电源箱|检修箱|检修电源|检修插座箱/],
  ['低压配电箱', /配电箱|配电柜|开关柜|配电屏|配电板|低压柜|低压配电/],
  ['操作箱', /操作箱|操作台|按钮箱/],
  ['控制箱', /控制箱|控制柜|控制屏/],
  ['连接器', /连接器|插接件|航空插头|工业插头|耦合器/],
  ['工业插座', /插座|插头|插座箱/],
];
function classify(title) {
  for (const [cat, re] of RULES) if (re.test(title)) return cat;
  return null;
}

// 排除明显非电气/非对口的标题(施工分包/绿化/检测/租赁/物业等泛工程, 且标题无电气产品实体)
const EXCLUDE = /绿化工程|水利业务分包|施工分包|检测辅助|钢结构|土建工程|劳务分包|房屋租赁|场地租赁|租赁权|物业服务|保洁|食堂|印刷|广告|苗木|花卉|窗帘|被服|家具采购/;

// 状态为已结束/已截止
const rows = new Map(); // 编号 -> row
for (const k in d) {
  const rs = d[k].rows || [];
  for (const r of rs) {
    if (!(r[8] === '已结束' || r[8] === '已截止')) continue;
    if (!rows.has(r[1])) rows.set(r[1], r);
  }
}

const out = {};
let n = 0;
for (const r of rows.values()) {
  const title = r[2];
  if (EXCLUDE.test(title)) continue;
  const cat = classify(title);
  if (!cat) continue;
  if (!out[cat]) out[cat] = [];
  out[cat].push({
    no: r[1], name: r[2], province: r[3], category: r[4],
    method: r[5], publish: r[6], deadline: r[7], status: r[8],
  });
  n++;
}

console.error('已截止总数', rows.size, '-> 10类对口', n);
for (const c in out) console.error(`  ${c}: ${out[c].length}`);
require('fs').writeFileSync('./data/zj_filtered.json', JSON.stringify(out, null, 2));
console.log(JSON.stringify({ total: n, byCat: Object.fromEntries(Object.entries(out).map(([k,v])=>[k,v.length])) }));
