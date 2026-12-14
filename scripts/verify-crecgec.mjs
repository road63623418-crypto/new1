import puppeteer from "puppeteer";
const sleep = (ms)=>new Promise(r=>setTimeout(r,ms));
const b = await puppeteer.connect({browserURL:"http://localhost:9222", protocolTimeout:20000});
try {
  const pg = await b.newPage();
  await pg.goto("https://eproport.crecgec.com/#/home", {waitUntil:"domcontentloaded", timeout:30000});
  await sleep(6000);
  const info = await pg.evaluate(()=>({
    url: location.href,
    needLogin: document.body.innerText.includes("请登录"),
    len: document.body.innerText.length,
    head: document.body.innerText.slice(0,300)
  }));
  console.log(JSON.stringify(info,null,1));
} catch(e){ console.log("ERR", e.message); }
finally { await b.disconnect(); }
