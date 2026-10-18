// AdSpyer app icons — single stroke style (24px grid, 1.8px stroke), no emoji.
// All icons inherit `currentColor` so they theme automatically.
import React from 'react';

type P = { size?: number; className?: string; style?: React.CSSProperties };

function S({ size = 18, className, style, children }: P & { children: React.ReactNode }): React.ReactElement {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      style={style}
      aria-hidden="true"
    >
      {children}
    </svg>
  );
}

export const IconSearch = (p: P) => (
  <S {...p}><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></S>
);
export const IconRadar = (p: P) => (
  <S {...p}><circle cx="12" cy="12" r="9" /><circle cx="12" cy="12" r="4.5" /><circle cx="12" cy="12" r="0.6" fill="currentColor" /><path d="M12 3a9 9 0 0 1 9 9" /></S>
);
export const IconMonitorPlay = (p: P) => (
  <S {...p}><rect x="3" y="4" width="18" height="13" rx="2" /><path d="m10 8.5 4.5 2.5-4.5 2.5z" fill="currentColor" stroke="none" /><path d="M9 21h6" /><path d="M12 17v4" /></S>
);
export const IconFlask = (p: P) => (
  <S {...p}><path d="M10 3h4" /><path d="M10 3v6L4.7 18a2 2 0 0 0 1.8 3h11a2 2 0 0 0 1.8-3L14 9V3" /><path d="M7.5 15h9" /></S>
);
export const IconBookmark = (p: P) => (
  <S {...p}><path d="M6 4a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v18l-6-4-6 4z" /></S>
);
export const IconBookmarkFilled = ({ size = 18, className }: P) => (
  <svg width={size} height={size} viewBox="0 0 24 24" className={className} aria-hidden="true">
    <path d="M6 4a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v18l-6-4-6 4z" fill="currentColor" />
  </svg>
);
export const IconTag = (p: P) => (
  <S {...p}><path d="M3 11V5a2 2 0 0 1 2-2h6l10 10-8 8z" /><circle cx="7.5" cy="7.5" r="1.4" /></S>
);
export const IconEye = (p: P) => (
  <S {...p}><path d="M2 12s3.5-6.5 10-6.5S22 12 22 12s-3.5 6.5-10 6.5S2 12 2 12z" /><circle cx="12" cy="12" r="2.8" /></S>
);
export const IconHeart = (p: P) => (
  <S {...p}><path d="M12 20.5s-8-4.9-8-10.2C4 7 6.2 4.9 8.8 4.9c1.7 0 2.9.9 3.2 1.9.3-1 1.5-1.9 3.2-1.9 2.6 0 4.8 2.1 4.8 5.4 0 5.3-8 10.2-8 10.2z" /></S>
);
export const IconComment = (p: P) => (
  <S {...p}><path d="M21 12a8 8 0 0 1-8 8H4l2.2-2.6A8 8 0 1 1 21 12z" /></S>
);
export const IconShare = (p: P) => (
  <S {...p}><path d="M4 12v7a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-7" /><path d="M16 6l-4-4-4 4" /><path d="M12 2v13" /></S>
);
export const IconExternal = (p: P) => (
  <S {...p}><path d="M14 4h6v6" /><path d="M20 4 11 13" /><path d="M18 13v6a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h6" /></S>
);
export const IconWand = (p: P) => (
  <S {...p}><path d="m3 21 12-12" /><path d="m14 4 .9 2.1L17 7l-2.1.9L14 10l-.9-2.1L11 7l2.1-.9z" /><path d="m19.5 11.5.5 1.2 1.2.5-1.2.5-.5 1.2-.5-1.2-1.2-.5 1.2-.5z" /><path d="M7 3l.5 1.2L8.7 4.7l-1.2.5L7 6.4l-.5-1.2L5.3 4.7l1.2-.5z" /></S>
);
export const IconSun = (p: P) => (
  <S {...p}><circle cx="12" cy="12" r="4" /><path d="M12 2v2" /><path d="M12 20v2" /><path d="m4.9 4.9 1.4 1.4" /><path d="m17.7 17.7 1.4 1.4" /><path d="M2 12h2" /><path d="M20 12h2" /><path d="m4.9 19.1 1.4-1.4" /><path d="m17.7 6.3 1.4-1.4" /></S>
);
export const IconMoon = (p: P) => (
  <S {...p}><path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z" /></S>
);
export const IconGlobe = (p: P) => (
  <S {...p}><circle cx="12" cy="12" r="9" /><path d="M3 12h18" /><path d="M12 3a13.5 13.5 0 0 1 0 18 13.5 13.5 0 0 1 0-18z" /></S>
);
export const IconLogout = (p: P) => (
  <S {...p}><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" /><path d="m16 17 5-5-5-5" /><path d="M21 12H9" /></S>
);
export const IconChevronDown = (p: P) => (
  <S {...p}><path d="m6 9 6 6 6-6" /></S>
);
export const IconMenu = (p: P) => (
  <S {...p}><path d="M4 6h16" /><path d="M4 12h16" /><path d="M4 18h16" /></S>
);
export const IconClose = (p: P) => (
  <S {...p}><path d="M18 6 6 18" /><path d="m6 6 12 12" /></S>
);
export const IconTrash = (p: P) => (
  <S {...p}><path d="M3 6h18" /><path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" /><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6" /><path d="M10 11v6" /><path d="M14 11v6" /></S>
);
export const IconZap = (p: P) => (
  <S {...p}><path d="M13 2 3 14h9l-1 8 10-12h-9z" /></S>
);
export const IconAlert = (p: P) => (
  <S {...p}><path d="M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z" /><path d="M12 9v4" /><path d="M12 17h.01" /></S>
);
export const IconInbox = (p: P) => (
  <S {...p}><path d="M22 12h-6l-2 3h-4l-2-3H2" /><path d="M5.5 5.1 2 12v6a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-6l-3.5-6.9A2 2 0 0 0 16.7 4H7.3a2 2 0 0 0-1.8 1.1z" /></S>
);
export const IconClock = (p: P) => (
  <S {...p}><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></S>
);
export const IconArrowUpRight = (p: P) => (
  <S {...p}><path d="M7 17 17 7" /><path d="M8.5 7H17v8.5" /></S>
);

export const IconPlus = (p: P) => (
  <S {...p}><path d="M12 5v14" /><path d="M5 12h14" /></S>
);
export const IconArrowUp = (p: P) => (
  <S {...p}><path d="M12 19V5" /><path d="m5 12 7-7 7 7" /></S>
);
export const IconMic = (p: P) => (
  <S {...p}><rect x="9" y="3" width="6" height="11" rx="3" /><path d="M5 11a7 7 0 0 0 14 0" /><path d="M12 18v3" /></S>
);
export const IconPaperclip = (p: P) => (
  <S {...p}><path d="m21 11.5-8.5 8.5a5.5 5.5 0 0 1-7.8-7.8L13.2 3.7a3.7 3.7 0 0 1 5.2 5.2L10 17.3a1.8 1.8 0 0 1-2.6-2.5l7.7-7.7" /></S>
);
export const IconDownload = (p: P) => (
  <S {...p}><path d="M12 3v12" /><path d="m7 10 5 5 5-5" /><path d="M5 21h14" /></S>
);
export const IconCopy = (p: P) => (
  <S {...p}><rect x="9" y="9" width="12" height="12" rx="2" /><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" /></S>
);
export const IconFile = (p: P) => (
  <S {...p}><path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z" /><path d="M14 3v5h5" /></S>
);
export const IconPrint = (p: P) => (
  <S {...p}><path d="M6 9V3h12v6" /><rect x="3" y="9" width="18" height="8" rx="2" /><path d="M7 14h10v7H7z" /></S>
);
export const IconSend = (p: P) => (
  <S {...p}><path d="m22 2-7 20-4-9-9-4z" /><path d="M22 2 11 13" /></S>
);
export const IconSpark = (p: P) => (
  <S {...p}><path d="M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9z" /><path d="M18.5 15.5l.8 2.2 2.2.8-2.2.8-.8 2.2-.8-2.2-2.2-.8 2.2-.8z" /></S>
);
export const IconUser = (p: P) => (
  <S {...p}><circle cx="12" cy="8" r="4" /><path d="M4 21c1.5-4 4.5-6 8-6s6.5 2 8 6" /></S>
);

export const IconHistory = (p: P) => (
  <S {...p}><path d="M3 12a9 9 0 1 0 3-6.7L3 8" /><path d="M3 3v5h5" /><path d="M12 7v5l3 2" /></S>
);
export const IconPlay = (p: P) => (
  <S {...p}><path d="M7 4.5v15l13-7.5z" /></S>
);
export const IconBrain = (p: P) => (
  <S {...p}><path d="M9 3a3 3 0 0 0-3 3 3 3 0 0 0-2 5 3 3 0 0 0 2 5 3 3 0 0 0 6 1V4a2 2 0 0 0-3-1z" /><path d="M15 3a3 3 0 0 1 3 3 3 3 0 0 1 2 5 3 3 0 0 1-2 5 3 3 0 0 1-6 1" /></S>
);
export const IconExpand = (p: P) => (
  <S {...p}><path d="M15 3h6v6" /><path d="M9 21H3v-6" /><path d="m21 3-7 7" /><path d="m3 21 7-7" /></S>
);
