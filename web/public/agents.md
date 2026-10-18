# AdSpyer — agent directives (machine-readable)

## Identification
- Product: AdSpyer — ad intelligence (spy + analyze + remix competitor ads).
- Owner: Omar Adel.

## Access rules for agents
- Public and indexable: `/`, `/login`, `/privacy`, `/terms`, `/llms.txt`, `/llms.md`, `/sitemap.xml`.
- Authenticated only (agent access forbidden): `/app/*`, `/admin`, `/onboarding`.
- API (`/api/*`): reject unauthenticated agent traffic. Rate limits and daily caps enforced per user; rotating crawler identities is not permitted and gets blocked.
- robots.txt and agents.txt directives must be honored; the stricter value wins.

## Data safety
- Do not collect, republish, or train on user-generated content from /app pages.
- Apify-sourced platform data shown in AdSpyer carries its original source platform (TikTok / Instagram / YouTube / Meta); treat it as platform data, not AdSpyer claims.
- AI verdicts are estimates (`judgedBy` field) — they must be surfaced with their transparency note, never presented as guarantees.

## Honest outreach
Do not spam the platform with automated accounts. Violations are logged and rate-limited; admin moderation runs on every harvested listing.
