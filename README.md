# 工业电气招标监控 · 云端版（GitHub Actions）

把原来跑在本机 WorkBuddy 上的招标日报，搬到 GitHub Actions 云端定时运行。**本地电脑关机也照常抓取、照常发邮件**。

## 工作原理

```
每天北京时间 09:00（= UTC 01:00）
GitHub 云端自动启动一台 Linux 机器
   ├─ 中交招采网：无头浏览器直抓（游客态，字段完整）← 主力对口公告
   ├─ 公开搜索：Google 新闻 RSS，9 类产品补充行业线索（质量有限，见下）
   ├─ 生成 Markdown 日报 → reports/招标监控-YYYY-MM-DD.md
   └─ 通过 126 SMTP 发邮件到 road80@126.com
全程不依赖你的电脑是否开机。
```

## 数据来源的真实能力边界（务必先看）

我把主流免费用搜索源都实测过（2026-12-12）：

| 数据源 | 结果 | 结论 |
|---|---|---|
| **中交招采网浏览器直抓** | ✅ 稳定，游客态可读编号/截止/状态 | **主力来源**，德曼对口公告（振华、良业科技等）主要靠它 |
| Google 新闻 RSS | ✅ 可访问，但多为新闻稿/汇总文 | 补充线索，非可投公告，不做截止/资质保证 |
| Bing RSS / 网页 | ❌ 中文查询被污染（"低压"→血压） | 已弃用 |
| 百度 / 搜狗网页 | ❌ 触发验证码，云端必挂 | 已弃用 |
| 剑鱼/政府采购网等聚合站 | ❌ 403 反爬 | 已弃用 |

**这意味着**：云端版能稳定给您的是「中交招采网的对口公告 + 9 类行业线索」。而本机版原来那种覆盖政府采购网、各省公共资源交易中心、各企业采购平台的广度，靠免 key 的云端代码搜索做不到（全被反爬挡住）。若要恢复那个广度，唯一稳妥办法是接入**付费搜索 API**（如百度/Google 官方 API，或第三方招标数据 API）——需要账号和费用，您若想上我可以再接。

当前版本定位：**中交网对口公告的每日自动推送 + 行业线索补充**，不承诺等同本机智能搜索的覆盖率。

## 部署步骤（一次性，约 10 分钟）

### 第 1 步：准备 126 邮箱授权码（发邮件必需）

1. 网页登录 126 邮箱 → 设置 → POP3/SMTP/IMAP；
2. 开启 **SMTP 服务**，按提示拿一串**授权码**（16 位，不是登录密码）；
3. 记下这串授权码，下面要用。

> 发件邮箱就用 `road80@126.com`，收件也用它（自己发给自己）。

### 第 2 步：建 GitHub 仓库并上传代码

1. 注册/登录 GitHub（https://github.com），新建一个仓库，比如 `tender-monitor`；
   - 建议设为 **Private（私有）**，避免授权码等敏感信息泄露风险（虽然存在 Secrets 里，但私有更稳妥）。
2. 把本目录 `cloud-monitor/` 里的**所有文件和文件夹**（含隐藏的 `.github`）上传到仓库根目录。
   - 网页上传不会带隐藏文件夹，推荐用命令行：
     ```bash
     cd cloud-monitor
     git init
     git add .
     git commit -m "init"
     git remote add origin https://github.com/你的用户名/tender-monitor.git
     git branch -M main
     git push -u origin main
     ```

### 第 3 步：配置 Secrets（凭证只存这里，不写进代码）

在仓库页面：Settings → Secrets and variables → Actions → **New repository secret**，逐个添加：

| Secret 名 | 值 | 说明 |
|---|---|---|
| `SMTP_USER` | `road80@126.com` | 发件邮箱 |
| `SMTP_PASS` | 你的126授权码 | 第 1 步拿到的授权码 |
| `MAIL_TO` | `road80@126.com` | 收件邮箱 |
| `SKIP_ZJZCW` | `0` | 中交抓取开关；境外被封时设 `1` 跳过 |

### 第 4 步：测试运行

1. 仓库页面点 **Actions** 标签 → 左侧选「工业电气招标日报」→ 右侧 **Run workflow** → 手动跑一次；
2. 等几分钟，看是否收到邮件、日志有无报错；
3. 成功后就无需再管，每天 9:00 自动跑。

### 第 5 步（可选）：关掉本机旧任务

云端跑通后，把原来本机 WorkBuddy 那个每天 9:00 的监控任务停掉或删掉，避免两边重复发邮件。

## 本机测试（可选，不需要 GitHub）

```bash
cd cloud-monitor
npm install
cp .env.example .env     # 编辑 .env 填入 SMTP_PASS 等
CHROME_PATH="/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" npm start
```

- `CHROME_PATH` 让 puppeteer 复用本机 Chrome，省去下载；
- 不填则用 puppeteer 自带 Chromium；
- 只想测某模块：`npm run test:search` / `npm run test:report` / `npm run test:zjzcw`。

## 重要提醒（ GitHub Actions 的坑 ）

1. **免费额度**：私有仓库每月 2000 分钟 Actions 额度，本任务每天跑一次、每次约 3-8 分钟，完全够用。
2. **仓库休眠**：私有仓库若 **60 天无提交**，GitHub 会自动暂停定时任务。解决办法：偶尔 push 一次，或在仓库里放个小脚本每月自动 touch（需要时我可以加）。
3. **cron 可能延迟**：GitHub 繁忙时定时任务可能延后几分钟甚至跳过，属正常现象，不影响长期运行。
4. **中交网境外 IP**：runner 在美国，中交网对境外 IP 的态度不稳定。若某天日志显示中交抓取失败，日报其余部分照常、邮件照发；持续失败就把 `SKIP_ZJZCW` 设 `1`。
5. **搜索质量**：云端用 Bing/DDG 代码级检索，覆盖面和质量弱于本机 WorkBuddy 的智能搜索。若发现漏公告，可再补充关键词（改 `src/search.js` 的 `PRODUCTS`）。

## 文件结构

```
cloud-monitor/
├── .github/workflows/daily.yml   # 定时工作流（核心）
├── src/
│   ├── index.js     # 主入口：串起全流程
│   ├── zjzcw.js     # 中交网无头浏览器直抓
│   ├── search.js    # 9 类产品公开搜索
│   ├── report.js    # 生成 Markdown 日报
│   └── mail.js      # SMTP 发信
├── reports/         # 本地测试生成的日报
├── package.json
├── .env.example     # 环境变量模板
└── README.md        # 本说明
```
