const API = 'http://localhost:3456';
const TARGET = process.env.CDP_TARGET || 'REPLACE_WITH_TAB_TARGET_ID';

async function evalJS(code) {
  const r = await fetch(`${API}/eval?target=${TARGET}`, { method: 'POST', body: code });
  const j = await r.json();
  if (j.error) throw new Error(JSON.stringify(j));
  return j.value;
}
const sleep = ms => new Promise(r => setTimeout(r, ms));

const READ = `(()=>{const rows=[...document.querySelectorAll('tr')].map(tr=>[...tr.querySelectorAll('td')].map(td=>td.innerText.trim())).filter(t=>t.length>=9 && t[1]);const m=document.body.innerText.match(/共(\\d+)页/);return JSON.stringify({pages:m?+m[1]:1,rows});})()`;
const NEXT = `(async()=>{const btn=document.querySelector('.btn-next');if(!btn||btn.classList.contains('is-disabled'))return JSON.stringify({ok:false});btn.click();await new Promise(r=>setTimeout(r,700));return JSON.stringify({ok:true});})()`;

function searchCode(kw) {
  return `(async()=>{const setter=Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype,'value').set;const input=document.querySelector('input[placeholder="搜索 采购公告"]');setter.call(input,${JSON.stringify(kw)});input.dispatchEvent(new Event('input',{bubbles:true}));document.querySelector('button.search-btn').click();await new Promise(r=>setTimeout(r,1600));return 'ok';})()`;
}

const kws = ['配电箱','配电柜','开关柜','电源箱','检修箱','操作箱','插座','连接器','防水','展位箱','地插箱','PC箱','聚碳酸酯','控制箱','岸电箱'];
const only = process.argv[2] ? [process.argv[2]] : kws;
const result = {};
for (const kw of only) {
  try {
    await evalJS(searchCode(kw));
    const first = JSON.parse(await evalJS(READ));
    const pages = first.pages;
    let rows = first.rows.slice();
    for (let p = 2; p <= pages; p++) {
      const nx = JSON.parse(await evalJS(NEXT));
      if (!nx.ok) break;
      const cur = JSON.parse(await evalJS(READ));
      rows = rows.concat(cur.rows);
    }
    // 按编号去重
    const seen = new Set();
    const uniq = rows.filter(r => { if (seen.has(r[1])) return false; seen.add(r[1]); return true; });
    result[kw] = { pages, rows: uniq };
    console.error(`[${kw}] pages=${pages} raw=${rows.length} uniq=${uniq.length}`);
  } catch (e) {
    console.error(`[${kw}] ERROR ${e.message}`);
    result[kw] = { error: e.message, rows: [] };
  }
  await sleep(300);
}
console.log(JSON.stringify(result));
