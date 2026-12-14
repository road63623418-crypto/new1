import puppeteer from 'puppeteer';

const API = 'http://localhost:3456';
const TARGET = process.env.CDP_TARGET || 'REPLACE_WITH_TAB_TARGET_ID';
const SEARCH_URL = 'https://search.qianlima.com/#/search';
const sleep = ms => new Promise(r => setTimeout(r, ms));
const log = (...a)=>console.error('[QL]',...a);

async function proxyEval(code) {
  const r = await fetch(`${API}/eval?target=${TARGET}`, { method:'POST', body: code });
  const j = await r.json();
  if (j.error) throw new Error('proxyEval: '+JSON.stringify(j));
  return j.value;
}
async function proxyNavigate(url) {
  const r = await fetch(`${API}/navigate?target=${TARGET}`, { method:'POST', body: url });
  const j = await r.json();
  if (j.error) throw new Error('nav: '+JSON.stringify(j));
  return j;
}

const browser = await puppeteer.connect({ browserURL:'http://localhost:9222', defaultViewport:null, protocolTimeout: 30000 });
const pages = await browser.pages();
const page = pages.find(p => p.url().includes('qianlima.com'));
if (!page) { log('NO PAGE'); process.exit(1); }

// 用原生 setter 清空输入框并聚焦 (先清空再用键盘输入, 避免残留拼接)
const RESET_FOCUS = `(()=>{const ins=document.querySelectorAll('input[placeholder="请输入您要搜索的内容"]');if(!ins.length)return 'NO INPUT';const el=ins[0];const setter=Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype,'value').set;setter.call(el,'');el.dispatchEvent(new Event('input',{bubbles:true}));el.focus();return JSON.stringify({focused:document.activeElement===el,val:el.value})})()`;
const CLICK_SEARCH = `(()=>{const b=document.querySelector('button.ant-input-search-button');if(b){b.click();return 'clicked'}return 'notfound'})()`;
const CLICK_WEEK = `(()=>{const e=[...document.querySelectorAll('a')].find(x=>x.textContent.trim()==='近一周');if(e){e.click();return 'clicked'}return 'notfound'})()`;
const READ = `(()=>{const items=[...document.querySelectorAll('div.list-item___zC5tM')];const q=(it,s)=>{const x=it.querySelector(s);return x?x.innerText.trim():'';};const t=document.body.innerText;const fm=t.match(/(近一周|近一个月|近三个月|近半年|近一年|自定义)共找到(\\d+)条/);return JSON.stringify({filter:fm?fm[0]:'',count:items.length,items:items.map(it=>{const a=it.querySelector('a[href*="bid-"]');const href=a?a.href:'';const m=href.match(/bid-(\\d+)/);return {bid:m?m[1]:'',href,type:q(it,'div.prop___UayX-'),title:q(it,'div.title___19SbZ'),province:q(it,'div.province___3y10o'),date:q(it,'div.date___33tqS')};})})})()`;

async function search(kw) {
  await proxyNavigate(SEARCH_URL);
  await sleep(2200);
  const r = JSON.parse(await proxyEval(RESET_FOCUS));
  if (!r.focused) throw new Error('聚焦失败');
  // 真实键盘逐字输入
  await page.keyboard.type(kw, { delay: 80 });
  await sleep(200);
  const v = await proxyEval(`(()=>document.querySelectorAll('input[placeholder="请输入您要搜索的内容"]')[0].value)()`);
  if (v !== kw) throw new Error('输入值不符: '+v);
  await proxyEval(CLICK_SEARCH);
  await sleep(3500);
  // 点近一周筛选并等待刷新
  const w = await proxyEval(CLICK_WEEK);
  await sleep(3500);
  const raw = await proxyEval(READ);
  return JSON.parse(raw);
}

const kws = ['配电箱','配电柜','开关柜','电源箱','检修箱','操作箱','插座','连接器','防水','控制箱','展位箱','地插箱','PC箱','聚碳酸酯','岸电箱'];
const only = process.argv[2] ? [process.argv[2]] : kws;
const result = {};
for (const kw of only) {
  try {
    const d = await search(kw);
    const seen = new Set();
    d.items = d.items.filter(x => { if (!x.bid || seen.has(x.bid)) return false; seen.add(x.bid); return true; });
    result[kw] = d;
    log(`[${kw}] filter=${d.filter} count=${d.count} uniq=${d.items.length}`);
  } catch (e) {
    log(`[${kw}] ERROR ${e.message}`);
    result[kw] = { error: e.message, items: [] };
  }
}
console.log(JSON.stringify(result));
await browser.disconnect();
