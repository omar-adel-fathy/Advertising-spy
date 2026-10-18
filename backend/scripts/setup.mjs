// One-shot Cloudflare setup for AdSpyer (idempotent — safe to re-run).
//   npm run setup
// Prereq:  npx wrangler login   (browser OAuth with the Cloudflare account that owns the project)
// What it does:
//   1. Creates the D1 database + KV namespace (reuses existing ones if already created)
//   2. Writes their real IDs into wrangler.jsonc automatically
//   3. Applies D1 migrations to the remote database
//   4. Prints the exact `wrangler secret put` commands for the remaining secrets
import { execSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';

const wr = (cmd, capture = true) => execSync(cmd, { encoding: 'utf8', stdio: capture ? ['pipe', 'pipe', 'pipe'] : 'inherit' });

const cfgPath = new URL('../wrangler.jsonc', import.meta.url);
let cfg = readFileSync(cfgPath, 'utf8');

let d1Id = /"database_id"\s*:\s*"((?!REPLACE)[^"]+)"/.exec(cfg)?.[1];
let kvId = /"binding":\s*"CACHE",\s*\n\s*"id"\s*:\s*"((?!REPLACE)[^"]+)"/.exec(cfg)?.[1];

// 1 + 2 — D1 -----------------------------------------------------------------
if (!d1Id) {
  // create OR read an existing database with the same name (wrangler errors carry the id too)
  let out = '';
  try {
    out = wr('npx wrangler d1 create adspyer-db');
  } catch (e) {
    out = `${e.stdout ?? ''}${e.stderr ?? ''}`;
  }
  d1Id = /database_id\s*=\s*"([a-f0-9-]+)"/.exec(out)?.[1];
  if (!d1Id) {
    // fall back: list databases and match by name
    try {
      const listing = wr('npx wrangler d1 list --json');
      const arr = JSON.parse(listing);
      const db = arr.find((d) => d.name === 'adspyer-db');
      if (db) d1Id = db.uuid;
    } catch { /* handled below */ }
  }
}
if (d1Id) {
  cfg = cfg.replace(/"database_id":\s*"REPLACE_ME_AFTER_SETUP"/, `"database_id": "${d1Id}"`);
  console.log('✓ D1 adspyer-db:', d1Id);
} else {
  console.warn('✗ Could not create/find adspyer-db — run `npx wrangler login` first, then re-run.');
}

// 1 + 2 — KV -----------------------------------------------------------------
if (!kvId) {
  let candidate = '';
  try {
    candidate = wr('npx wrangler kv namespace create CACHE');
  } catch (e) {
    candidate = `${e.stdout ?? ''}${e.stderr ?? ''}`;
  }
  kvId =
    /"id"\s*:\s*"([a-f0-9]+)"/.exec(candidate)?.[1] ??
    (() => {
      try {
        const arr = JSON.parse(wr('npx wrangler kv namespace list --json'));
        const ns = arr.find((ns) => (ns.title ?? '').endsWith('_CACHE'));
        if (ns) return ns.id;
      } catch { /* handled below */ }
      return null;
    })();
}
if (kvId) {
  cfg = cfg.replace(/"id":\s*"REPLACE_ME_AFTER_SETUP"/, `"id": "${kvId}"`);
  console.log('✓ KV CACHE:', kvId);
} else {
  console.warn('✗ Could not create/find the CACHE namespace — re-run after wrangler login.');
}

writeFileSync(cfgPath, cfg);

// 3 — remote migrations ------------------------------------------------------
if (d1Id) {
  try {
    console.log('• Applying D1 migrations (remote)…');
    wr('npx wrangler d1 migrations apply adspyer-db --remote', false);
  } catch (e) {
    console.warn('  migration warning:', e.message);
  }
}

// 4 — secrets checklist ------------------------------------------------------
console.log(`
════════════════════════════════════════════════════════
 Next: set the secrets (run each, paste the value at the prompt):

  npx wrangler secret put JWT_SECRET          # openssl rand -hex 32
  npx wrangler secret put ADMIN_USER          # your admin username
  npx wrangler secret put ADMIN_PASSWORD      # strong password (>= 8 chars)

 Apify (the ONLY data key you need — one free account = 1 key, up to 10 keys):

  npx wrangler secret put APIFY_API_KEYS      # apify_api_... keys, comma-separated
  (or manage them privately from the running app's /admin panel — recommended)

 Optional extras (safe to skip — app degrades gracefully without them):
  npx wrangler secret put NIM_API_KEYS        # NVIDIA build.nvidia.com key(s) — enables AI analysis
  npx wrangler secret put GOOGLE_CLIENT_ID    # Google OAuth client — enables Login with Google
  npx wrangler secret put GOOGLE_CLIENT_SECRET

 Then:  npm run deploy
════════════════════════════════════════════════════════`);
