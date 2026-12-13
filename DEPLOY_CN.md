# 国内云服务器部署方案（中交网登录抓全版）

> 目的：解决 GitHub Actions 境外 IP 抓不到中交招采网、且无持久磁盘存不了登录态的两个硬伤。
> 换成国内节点的云服务器后：国内 IP 能正常访问中交网 + 有持久磁盘可保存登录态（避免每次过滑块）。

## 一、为什么要换（问题复盘）

- 2026-12-13 云端日志：`[中交] ok=false`，报"未找到搜索框 / 境外 IP 被拦截"。
- 中交招采网游客态只能读到部分列表，「看全」需以**供应商身份登录**（登录页三种身份：会员/分包商/供应商）。
- 登录有**阿里云滑块验证码**，每次自动登录都要过、成功率不稳 → 必须复用登录态 cookies。
- GitHub Actions 每次是全新容器、无持久磁盘，存不住 cookies → 这是它抓不全的根本原因。
- 国内云服务器 = 国内 IP（能访问）+ 持久磁盘（能存登录态）→ 两个问题一起解决。

## 二、选什么服务器（成本明确）

腾讯云轻量应用服务器，Linux，国内节点（如广州/上海/北京）：

| 配置 | 规格 | 价格 | 够不够用 |
|---|---|---|---|
| **推荐** 2核4G | 60G SSD / 5M / 500GB流量 | 约 65 元/月；新客年付约 188 元/年 | 绰绰有余（跑个 Node + Chrome） |
| 省钱 2核2G | 50G SSD / 4M / 300GB | 约 50 元/月；新客年付 99 元 | 够用，内存略紧 |
| 活动款 4核4G | 40G / 3M / 300GB | 新客秒杀 38~109 元/年 | 抢到最划算 |

- 系统选 **Ubuntu 22.04 / 24.04**（装 Chrome + Node 方便）。
- 地域选国内大陆节点（广州/上海/北京），**不要选香港/境外**（境外 IP 同样被中交拦截）。
- 新客优惠每年都有，上方价格以购买时活动页为准。

## 三、部署步骤（拿到服务器后）

### 1. 服务器初始化（一次性）
```bash
# 装 Node 22、Chrome、中文字体
curl -fsSL https://deb.nodesource.com/setup_22.x | sudo -E bash -
sudo apt install -y nodejs google-chrome-stable fonts-wqy-zenhei fonts-noto-cjk
# 克隆代码
git clone https://github.com/road63623418-crypto/new1.git /opt/monitor
cd /opt/monitor
npm install
```

### 2. 配置环境变量（凭证只放这里，不进代码）
创建 `/opt/monitor/.env`（权限 600）：
```
SMTP_USER=road80@126.com
SMTP_PASS=126邮箱授权码
MAIL_TO=road80@126.com
ZJ_USE_LOGIN=1
ZJ_USER=中交供应商用户名
ZJ_PASS=中交密码
AUTH_STATE_DIR=/opt/monitor/auth-state
CHROME_PATH=/usr/bin/google-chrome
```
> 登录态 cookies 会保存在 `AUTH_STATE_DIR`，首次登录后长期复用；失效时脚本自动用账号密码重新登录并过滑块。

### 3. 先手动跑一次，确认登录成功
```bash
cd /opt/monitor
set -a && source .env && set +a
node src/index.js
# 看日志 [登录] 是否成功、[中交] ok 是否 true、邮件是否收到
```

### 4. 装定时任务（每天北京时间 9:00）
```bash
sudo crontab -e
# 加一行（国内服务器默认多为 UTC+8，若系统时区是 UTC 则写 1 9 * * *）
0 9 * * * cd /opt/monitor && set -a && source .env && set +a && node src/index.js >> /opt/monitor/run.log 2>&1
```
确认时区：`timedatectl | grep zone`，若非 `Asia/Shanghai` 则 `sudo timedatectl set-timezone Asia/Shanghai`。

## 四、需要老爷提供的两样东西

1. **一台国内云服务器**（按上面选配置购买；买好把 IP、SSH 用户名/密码或密钥发我，我来装）。
   - 若您已有腾讯云账号且愿授权我操作，也可以我指导您在控制台开。
2. **中交招采网供应商账号密码**（登录页选「供应商登录」的那个账号）。
   - 我会先在本机浏览器登录实测一次，确认「登录后能看全哪些字段」，再固化到脚本。

## 五、安全说明

- 账号密码、邮箱授权码只写进服务器的 `.env`（权限 600），不进代码、不进 git。
- 登录态 cookies 存本地磁盘，不上传任何地方。
- 部署完成后建议撤销 GitHub 的部署令牌（已无用）。

## 六、当前代码改造状态（2026-12-13 已完成）

- 新增 `src/auth.js`：登录态管理（复用 cookies / 账号密码登录 / 阿里云滑块模拟）。
- 改造 `src/zjzcw.js`：支持 `useLogin` 开关，登录后抓取。
- 改造 `src/index.js`：`ZJ_USE_LOGIN=1` 启用登录抓取。
- 更新 `.env.example`：补齐中交账号配置项。
- 全部语法校验通过；**待账号到手后实测登录流程**（滑块成功率需验证）。
