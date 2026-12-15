# 工业电气招标监控 · 4平台版

在本机 WorkBuddy 上每天定时运行，用浏览器直抓四个权威平台的官网一手列表，按 10 类工业电气产品归类去重，生成 Markdown 日报并通过 Agent Mail 发到指定邮箱。

> 本仓库是**本机执行版**，不依赖 GitHub Actions 云端抓取。此前仓库里那套「云端版 + 公开搜索」方案已被替换——云端免 key 搜索会被各平台反爬挡住，覆盖不了真实对口公告。

## 四个数据源与收录口径

| 平台 | 入口 | 登录 | 收录口径 |
|---|---|---|---|
| 中交招采网 | `zjzcw.iccec.cn/procurementNotice` | cookie 注入 | **只收已截止**（状态明确"已截止/已结束"），近 14 天，标 🔴 |
| 千里马招标网 | `search.qianlima.com/#/search` | cookie 注入 | 近 1 周标题真命中 10 类的对口线索；列表无截止状态，标"需核实" |
| 铁建云链 | `crccep.cn/findNoticesList?index=BiddingAnnouncement` | cookie 注入 | 近 1 周对口线索；无截止字段，标 ⚠️需原文核实 |
| 中铁采购门户 | `eproport.crecgec.com/#/home` | cookie 注入（需验证码登录） | 近 1 周对口；列表有报价/标书发售截止时间，据此标 🟢可投 / 🔴已过 / ⚠️核实 |

四平台口径不同，**分开统计、不相加**。任何平台当天无符合项就如实写"无符合项"，不用聚合/转载/新闻稿凑数。

## 关注的 10 类产品

工业插座、连接器（防水/工业连接器）、聚碳酸酯箱体（PC 箱）、低压配电箱、高压配电箱（高压柜/开关柜）、检修电源箱、操作箱、控制箱、展位箱（地插箱/会展电源箱）、岸电箱。归类规则见 `scripts/filter-*.cjs` 与 `scripts/merge-crec.cjs`。

## 运行流程（本机 WorkBuddy 定时任务）

定时配置在 WorkBuddy automation（每天 09:00），其 prompt 描述完整流程；本仓库存放其中用到的脚本：

1. **浏览器准备**：确保本机 Chrome 以调试端口运行：
   ```
   "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" \
     --remote-debugging-port=9222 --user-data-dir=/tmp/chrome-cdp-profile \
     --no-first-run --no-default-browser-check "about:blank"
   ```
   再用 web-access skill 的 `check-deps.mjs` 确认 CDP 已连通（代理在 3456 端口）。

2. **注入登录态**：`node src/inject-cookies.mjs`
   从 `auth-state/*.json` 读取四平台 cookie（中交 / 千里马 / 铁建云链 / 中铁），经 CDP `Network.setCookies` 注入。cookie 文件不入库（见下方"敏感信息"）。

3. **抓取**：`scripts/scrape-*.mjs` 逐个平台搜索 15 组关键词，结果写入 `data/*.json`。
   脚本通过本机代理 `http://localhost:3456` 操作浏览器标签页；标签会话 ID 由环境变量 `CDP_TARGET` 提供（浏览器 `/json` 接口可查）。

4. **过滤归类**：`node scripts/filter-zj.cjs`、`node scripts/filter-qianlima.cjs`、`node scripts/merge-crec.cjs`，输出对口数据到 `data/`。

5. **生成日报**：`node scripts/gen-report.cjs` 与 `node scripts/gen-crec-report.cjs`，写入 `reports/招标监控-YYYY-MM-DD.md`（可用 `REPORT_DATE` / `REPORTS_DIR` 环境变量覆盖）。

6. **发信**：通过 Agent Mail 发精简纯文本正文到目标邮箱；完整表格只放本地 md。
   注意：126 邮箱会拦截「长正文 + 大量链接」，正文务必精简。

脚本里的临时数据目录 `data/`、报告目录 `reports/` 均为运行时产物，不入库。

## 关键抓取经验（踩坑记录）

- **中交**：站内搜索必须走 UI（input 原生 setter + `input` 事件，点 `.search-btn`），改 URL 参数无效；翻页 `.btn-next`。单次 CDP eval 15 秒超时，拆成"搜索/翻页/读取"多步短 eval。
- **千里马**：SPA，必须用真实键盘输入（`keyboard.type` delay 80ms），提交要点 `button.ant-input-search-button`（回车无效）；puppeteer 的 `el.click()` 会 `callFunctionOn` 超时，改用代理 `/eval` 做 DOM 操作 + puppeteer 仅负责键盘。标题格式含"( 关键词 在正文或附件中 )"提示后缀，须正则去掉再匹配，否则大量误分类。
- **铁建云链**：已改用登录态 cookie（2026-12-15 验证通过）；游客态也能读，但登录后查询更稳。登录走中国铁建统一认证 `sso.crcc.cn`，账号密码 + 腾讯滑块拼图验证码（仅登录那一步出现，登进后跳 `supportal.crccep.cn/door` 即不再显示）。cookie 含 `crcc-purportal-manage`(www.crccep.cn)、`crcc-supplier-subportal-gateway`(supportal.crccep.cn)、`JSESSIONID_OPENID`/`OPENID_LAST_TYPE`(sso.crcc.cn)，已导出到 `auth-state/crccep-cookies.json`。搜索框 `input.el-input__inner[6]`，点"查询"；数据行 `li.source-item`，无直接链接（JS 跳转），用列表页 + 采购编号定位。列表无截止状态字段，登录态与游客态字段一致。
- **中铁门户**：游客态搜索被限流，必须登录后注入 cookie。搜索框用 setter 清空 + 真实键盘输入，点 `button.luban-search` 会在**新标签页**打开结果；同 tab 改 hash 不刷新数据，每词需新开 tab。列表行 `tr.project`，截止时间在紧随的 `tr.ant-table-expanded-row`。后台 tab 渲染易"未就绪"或误判"暂无数据"，脚本需区分三种状态并重试。
- **登录态判据**：首页顶栏"请登录"是静态文案，**不能**当登录失效判据；应直接访问搜索页看是否返回"共 N 条" + `tr.project` 行数。`scripts/verify-crecgec-search.mjs` 是验证脚本。
- **cookie 寿命**：中铁 cookie（`ast`/`rft`）有效期数天，过期后无人值守无法过图片验证码，定时任务会跳过该平台并在邮件说明，其余平台照常出报。过期前需人工重登并重新导出 cookie 到 `auth-state/crecgec-cookies.json`。

## 敏感信息（务必遵守）

- `auth-state/`（cookie JSON）、`reports/`（生成的日报）、`data/`（中间数据）均在 `.gitignore` 中，不入库。
- 代码里不含账号密码、邮箱授权码、GitHub token、cookie 明文值。中铁登录账号仅记录在 WorkBuddy 定时任务 prompt 的失效处理段，用于人工重登，不在本仓库。
- 如需在本机恢复登录态，把导出的 cookie JSON 放回 `auth-state/` 即可；导出方法见 `src/inject-cookies.mjs` 注释。
