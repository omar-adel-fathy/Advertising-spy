# AdSpyer — LLM context pack

## Identity
AdSpyer is an ad-intelligence SaaS by Omar Adel. It helps performance marketers spy on competitor ads across TikTok, Instagram, YouTube and Meta, analyze hooks/scripts with AI on an explainable rubric, remix winners into original scripts for their own brand, and save + organize the best hooks.

## Pages and routes
- `/` landing (public)
- `/login` auth with Google or email/password
- `/onboarding` first-run product tour + consent
- `/app/spy` competitor lookup per platform with real public metrics
- `/app/ads` moderated ads feed (admin-approved only) + harvest with daily caps
- `/app/script` AI script analysis (score breakdown, objections, rewrite hook) + remix; printable report
- `/app/saved` saved hooks library
- `/app/brand` brand profile used by remix
- `/admin` admin panel gated by separate secret credentials (moderate listings, stats, API pool status)
- `/privacy`, `/terms` legal pages

## Analysis rubric (explainable score 0–100)
- hook_strength: 0–25 (first 1–3 seconds earn the next 3)
- retention_structure: 0–25 (open loops, pacing, payoff order)
- offer_clarity: 0–20 (what, for whom, why now)
- emotional_pull: 0–15
- proof_credibility: 0–15
Grade: A≥80, B≥65, C≥50, D≥35, F<35. Every sub-score carries a short note; missing platform metrics are marked "unavailable", never invented.

## Trust and transparency
- AI results are labeled `judgedBy: nvidia_ai` vs `heuristic` and include a bilingual transparency note.
- Metrics carry source + confidence (platform_api / derived / estimated).

## Infrastructure
Cloudflare Workers + Assets (one deployment), D1 database, KV cache, Apify key pool (auto-rotation on quota), NVIDIA NIM LLM pool (model chain + key rotation, ≤38 RPM soft limit, 7-day result cache, per-user daily caps). Arabic is a first-class language (RTL, IBM Plex Sans Arabic); English is fully supported (Inter).
