// RichText — renders the Agent's plain-text answers as readable blocks:
// paragraphs, "-"/"•" bullets, "1." numbered lists, short "Title:" lines as
// headings, **bold**, and bare URLs as links. No HTML injection: React nodes only.
import React from 'react';

type Block =
  | { kind: 'p'; lines: string[] }
  | { kind: 'ul'; items: string[] }
  | { kind: 'ol'; items: string[] }
  | { kind: 'h'; text: string };

const BULLET = /^\s*(?:[-*•–]|•)\s+(.*)$/;
const NUMBERED = /^\s*(\d{1,2})[.)\-]\s+(.*)$/;
const HEADING = /^\s*#{1,4}\s+(.*)$/;

function toBlocks(text: string): Block[] {
  const out: Block[] = [];
  const push = (b: Block) => out.push(b);
  for (const raw of text.replace(/\r\n/g, '\n').split('\n')) {
    const line = raw.trimEnd();
    const last = out[out.length - 1];
    if (!line.trim()) {
      if (last && last.kind === 'p') push({ kind: 'p', lines: [] });
      continue;
    }
    let m: RegExpExecArray | null;
    if ((m = HEADING.exec(line))) {
      push({ kind: 'h', text: m[1] });
    } else if ((m = BULLET.exec(line))) {
      if (last?.kind === 'ul') last.items.push(m[1]);
      else push({ kind: 'ul', items: [m[1]] });
    } else if ((m = NUMBERED.exec(line))) {
      if (last?.kind === 'ol') last.items.push(m[2]);
      else push({ kind: 'ol', items: [m[2]] });
    } else if (line.length <= 70 && /[:：]$/.test(line.trim())) {
      // "What their ads show:" → a small heading for the list under it
      push({ kind: 'h', text: line.trim().replace(/[:：]$/, '') });
    } else if (last?.kind === 'p') {
      last.lines.push(line);
    } else {
      push({ kind: 'p', lines: [line] });
    }
  }
  return out.filter((b) => (b.kind === 'p' ? b.lines.length > 0 : true));
}

const INLINE = /(\*\*[^*]+\*\*|https?:\/\/[^\s)»"]+)/g;

function inline(text: string, keyBase: string): React.ReactNode[] {
  const parts = text.split(INLINE);
  return parts.map((part, i) => {
    if (!part) return null;
    if (part.startsWith('**') && part.endsWith('**')) return <b key={`${keyBase}-${i}`}>{part.slice(2, -2)}</b>;
    if (/^https?:\/\//.test(part)) {
      const clean = part.replace(/[.,;:!?]+$/, '');
      return (
        <React.Fragment key={`${keyBase}-${i}`}>
          <a href={clean} target="_blank" rel="noreferrer noopener" dir="ltr">
            {clean.replace(/^https?:\/\/(www\.)?/, '').slice(0, 60)}
          </a>
          {part.slice(clean.length)}
        </React.Fragment>
      );
    }
    return <React.Fragment key={`${keyBase}-${i}`}>{part}</React.Fragment>;
  });
}

/** Older saved chats may hold a raw protocol object ({"thought":…,"answer":…}) — show only the answer. */
function unwrapProtocol(text: string): string {
  const t = text.trim();
  if (!t.startsWith('{') || !/"answer"\s*:/.test(t)) return text;
  const m = /"answer"\s*:\s*"((?:[^"\\]|\\.)*)"/s.exec(t);
  if (!m) return text;
  try {
    return JSON.parse(`"${m[1]}"`) as string;
  } catch {
    return m[1].replace(/\\n/g, '\n').replace(/\\"/g, '"');
  }
}

export default function RichText({ text }: { text: string }) {
  const blocks = toBlocks(unwrapProtocol(text));
  return (
    <div className="rich-text" dir="auto">
      {blocks.map((b, i) =>
        b.kind === 'h' ? (
          <h4 key={i}>{inline(b.text, `h${i}`)}</h4>
        ) : b.kind === 'ul' ? (
          <ul key={i}>{b.items.map((it, k) => <li key={k}>{inline(it, `u${i}-${k}`)}</li>)}</ul>
        ) : b.kind === 'ol' ? (
          <ol key={i}>{b.items.map((it, k) => <li key={k}>{inline(it, `o${i}-${k}`)}</li>)}</ol>
        ) : (
          <p key={i}>
            {b.lines.map((l, k) => (
              <React.Fragment key={k}>
                {k ? <br /> : null}
                {inline(l, `p${i}-${k}`)}
              </React.Fragment>
            ))}
          </p>
        ),
      )}
    </div>
  );
}
