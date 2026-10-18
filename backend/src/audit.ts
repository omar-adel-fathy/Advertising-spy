// KV-backed audit trail for admin visibility (minimal database usage).
import { Env } from './env';

export interface AuditEvent {
  at: string;
  who: string;
  action: string;
  detail?: string;
}

const AUDIT_KEY = 'audit:events';
const AUDIT_CAP = 300;

export async function logEvent(env: Env, who: string, action: string, detail?: string): Promise<void> {
  try {
    const raw = (await env.CACHE.get(AUDIT_KEY)) as string | null;
    const events: AuditEvent[] = raw ? (JSON.parse(raw) as AuditEvent[]) : [];
    events.push({ at: new Date().toISOString(), who, action, detail });
    await env.CACHE.put(AUDIT_KEY, JSON.stringify(events.slice(-AUDIT_CAP)), { expirationTtl: 30 * 86400 });
  } catch {
    /* audit must never break the request path */
  }
}

export async function recentAudit(env: Env, limit = 100): Promise<AuditEvent[]> {
  const raw = (await env.CACHE.get(AUDIT_KEY)) as string | null;
  if (!raw) return [];
  const events = JSON.parse(raw) as AuditEvent[];
  return events.slice(-limit).reverse();
}
