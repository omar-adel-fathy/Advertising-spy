# AdSpyer — Deploy to Cloudflare (Apify-only, A-to-Z)

One Cloudflare Worker serves **both** the API (`/api/*`) and the built SPA (`web/dist`).
**The only data key you need is Apify** — TikTok, Instagram, YouTube and Meta are all
scraped through Apify. No YouTube API key, no Google OAuth, no NVIDIA NIM required
(the app degrades gracefully without them: Google just disables "Login with Google",
NIM just falls back to the disclosed local heuristic, YouTube scrapes through Apify
like everything else).

> Live deployment: `https://adspyer.adspy.workers.dev`

Everything below works from Windows PowerShell. **PowerShell gotcha #1:** inside
PowerShell, `curl` is a broken alias for `Invoke-WebRequest` (it fails with
*"Could not create SSL/TLS secure channel"*). Always use **`curl.exe`**.

## Step 0 — Prerequisites (2 minutes)

```powershell
cd backend
npm install
npx wrangler login     # opens the browser → log in with your Cloudflare account
npx wrangler whoami    # should print your email + account ID
```

## Step 1 — Provision (creates D1 + KV and writes their real IDs automatically)

```powershell
npm run setup
```

This creates the `adspyer-db` D1 database and the `CACHE` KV namespace, patches
`wrangler.jsonc` with the real IDs, and applies the migrations to the remote
database. Safe to re-run at any time.

## Step 2 — Set secrets (only 3 are required)

Run each command and paste the value at the prompt:

```powershell
# Session signing — generate a fresh one:
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))" | npx wrangler secret put JWT_SECRET

npx wrangler secret put ADMIN_USER          # admin panel username
npx wrangler secret put ADMIN_PASSWORD      # admin panel password (>= 8 chars)
```

## Step 3 — Build the SPA + deploy

```powershell
cd ../web
npm install
npm run build            # produces ../web/dist which the Worker serves
cd ../backend
npm run deploy
```

Your worker URL (`https://adspyer.<subdomain>.workers.dev`) prints at the end.
If the URL doesn't resolve in a browser, register your workers.dev subdomain once:
**Cloudflare Dashboard → Workers & Pages → Register a subdomain** (choose a name,
verify your email). Hint: when a `wrangler` command prints *▲ WARNING* lines in
PowerShell they render as scary red `node.exe :` blocks — read the text before its
`Success!`; warnings are not failures.

## Step 4 — Add your Apify keys (the one data key)

**Recommended:** open `https://<your-worker-url>/admin`, log in with
`ADMIN_USER` / `ADMIN_PASSWORD`, and add your keys in the **Apify keys** card.
They're stored privately server-side (KV), shown masked-only, and never returned
raw by the API.

*Env fallback (if you prefer secrets):*
```powershell
npx wrangler secret put APIFY_API_KEYS   # apify_api_… keys, comma-separated (the pool rotates them)
```

Get keys: **apify.com → Settings → API & Integrations → API tokens**.
Every free Apify account gives ~$5/month of platform credit, and you can use up
to **10 keys at once** — the pool reads each key's real monthly USD spend from
Apify and always routes scrapes to the cheapest key first.

## Step 5 — Verify it's real

```powershell
curl.exe https://<your-worker-url>/api/health
# → { "ok": true, "configured": { "apify": true, "jwt": true, "admin": true, ... } }
```

`configured.apify` flips to `true` once ≥1 Apify key exists (admin panel or secret).
Then: log in → Spy a competitor → raw platform data (views/likes/comments/shares)
arrives through Apify, normalized server-side and cached in KV — missing metrics
show as "not available", never invented numbers.

## How the cost optimization works (why you won't run out)

- **Up to 10 keys × ~$5 free credit ≈ $50/month of scraping at zero cost.**
- The pool reads every key's **real monthly spend in USD** from Apify
  (`/v2/users/me/usage/monthly`) and prefers the **cheapest key first**. A key at
  your budget ceiling (`APIFY_BUDGET_USD_PER_KEY`, default **4.5 USD**) is skipped
  automatically. A 401/402/403/429/5xx trips it out for the day as a reactive net.
- Every lookup is cached in KV (~6h, `APIFY_CACHE_TTL_H`) → 100 users searching
  the same competitor = **1 scrape, not 100**.
- Reverse account search (`/api/spy/profiles`) caches 24h; the pricier Instagram
  actor only runs when TikTok yields few handles (or `deep=1`).
- Daily per-user caps (`DAILY_SCOOPS`, `DAILY_HARVEST`, `DAILY_ANALYSES` in
  `wrangler.jsonc` vars) keep usage predictable.
- AI analysis uses NVIDIA NIM when keys exist, otherwise a disclosed local
  heuristic — nothing breaks without NIM.
- All actor IDs are one-line overrides in `wrangler.jsonc`
  (`APIFY_ACTOR_*`) if you ever switch actors in Apify Store.

## Troubleshooting

| Symptom | Fix |
| --- | --- |
| `curl` → "Could not create SSL/TLS secure channel" | Use `curl.exe`, not `curl` (PowerShell alias). |
| Worker URL doesn't resolve | Register a workers.dev subdomain (Dashboard → Workers & Pages), or add a custom domain under the Worker's Settings → Domains. |
| 404 on `/` right after redeploy | Rebuild `web/` (`npm run build`) — the Worker serves `web/dist`. |
| `NO_APIFY_KEYS` errors in the app | No Apify key yet → add it in `/admin` → Apify keys (or `wrangler secret put APIFY_API_KEYS`). |
| `SCOOP_LIMIT` / `HARVEST_LIMIT` | Daily per-user caps; raise them in `wrangler.jsonc` `vars`. |
| `wrangler d1 migrations apply` asks about time travel | Answer `y` — D1 has automatic PITR. |
| Scrape returns 503 `ALL_KEYS_EXHAUSTED` | All keys tripped for the day or over budget; add another key or raise `APIFY_BUDGET_USD_PER_KEY`. |

## Custom domain (optional)

Cloudflare Dashboard → Workers & Pages → adspyer → Settings → Domains & Routes →
Add your domain (must be a zone on the same account). No code changes.
