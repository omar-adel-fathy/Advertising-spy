// Auth primitives: PBKDF2 password hashing + HMAC JWT + cookie helpers.
// No session table: the signed cookie IS the session (minimal DB usage).
import { Env } from './env';

const enc = new TextEncoder();

function b64url(buf: ArrayBuffer | Uint8Array): string {
  const bytes = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
  let s = '';
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function b64urlDecode(str: string): Uint8Array {
  const b64 = str.replace(/-/g, '+').replace(/_/g, '/');
  const pad = b64.length % 4 ? '='.repeat(4 - (b64.length % 4)) : '';
  const bin = atob(b64 + pad);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

function hex(buf: ArrayBuffer): string {
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

export async function hashPassword(password: string, saltHex?: string): Promise<string> {
  const salt = saltHex
    ? new Uint8Array(saltHex.match(/.{2}/g)!.map((h) => parseInt(h, 16)))
    : crypto.getRandomValues(new Uint8Array(16));
  const key = await crypto.subtle.importKey('raw', enc.encode(password), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', hash: 'SHA-256', salt: salt as BufferSource, iterations: 100_000 },
    key,
    256,
  );
  return `${hex(salt.buffer as ArrayBuffer)}:${hex(bits)}`;
}

export async function verifyPassword(password: string, stored: string): Promise<boolean> {
  const [salt, ...rest] = stored.split(':');
  if (!salt || !rest.length) return false;
  return (await hashPassword(password, salt)) === stored;
}

// ---------------- JWT ----------------

export interface SessionClaims {
  sub: string; // user id
  email: string;
  name: string;
  picture?: string;
  method: 'google' | 'email';
  iat: number;
  exp: number;
}

async function hmacKey(secret: string): Promise<CryptoKey> {
  return crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign', 'verify']);
}

export async function signToken(claims: Omit<SessionClaims, 'iat' | 'exp'>, secret: string, ttlSec = 60 * 60 * 24 * 30): Promise<string> {
  const iat = Math.floor(Date.now() / 1000);
  const payload: SessionClaims = { ...claims, iat, exp: iat + ttlSec };
  const head = b64url(enc.encode(JSON.stringify({ alg: 'HS256', typ: 'JWT' })));
  const body = b64url(enc.encode(JSON.stringify(payload)));
  const data = `${head}.${body}`;
  const sig = await crypto.subtle.sign('HMAC', await hmacKey(secret), enc.encode(data));
  return `${data}.${b64url(sig)}`;
}

export async function verifyToken(token: string, secret: string): Promise<SessionClaims | null> {
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  const data = `${parts[0]}.${parts[1]}`;
  const ok = await crypto.subtle.verify(
    'HMAC',
    await hmacKey(secret),
    b64urlDecode(parts[2]) as BufferSource,
    enc.encode(data),
  );
  if (!ok) return null;
  try {
    const claims = JSON.parse(new TextDecoder().decode(b64urlDecode(parts[1]))) as SessionClaims;
    if (claims.exp * 1000 < Date.now()) return null;
    return claims;
  } catch {
    return null;
  }
}

// ---------------- cookies ----------------

export const SESSION_COOKIE = 'adspyer_session';
export const ADMIN_COOKIE = 'adspyer_admin';

export function sessionCookie(name: string, token: string, days = 30): string {
  const p = `${name}=${token}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${days * 86400}`;
  return p;
}

export function clearingCookie(name: string): string {
  return `${name}=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0`;
}

export function getCookie(req: Request, name: string): string | null {
  const raw = req.headers.get('Cookie') ?? '';
  for (const part of raw.split(';')) {
    const [k, ...v] = part.trim().split('=');
    if (k === name) return v.join('=');
  }
  return null;
}

/** Resolve the user session from the request cookie, or null. */
export async function readSession(req: Request, env: Env): Promise<SessionClaims | null> {
  if (!env.JWT_SECRET) return null;
  const token = getCookie(req, SESSION_COOKIE);
  if (!token) return null;
  return verifyToken(token, env.JWT_SECRET);
}

export interface AdminClaims {
  admin: true;
  exp: number;
}

export async function signAdminToken(env: Env): Promise<string> {
  const iat = Math.floor(Date.now() / 1000);
  const exp = iat + 60 * 60 * 12;
  const head = b64url(enc.encode(JSON.stringify({ alg: 'HS256', typ: 'JWT' })));
  const body = b64url(enc.encode(JSON.stringify({ admin: true, iat, exp })));
  const data = `${head}.${body}`;
  const sig = await crypto.subtle.sign('HMAC', await hmacKey(env.JWT_SECRET ?? ''), enc.encode(data));
  return `${data}.${b64url(sig)}`;
}

export async function verifyAdminToken(token: string, env: Env): Promise<boolean> {
  const parts = token.split('.');
  if (parts.length !== 3) return false;
  const data = `${parts[0]}.${parts[1]}`;
  const ok = await crypto.subtle.verify(
    'HMAC',
    await hmacKey(env.JWT_SECRET ?? ''),
    b64urlDecode(parts[2]) as BufferSource,
    enc.encode(data),
  );
  if (!ok) return false;
  try {
    const claims = JSON.parse(new TextDecoder().decode(b64urlDecode(parts[1]))) as AdminClaims;
    return claims.admin === true && claims.exp * 1000 > Date.now();
  } catch {
    return false;
  }
}

export function jsonError(message: string, status = 400): Response {
  return Response.json({ error: message }, { status });
}

export function randomHex(len = 16): string {
  return hex(crypto.getRandomValues(new Uint8Array(len)).buffer as ArrayBuffer);
}
