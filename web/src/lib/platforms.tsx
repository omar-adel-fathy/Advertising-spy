// Platform display names + real brand marks for the app UI.
// The marks live in pages/landing/platformMarks.tsx (read-only import — the
// landing page owns that file; we only reuse the SVG components).
import React from 'react';
import { MetaMark, InstagramMark, TikTokMark, YouTubeMark } from '../pages/landing/platformMarks';

export interface PlatformDef {
  key: string;
  /** Label shown in the app UI ("meta" sources display as Facebook). */
  label: string;
  Mark: React.FC<{ size?: number }> | null;
}

// Order = the order platform chips render in.
export const APP_PLATFORMS: PlatformDef[] = [
  { key: 'tiktok', label: 'TikTok', Mark: TikTokMark },
  { key: 'instagram', label: 'Instagram', Mark: InstagramMark },
  { key: 'youtube', label: 'YouTube', Mark: YouTubeMark },
  { key: 'meta', label: 'Facebook', Mark: MetaMark },
];

export function platformLabel(key: string): string {
  return APP_PLATFORMS.find((p) => p.key === key)?.label ?? key;
}

export function platformMark(key: string): React.FC<{ size?: number }> | null {
  return APP_PLATFORMS.find((p) => p.key === key)?.Mark ?? null;
}

/** Small inline brand mark + label — used by chips, panels and result headers. */
export function PlatformTag({ source, size = 13 }: { source: string; size?: number }) {
  const Mark = platformMark(source);
  return (
    <span className="ptag">
      {Mark ? <Mark size={size} /> : null}
      <span>{platformLabel(source)}</span>
    </span>
  );
}
