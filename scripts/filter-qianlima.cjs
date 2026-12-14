const all = require('./data/ql_merged.json');

// 去掉千里马的 "( 关键词 在正文或附件中 )" / "( 关键词 在正文中 )" 提示后缀, 得到真实标题
function realTitle(t) {
  return t.replace(/\s*[（(]\s*[^）)]*在正文[^）)]*[）)]\s*$/, '').trim();
}
// 排除: 结果/中标公示/流废标 + 明显非电气(医疗/耗材/救护/租赁/服务/涂装/绿化等)
const EXCL = /中标候选人|中标结果|中标（成交）|中标\(成交\)|成交结果|成交公告|结果公示|流标|废标|终止|答疑补遗|租赁权|出租|土地|房屋|场地租赁|物业服务|保洁|食堂|绿化|苗木|印刷|广告位|拍卖|转让|股权|救护车|耗材|医院|卫生院|医疗|血液|门锁|标识标牌|酒店|检测业务|维保服务|汽车产品检验/;

// 10类关键词(基于真实标题)
const RULES = [
  ['岸电箱', /岸电箱|岸电插座箱|船舶岸电/],
  ['展位箱', /展位箱|地插箱|地面插座箱|会展电源箱|地插/],
  ['聚碳酸酯箱体', /聚碳酸酯箱|PC箱|聚碳酸酯箱体|塑料箱体/],
  ['高压配电箱', /高压开关柜|高压柜|高压配电箱|高压成套/],
  ['检修电源箱', /检修电源箱|检修箱|检修插座箱/],
  ['低压配电箱', /配电箱|配电柜|开关柜|配电屏|低压柜|配电箱柜/],
  ['操作箱', /操作箱|操作台/],
  ['控制箱', /控制箱|控制柜/],
  ['连接器', /连接器|插接件|航空插头|工业插头|防水插头/],
  ['工业插座', /插座|插头|插座箱/],
];
function classify(t) { for (const [c, re] of RULES) if (re.test(t)) return c; return null; }

let out = [];
all.forEach(x => {
  const rt = realTitle(x.title);
  if (EXCL.test(rt)) return;
  const cat = classify(rt);
  if (!cat) return;
  out.push({ ...x, realTitle: rt, cat });
});

// 按 bid 去重(已在上游做), 按日期+类别排序
out.sort((a, b) => b.date.localeCompare(a.date) || a.cat.localeCompare(b.cat));
const byCat = {}, byDate = {};
out.forEach(x => { byCat[x.cat] = (byCat[x.cat] || 0) + 1; byDate[x.date] = (byDate[x.date] || 0) + 1; });
console.error('严格筛选后', out.length);
console.error('类分布', JSON.stringify(byCat));
console.error('日期分布', JSON.stringify(byDate));
require('fs').writeFileSync('./data/ql_final.json', JSON.stringify(out, null, 2));
console.log(JSON.stringify({ total: out.length, byCat, byDate }));
