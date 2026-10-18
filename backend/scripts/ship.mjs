// One command to ship everything:   npm run ship      (from the backend folder)
//   1. builds the web app
//   2. applies D1 migrations to the remote database
//   3. if backend/apify-keys.txt exists: loads those keys into the Cloudflare secret
//      APIFY_API_KEYS (one key per line or comma-separated) and clears the old
//      admin-page key list + pool state, so the secret pool is the single source
//      — the worker then auto-routes across them (lowest real spend first).
//   4. deploys the Worker
// Prereq (once): npx wrangler login
import { execSync, spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';

const run = (cmd, cwd) => execSync(cmd, { stdio: 'inherit', cwd: cwd ?? new URL('..', import.meta.url) });
const step = (t) => console.log(`\n=== ${t} ===`);

step('1/4 build web');
const web = new URL('../../web', import.meta.url);
if (!existsSync(new URL('node_modules', web))) run('npm install', web);
run('npm run build', web);

step('2/4 database migrations');
run('npx wrangler d1 migrations apply DB --remote');

const keyFile = new URL('../apify-keys.txt', import.meta.url);
if (existsSync(keyFile)) {
  step('3/4 Apify keys → Cloudflare');
  const keys = [...new Set(readFileSync(keyFile, 'utf8').split(/[\s,]+/).map((k) => k.trim()).filter(Boolean))].slice(0, 10);
  const bad = keys.filter((k) => !/^apify_api_[A-Za-z0-9]{10,}$/.test(k));
  if (bad.length) console.warn(`! ${bad.length} key(s) do not look like apify_api_… tokens and will probably 401:`, bad.map((k) => k.slice(0, 12) + '…'));
  if (!keys.length) {
    console.warn('apify-keys.txt is empty — skipping');
  } else {
    const r = spawnSync('npx', ['wrangler', 'secret', 'put', 'APIFY_API_KEYS'], {
      input: keys.join(','),
      stdio: ['pipe', 'inherit', 'inherit'],
      shell: true,
      cwd: new URL('..', import.meta.url),
    });
    if (r.status !== 0) process.exit(r.status ?? 1);
    for (const k of ['apify:pool:keys', 'apify:pool:state']) {
      try {
        run(`npx wrangler kv key delete "${k}" --binding CACHE --remote`);
      } catch {
        /* already absent */
      }
    }
    console.log(`✓ ${keys.length} key(s) loaded; old admin-page list cleared`);
  }
} else {
  step('3/4 Apify keys (skipped — no backend/apify-keys.txt)');
}

step('4/4 deploy');
run('npx wrangler deploy');
console.log('\n✓ Shipped.');
