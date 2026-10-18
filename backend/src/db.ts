// Tiny D1 helpers. Users are created on first login (password or Google) —
// no email verification loops, no migration emails, no DB bloat.
import { Env } from './env';
import { randomHex } from './auth';

export interface UserRow {
  id: string;
  email: string;
  name: string;
  picture: string;
  provider: string;
  password_hash: string | null;
  consent_at: string | null;
  locale: string;
  created_at: string;
}

export async function getUserById(DB: D1Database, id: string): Promise<UserRow | null> {
  return (await DB.prepare('SELECT * FROM users WHERE id = ?1').bind(id).first()) ?? null;
}

export async function getUserByEmail(DB: D1Database, email: string): Promise<UserRow | null> {
  return (await DB.prepare('SELECT * FROM users WHERE email = ?1').bind(email).first()) ?? null;
}

export async function createUser(
  DB: D1Database,
  data: { email: string; name: string; picture?: string; provider: 'google' | 'email'; password_hash?: string | null; consent_at?: string | null; locale?: string },
): Promise<UserRow> {
  const id = `u_${randomHex(12)}`;
  await DB
    .prepare(
      `INSERT INTO users (id, email, name, picture, provider, password_hash, consent_at, locale)
       VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8)`,
    )
    .bind(
      id,
      data.email.toLowerCase(),
      data.name,
      data.picture ?? '',
      data.provider,
      data.password_hash ?? null,
      data.consent_at ?? null,
      data.locale ?? 'ar',
    )
    .run();
  return (await getUserById(DB, id))!;
}

/** Google users have no password row until they first hit the endpoint. */
export async function upsertGoogleUser(DB: D1Database, info: { email: string; name?: string; picture?: string }): Promise<UserRow> {
  const existing = await getUserByEmail(DB, info.email);
  if (existing) {
    if (existing.provider !== 'google') {
      await DB.prepare('UPDATE users SET provider = ?2, picture = ?3 WHERE id = ?1')
        .bind(existing.id, 'google', info.picture || existing.picture)
        .run();
    }
    return existing;
  }
  return createUser(DB, {
    email: info.email,
    name: info.name ?? info.email.split('@')[0],
    picture: info.picture,
    provider: 'google',
  });
}

export async function setConsent(DB: D1Database, userId: string): Promise<void> {
  await DB.prepare('UPDATE users SET consent_at = ?2 WHERE id = ?1').bind(userId, new Date().toISOString()).run();
}

// ---------------- daily usage caps (KV, not DB) ----------------

export async function dailyUsage(env: Env, userId: string, bucket: string): Promise<number> {
  const used = await env.CACHE.get(`usage:${bucket}:${userId}:${new Date().toISOString().slice(0, 10)}`);
  return used ? parseInt(used, 10) : 0;
}

export async function incrUsage(env: Env, userId: string, bucket: string): Promise<number> {
  const key = `usage:${bucket}:${userId}:${new Date().toISOString().slice(0, 10)}`;
  const used = await dailyUsage(env, userId, bucket);
  await env.CACHE.put(key, String(used + 1), { expirationTtl: 90000 });
  return used + 1;
}
