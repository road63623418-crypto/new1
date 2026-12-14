const API = 'http://localhost:3456';
const TARGET = process.env.CDP_TARGET || 'REPLACE_WITH_TAB_TARGET_ID';
const sleep = ms => new Promise(r => setTimeout(r, ms));

async function evalJS(code) {
  const r = await fetch(`${API}/eval?target=${TARGET}`, { method: 'POST', body: code });
  const j = await r.json();
  if (j.error) throw new Error(JSON.stringify(j));
  return j.value;
}

// 搜索关键词: 用 "采购编号、采购人、项目标题" 输入框(idx=6) + 查询按钮; 读取 li.source-item
function searchCode(kw) {
  return `(async()=>{
    const inp=document.querySelectorAll('input.el-input__inner')[6];
    const setter=Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype,'value').set;
    setter.call(inp,${JSON.stringify(kw)});
    inp.dispatchEvent(new Event('input',{bubbles:true}));
    const btn=[...document.querySelectorAll('button')].find(b=>b.textContent.trim()==='查询');
    btn.click();
    await new Promise(r=>setTimeout(r,1800));
    const lis=[...document.querySelectorAll('li.source-item')];
    const m=document.body.innerText.match(/共(\\d+)条/);
    return JSON.stringify({
      total:m?+m[1]:0,
      rows:lis.map(li=>{
        const spans=[...li.querySelectorAll('span')].map(s=>s.innerText.trim()).filter(Boolean);
        return {text:li.innerText.replace(/\\n/g,' | '), spans};
      })
    });
  })()`;
}

const kws = ['配电箱','配电柜','开关柜','电源箱','检修箱','操作箱','插座','连接器','防水','展位箱','地插箱','PC箱','聚碳酸酯','控制箱','岸电箱'];
const result = {};
for (const kw of kws) {
  try {
    const raw = await evalJS(searchCode(kw));
    const d = JSON.parse(raw);
    // 从 spans 提取: [日期, 编号, 标题, ...]
    d.rows = d.rows.map(r => {
      const sp = r.spans;
      const date = sp.find(s => /^\d{4}-\d{2}-\d{2}$/.test(s)) || '';
      const no = sp.find(s => /^(CR|FA|GK|ZX)/.test(s)) || '';
      const title = sp.find(s => s.length > 12 && !/^\d{4}-/.test(s) && !/^(CR|FA|GK|ZX)/.test(s) && !/置顶/.test(s)) || r.text;
      return { date, no, title };
    });
    result[kw] = d;
    console.error(`[${kw}] total=${d.total} rows=${d.rows.length}`);
  } catch (e) {
    console.error(`[${kw}] ERROR ${e.message}`);
    result[kw] = { error: e.message, rows: [] };
  }
  await sleep(400);
}
console.log(JSON.stringify(result));
