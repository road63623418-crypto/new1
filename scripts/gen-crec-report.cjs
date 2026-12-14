const fs = require("fs");
const d = require("./data/crec_merged_v2.json");
const path = require("path");
const REPORTS_DIR = process.env.REPORTS_DIR || path.resolve(__dirname, "../reports");
const DATE = process.env.REPORT_DATE || new Date().toISOString().slice(0,10);
const TODAY = process.env.REPORT_DATE || new Date().toISOString().slice(0,10);

// 原文链接: 两个平台列表行是JS跳转无直接href, 用搜索列表页URL+项目名定位
const TJ_LIST = "https://www.crccep.cn/findNoticesList?index=BiddingAnnouncement";
const ZT_LIST = "https://eproport.crecgec.com/#/notice/notice?noticeType=1";

const L = [];
L.push(`# 工业电气产品招标日报 ${DATE}`);
L.push("");
L.push(`> 数据源：铁建云链（crccep.cn）、中铁采购门户（eproport.crecgec.com）官网一手列表，本机浏览器登录后直抓，未用任何搜索聚合/二手来源。`);
L.push(`> 本报告为今日新增两平台的补充整理，与今早已发的「中交招采网+千里马」日报（招标监控-2026-12-14.md）并列，不重复。`);
L.push("");
L.push("## 概览");
L.push("");
L.push(`- **中铁采购门户（含截止时间）**：近 1 周发布、标题命中 10 类产品的对口公告 **${d.zt.length} 条**。其中截止/发售时间仍有效（≥今天）**${d.stat.ztOpen} 条**、已过期 ${d.stat.ztClosed} 条、无截止字段需核实 ${d.zt.length-d.stat.ztOpen-d.stat.ztClosed} 条。`);
L.push(`- **铁建云链（无截止状态）**：近 1 周对口公告 **${d.tj.length} 条**（平台列表无报名截止状态字段，需点原文核实）。`);
L.push(`- 命中品类集中在**低压配电箱/配电柜/开关柜**（${d.stat.ztCount+d.stat.tjCount} 条中的绝大多数），其余 8 类（工业插座、连接器、聚碳酸酯箱体、高压配电箱、检修电源箱、操作箱、控制箱、展位箱、岸电箱）近一周在这两个平台无对口公告，如实留空。`);
L.push(`- 两平台均为铁路/基建工程央企采购，普遍要求供应商准入、多为最低价法/竞争性谈判，投标人以中铁系合格供应商为主。`);
L.push("");
L.push("## 一、中铁采购门户专区（对口线索·含截止时间）");
L.push("");
L.push(`> 列表层提供「报价截止/标书发售截止」时间，据此标注是否仍有效（以 ${TODAY} 为界）。**标"可投"的请务必点原文二次核实**，标"已过"的可复盘采购节奏、跟踪后续增补。列表行无直接原文链接（JS 跳转），用下方搜索列表页按项目名检索定位。`);
L.push("");
L.push("| 项目 | 类别 | 地区 | 发布日期 | 截止/发售 | 状态 | 采购单位 |");
L.push("|---|---|---|---|---|---|---|");
for (const r of d.zt) {
  const status = r.dlStatus === "open" ? "🟢可投(需核实)" : (r.dlStatus === "closed" ? "🔴已过" : "⚠️需核实");
  const cat = r.low ? `${r.cat}(低相关)` : r.cat;
  L.push(`| ${r.name} | ${cat} | ${r.region||"—"} | ${r.date} | ${r.deadline||"列表未提供"} | ${status} | ${r.unit||"—"} |`);
}
L.push("");
L.push(`搜索列表页：${ZT_LIST}`);
L.push("");
L.push("## 二、铁建云链专区（对口线索·需核实）");
L.push("");
L.push(`> 平台列表无「报名中/已截止」状态字段，也无截止时间展示，详情页需登录查看。以下为近 1 周对口公告，**是否仍在报名请点原文确认**。列表行无直接原文链接（JS 跳转），用下方列表页按采购编号检索定位。`);
L.push("");
L.push("| 项目 | 类别 | 采购编号 | 发布日期 | 状态 |");
L.push("|---|---|---|---|---|");
for (const r of d.tj) {
  L.push(`| ${r.name} | ${r.cat} | ${r.no} | ${r.date} | ⚠️需原文核实 |`);
}
L.push("");
L.push(`列表页：${TJ_LIST}`);
L.push("");
L.push("## 三、重点提示");
L.push("");
const openItems = d.zt.filter(r => r.dlStatus === "open" && !r.low);
L.push(`1. **截止仍有效、可优先跟进（中铁门户 ${openItems.length} 条）**：如「新乡机械分公司配电箱询价」（12-15 截止）、「南京上元门房建6标配电箱招标」（标书发售 12-17）、「川藏铁路配电柜招标」（标书发售 12-15）、「中电科光申光电总部配电箱招标」（标书发售 12-15）、「望海路快速化改造配电箱询价」（12-14 17:00 截止）。**这些仍可能报名，建议立即点原文核实时限与资格要求**。`);
L.push("2. **中铁四局智能电气低压开关柜配件（中铁门户·12-14 发布）**：中铁四局旗下智能电气公司直采，12-16 截止，虽标「配件」低相关，但采购方对口度高，值得核实是否含贵司产品。");
L.push("3. **中铁建工集团系列集中放量（中铁门户）**：12-08~12-10 中铁建工多片区（贵州、北京平谷、广州、通甬高铁站房）密集采购配电箱，属集团级批量需求，可摸清中标价、跟踪年度框架。");
L.push("4. **高压开关柜稀缺品类（中铁门户）**：中铁工程装备集团「中铁1720号高压开关柜」（12-09，已过）——高压柜属主营高价值品类、竞争较小，建议跟踪后续批次。");
L.push("5. **铁建云链济南地铁7号线（12-08）**：中铁十四局电气化公司采购含配电箱、环控柜等，地铁项目对口；平台无截止状态，需点原文核实是否仍可报名。");
L.push("");
L.push("---");
L.push("");
L.push("数据来自铁建云链、中铁采购门户官网一手列表，经本机浏览器登录直抓、按项目名去重并按 10 类产品归类。截止时间、报名资格、技术要求均以公告原文为准；本报告仅供信息整理，不代替投标决策，也不代表联系采购方。");

const md = L.join("\n");
const outPath = `${REPORTS_DIR}/招标监控-${DATE}-铁建中铁平台.md`;
fs.writeFileSync(outPath, md, "utf8");
console.log("saved", outPath, md.length, "chars");
module.exports = { md, outPath };
