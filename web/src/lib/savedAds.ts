// One shared "is this ad saved?" store for Spy, the Ads feed, the Agent and the
// analysis dialog: every surface shows the same bookmark state, a second click
// removes the save instead of piling up duplicates, and every save carries the
// whole creative so Saved can show, play and download it (not just its text).
import { useCallback, useEffect, useState } from 'react';
import { api, FoundAd, MediaItem } from '../api';

let byItem: Map<string, string> | null = null; // creative id → saved row id
let inflight: Promise<void> | null = null;
const subs = new Set<() => void>();
const notify = () => subs.forEach((f) => f());

function load(force = false): Promise<void> {
  if (inflight) return inflight;
  if (byItem && !force) return Promise.resolve();
  inflight = api
    .savedList()
    .then((r) => {
      byItem = new Map(r.items.filter((s) => s.item?.id).map((s) => [(s.item as MediaItem).id, s.id]));
    })
    .catch(() => {
      byItem = byItem ?? new Map();
    })
    .finally(() => {
      inflight = null;
      notify();
    });
  return inflight;
}

/** Saved page removed a row — drop it from the shared state. */
export function forgetSaved(savedRowId: string): void {
  if (!byItem) return;
  for (const [k, v] of byItem) if (v === savedRowId) byItem.delete(k);
  notify();
}

/** The agent's inline creative as a regular feed item (so it saves + opens like any other). */
export function foundToItem(a: FoundAd): MediaItem {
  return {
    id: a.id,
    source: a.platform,
    type: a.type,
    contentType: 'sales',
    thumbnail: a.thumbnail,
    videoUrl: a.videoUrl,
    title: (a.hook || a.caption || '').slice(0, 80),
    author: a.author,
    caption: a.caption,
    hook: a.hook,
    niche: '',
    url: a.url,
    metrics: { views: a.views, likes: a.likes, comments: a.comments, shares: 0, saves: 0 },
    publishedAt: a.publishedAt,
    media: a.media,
    avatar: a.avatar,
    link: a.link,
    cta: a.cta,
    runningDays: a.runningDays,
    organic: a.organic,
  };
}

export function useSavedAds() {
  const [, bump] = useState(0);
  useEffect(() => {
    const f = () => bump((n) => n + 1);
    subs.add(f);
    void load();
    return () => {
      subs.delete(f);
    };
  }, []);

  const isSaved = useCallback((id: string) => Boolean(byItem?.has(id)), []);

  /** Saves the creative (or removes it when already saved). Resolves to the new state. */
  const toggle = useCallback(async (item: MediaItem, hook?: { text?: string; hookType?: string }): Promise<boolean> => {
    await load();
    const row = byItem?.get(item.id);
    if (row) {
      await api.savedDelete(row);
      byItem?.delete(item.id);
      notify();
      return false;
    }
    const r = await api.savedAdd({
      text: (hook?.text || item.caption || item.title || '').slice(0, 300),
      hookType: hook?.hookType,
      source: item.source,
      author: item.author,
      item: { ...item, caption: (item.caption || '').slice(0, 2000), media: item.media?.slice(0, 12) },
    });
    if (r.id) {
      (byItem ??= new Map()).set(item.id, r.id);
      notify();
    } else {
      await load(true);
    }
    return true;
  }, []);

  return { isSaved, toggle };
}
