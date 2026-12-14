import puppeteer from "puppeteer";
const sleep = (ms)=>new Promise(r=>setTimeout(r,ms));
const b = await puppeteer.connect({browserURL:"http://localhost:9222", protocolTimeout:20000});
try {
  const pg = await b.newPage();
  const url = "https://eproport.crecgec.com/#/notice/notice?noticeType=1&serachText=" + encodeURIComponent("配电箱");
  await pg.goto(url, {waitUntil:"domcontentloaded", timeout:30000});
  await sleep(6500);
  const info = await pg.evaluate(()=>{
    const t = document.body.innerText;
    const m = t.match(/共\s*\d+\s*条/);
    return {
      url: location.href,
      hasCount: !!m,
      count: m ? m[0] : null,
      hasTable: document.querySelectorAll("tr.project").length,
      needLogin: t.includes("请登录") && !t.includes("共"),
      head: t.slice(0,220)
    };
  });
  console.log(JSON.stringify(info,null,1));
} catch(e){ console.log("ERR", e.message); }
finally { await b.disconnect(); }
