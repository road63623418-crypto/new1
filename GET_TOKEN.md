# 获取 GitHub 令牌（一次性，约 3 分钟）

这台机器没登录 GitHub，推送代码需要一个 Personal Access Token（个人访问令牌）。您按下面步骤拿一个发我，我就能把代码推上去、并自动配好所有 Secrets（授权码不会写进代码）。

## 步骤

1. 打开：https://github.com/settings/tokens
   （登录您的 `road63623418-crypto` 账号）

2. 点右上角 **Generate new token** → **Generate new token (classic)**

3. 填写：
   - **Note**（备注）：随便填，比如 `tender-monitor-deploy`
   - **Expiration**（有效期）：选 `No expiration`（永久）或 90 days 都行
   - **勾选权限**（关键）：
     - ✅ `repo`（整组勾上，含 repo:status / repo_deployment / public_repo / repo:invite / security_events）
     - ✅ `workflow`（让 Actions 工作流能跑）

4. 拉到最底部点 **Generate token**。

5. 页面会显示一串 `ghp_...` 开头的令牌——**只显示一次**，立刻复制发给我。

## 安全说明

- 这个令牌只用于：把代码推到您的 `new1` 仓库 + 配置 4 个 Secrets。
- 用完后您可以在上面那个页面 **Revoke（撤销）** 它，安全无后顾之忧。
- 邮箱授权码（`KPrjt...`）我只会通过 GitHub Secrets 配置，绝不写进仓库代码文件。

## 发给我的格式

直接把这串 `ghp_...` 贴给我就行，我收到后一口气完成：推代码 → 配 Secrets → 手动触发验证 → 确认您邮箱收到日报。
