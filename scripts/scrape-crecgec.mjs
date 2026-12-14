const BASE = "http://localhost:3456";
const KWS = process.argv.slice(2).length ? process.argv.slice(2) : [
  "配电箱","配电柜","开关柜","电源箱","检修箱","操作箱","插座","连接器","防水","控制箱","展位箱","地插箱","PC箱","聚碳酸酯","岸电箱"
];
const sleep = ms => new Promise(r => setTimeout(r, ms));
async function api(path, body) {
  const opt = body !== undefined ? { method: "POST", body } : {};
  const r = await fetch(BASE + path, opt);
  const txt = await r.text();
  try { return JSON.parse(txt); } catch { return txt; }
}
async function evalJs(target, js) {
  const res = await api(`/eval?target=${target}`, js);
  if (typeof res === "object" && "value" in res) {
    const v = res.value;
    if (typeof v === "string") { try { return JSON.parse(v); } catch { return v; } }
    return v;
  }
  return res;
}
const READ = `(()=>{const trs=[...document.querySelectorAll("tr.project")];const rows=trs.map(tr=>{const td=[...tr.querySelectorAll("td")].map(x=>x.innerText.trim());const ex=tr.nextElementSibling;let extra="";if(ex&&ex.classList.contains("ant-table-expanded-row"))extra=ex.innerText.replace(/\\n/g," ");let deadline="",region="",category="";const dm=extra.match(/(报价截止|标书发售截止)[：:]\\s*([\\d\\-\\s:]+)/);if(dm)deadline=dm[1]+"："+dm[2].trim();const rm=extra.match(/(华中区|华东区|华北区|华南区|西南区|西北区|东北区|港澳台区|海外区)/);if(rm)region=rm[1];const cm=extra.match(/采购公告\\s*([^\\s]+)/);if(cm)category=cm[1];return{name:td[0]||"",unit:td[1]||"",type:td[2]||"",date:td[3]||"",deadline,region,category};});const m=document.body.innerText.match(/共\\s*(\\d+)\\s*条/);const next=document.querySelector("li.ant-pagination-next");const nextDisabled=next?next.classList.contains("ant-pagination-disabled"):true;return JSON.stringify({total:m?+m[1]:0,nextDisabled,rows});})()`;

const out = {};
for (const kw of KWS) {
  const url = `https://eproport.crecgec.com/#/notice/notice?noticeType=1&serachText=${encodeURIComponent(kw)}`;
  let target, isEmpty = false, ready = false;
  try {
    const nt = await api("/new", url);
    target = nt.targetId;
    if (!target) { out[kw] = { error: "no target" }; continue; }
    for (let i = 0; i < 12; i++) {
      await sleep(1000);
      const st = await evalJs(target, `(()=>({rows:document.querySelectorAll("tr.project").length,empty:document.body.innerText.includes("暂无数据"),loaded:!!document.querySelector("tbody.ant-table-tbody")}))()`).catch(()=>({rows:0,empty:false,loaded:false}));
      if (st && st.rows > 0) { ready = true; break; }
      // 只有表格已渲染且明确暂无数据，才算真空（且至少等3秒）
      if (i >= 2 && st && st.empty && st.loaded) { isEmpty = true; ready = true; break; }
    }
    if (!ready) {
      await api(`/close?target=${target}`).catch(()=>{});
      const nt2 = await api("/new", url); target = nt2.targetId;
      for (let i = 0; i < 12; i++) {
        await sleep(1000);
        const st = await evalJs(target, `(()=>({rows:document.querySelectorAll("tr.project").length,empty:document.body.innerText.includes("暂无数据"),loaded:!!document.querySelector("tbody.ant-table-tbody")}))()`).catch(()=>({rows:0,empty:false,loaded:false}));
        if (st && st.rows > 0) { ready = true; break; }
        if (i >= 2 && st && st.empty && st.loaded) { isEmpty = true; ready = true; break; }
      }
    }
    if (!ready) { out[kw] = { error: "页面未就绪" }; console.error(`[${kw}] 未就绪`); continue; }
    if (isEmpty) { out[kw] = { total: 0, count: 0, rows: [] }; console.error(`[${kw}] 暂无数据`); continue; }
    await evalJs(target, `(()=>{const e=[...document.querySelectorAll("span")].find(x=>x.textContent.trim()==="近一周");if(e){e.click();return "ok"}return "no"})()`).catch(()=>{});
    await sleep(2000);
    // 近一周后可能变空
    const chkEmpty = await evalJs(target, `document.body.innerText.includes("暂无数据")`).catch(()=>false);
    if (chkEmpty) { out[kw] = { total: 0, count: 0, rows: [] }; console.error(`[${kw}] 近一周无数据`); continue; }
    const all = [];
    let r = await evalJs(target, READ);
    if (r && r.rows) all.push(...r.rows);
    let guard = 0;
    while (r && !r.nextDisabled && guard < 10) {
      guard++;
      await api("/click?target=" + target, "li.ant-pagination-next");
      await sleep(1200);
      r = await evalJs(target, READ);
      if (r && r.rows) all.push(...r.rows);
    }
    out[kw] = { total: r ? r.total : 0, count: all.length, rows: all };
    console.error(`[${kw}] total=${r?r.total:"?"} rows=${all.length}`);
  } catch (e) {
    out[kw] = { error: e.message }; console.error(`[${kw}] ERR ${e.message}`);
  } finally {
    if (target) await api(`/close?target=${target}`).catch(()=>{});
  }
}
console.log(JSON.stringify(out, null, 2));
