// Yasal siteyi üretip GitHub Pages'e gönderir: site/ içeriği `gh-pages` dalına yazılır. Kaynak dallara dokunmaz.
// Kendi alan adıyla yayınlamak için .env'ye SITE_DOMAIN=homeaner.hilalaltunay.com yaz (önce DNS kaydı eklenmiş olmalı).
import { execFileSync } from 'node:child_process';
import { cpSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const git = (cwd, ...args) => execFileSync('git', args, { cwd, encoding: 'utf8' }).trim();

console.log(execFileSync(process.execPath, [path.join(root, 'scripts/gen-legal-site.mjs')], { encoding: 'utf8' }).trim());
if (readFileSync(path.join(root, 'site/tr/privacy.html'), 'utf8').includes('[iletişim e-postası]')) throw new Error('.env içinde EXPO_PUBLIC_SUPPORT_EMAIL boş; yayınlanmadı.');

const remote = git(root, 'remote', 'get-url', 'origin');
const tmp = mkdtempSync(path.join(tmpdir(), 'homeaner-site-'));
try {
  cpSync(path.join(root, 'site'), tmp, { recursive: true });
  git(tmp, 'init', '-q', '-b', 'gh-pages');
  for (const k of ['user.name', 'user.email']) git(tmp, 'config', k, git(root, 'config', k));
  git(tmp, 'add', '-A');
  git(tmp, 'commit', '-q', '-m', 'Publish legal site');
  // gh-pages yalnızca üretilmiş çıktıdır; her yayında yeniden yazılır
  git(tmp, 'push', '-q', '--force', remote, 'gh-pages');
  console.log('gh-pages gönderildi.');
} finally {
  rmSync(tmp, { recursive: true, force: true });
}
