/**
 * 部署辅助脚本：用 GitHub Token 配置仓库 Secrets
 * 令牌与授权码均从环境变量读取，不写入任何文件。
 *
 * 用法：
 *   GITHUB_TOKEN=xxx SMTP_USER=road80@126.com SMTP_PASS=授权码 MAIL_TO=road80@126.com \
 *   node deploy.mjs
 */
import nacl from 'tweetnacl';

const OWNER = 'road63623418-crypto';
const REPO = 'new1';
const API = 'https://api.github.com';

const token = process.env.GITHUB_TOKEN;
if (!token) throw new Error('缺少 GITHUB_TOKEN 环境变量');

const headers = {
  Authorization: `Bearer ${token}`,
  Accept: 'application/vnd.github+json',
  'X-GitHub-Api-Version': '2022-11-28',
  'User-Agent': 'demann-tender-monitor-deploy',
};

async function gh(path, opts = {}) {
  const r = await fetch(`${API}${path}`, { ...opts, headers: { ...headers, ...(opts.headers || {}) } });
  const text = await r.text();
  let data;
  try { data = JSON.parse(text); } catch { data = text; }
  if (!r.ok) throw new Error(`${opts.method || 'GET'} ${path} -> HTTP ${r.status}: ${typeof data === 'string' ? data.slice(0, 200) : JSON.stringify(data).slice(0, 200)}`);
  return data;
}

/** GitHub Secrets 需用仓库公钥做 sealed box 加密 */
async function encryptSecret(value) {
  const { key, key_id } = await gh(`/repos/${OWNER}/${REPO}/actions/secrets/public-key`);
  const keyBytes = Uint8Array.from(atob(key), (c) => c.charCodeAt(0));
  const encrypted = nacl.sealedbox.to({
    key: keyBytes,
    message: new TextEncoder().encode(value),
    nonce: nacl.randomBytes(nacl.sealedbox.nonceLength),
  });
  return { encrypted_value: btoa(String.fromCharCode(...encrypted)), key_id };
}

async function setSecret(name, value) {
  const enc = await encryptSecret(value);
  await gh(`/repos/${OWNER}/${REPO}/actions/secrets/${name}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ encrypted_value: enc.encrypted_value, key_id: enc.key_id }),
  });
  console.log(`  已设置 Secret: ${name}`);
}

async function main() {
  console.log('=== 配置 GitHub Secrets ===');

  // 验证令牌可用
  const user = await gh('/user');
  console.log(`令牌身份: ${user.login}`);

  const secrets = {
    SMTP_USER: process.env.SMTP_USER || 'road80@126.com',
    SMTP_PASS: process.env.SMTP_PASS,
    MAIL_TO: process.env.MAIL_TO || 'road80@126.com',
    SKIP_ZJZCW: process.env.SKIP_ZJZCW || '0',
  };
  if (!secrets.SMTP_PASS) throw new Error('缺少 SMTP_PASS 环境变量（授权码）');

  for (const [name, value] of Object.entries(secrets)) {
    await setSecret(name, String(value));
  }

  console.log('\n=== Secrets 配置完成 ===');
  console.log('接下来在 Actions 页面手动触发一次「工业电气招标日报」验证即可。');
}

main().catch((e) => {
  console.error('部署失败:', e.message);
  process.exitCode = 1;
});
