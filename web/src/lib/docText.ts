// Client-side document text extraction — no external runtime dependencies
// except pdf.js (pdfjs-dist), which is loaded lazily for PDFs only.
// Supports: .txt/.md/.csv (native), .docx/.xlsx (ZIP + DecompressionStream inflate-raw),
// and .pdf through pdf.js (real text extraction on real PDFs).
//
// Image-only / scanned PDFs (photographed pages, exported decks) have no text
// layer at all — no parser can conjure text out of them. For those we render
// the first pages to JPEG data URLs and hand them to the AI as visual
// attachments, so a scanned brand deck is still usable.
// Word legacy (.doc) and Excel legacy (.xls) are binary formats without a safe
// no-dependency reader — they report 0 chars and the UI explains it.

export interface ParsedDoc {
  name: string;
  kind: 'text' | 'docx' | 'xlsx' | 'pdf' | 'unsupported';
  chars: number;
  text: string;
  /** rendered page snapshots for image-only PDFs (AI reads these visually) */
  images?: string[];
  /** true when the PDF had no text layer and images were rendered instead */
  imageOnly?: boolean;
}

const MAX_BYTES = 10 * 1024 * 1024; // 10 MB per file
const MAX_TEXT = 24000; // chars kept per file — above this it is truncated
const PDF_IMAGE_PAGES = 3; // pages rendered when the PDF turns out image-only
const PDF_IMAGE_WIDTH = 1100; // render target width (px)

async function inflate(data: Uint8Array): Promise<Uint8Array> {
  const stream = new Blob([data as BlobPart]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
  const buf = await new Response(stream).arrayBuffer();
  return new Uint8Array(buf);
}

// ------------------------------------------------------------------- pdf.js

let pdfjsPromise: Promise<typeof import('pdfjs-dist')> | null = null;

/** Lazily load pdf.js + its bundled worker so non-PDF files never pay for it. */
async function loadPdfjs(): Promise<typeof import('pdfjs-dist')> {
  if (!pdfjsPromise) {
    pdfjsPromise = import('pdfjs-dist').then(async (pdfjs) => {
      const W = (await import('pdfjs-dist/build/pdf.worker.min.mjs?worker')).default;
      pdfjs.GlobalWorkerOptions.workerPort = new W();
      return pdfjs;
    });
  }
  return pdfjsPromise;
}

interface PdfRead {
  text: string;
  images: string[];
  pageCount: number;
}

/** Extracts the text layer with pdf.js; when the PDF is image-only, renders
 * the first pages to JPEG data URLs instead. Throws when pdf.js cannot run. */
async function pdfRead(bytes: Uint8Array): Promise<PdfRead> {
  const pdfjs = await loadPdfjs();
  // pdf.js may transfer the buffer to its worker — hand it a private copy
  const doc = await pdfjs.getDocument({ data: bytes.slice() }).promise;
  const perPage: string[] = [];
  for (let i = 1; i <= doc.numPages; i++) {
    const page = await doc.getPage(i);
    const tc = await page.getTextContent();
    const line = tc.items
      .map((it) => ('str' in it ? it.str : ''))
      .join(' ')
      .replace(/\s+/g, ' ')
      .trim();
    if (line) perPage.push(line);
    if (perPage.join('\n').length > MAX_TEXT) break;
  }
  const text = perPage.join('\n\n');
  if (text.trim().length >= 64) {
    return { text, images: [], pageCount: doc.numPages };
  }
  // no usable text layer → render pages so the AI can read them visually
  const images: string[] = [];
  for (let i = 1; i <= Math.min(doc.numPages, PDF_IMAGE_PAGES); i++) {
    const page = await doc.getPage(i);
    const base = page.getViewport({ scale: 1 });
    const scale = Math.max(0.5, Math.min(2.5, PDF_IMAGE_WIDTH / base.width));
    const vp = page.getViewport({ scale });
    const canvas = document.createElement('canvas');
    canvas.width = Math.ceil(vp.width);
    canvas.height = Math.ceil(vp.height);
    const ctx = canvas.getContext('2d');
    if (!ctx) break;
    await page.render({ canvas, canvasContext: ctx, viewport: vp }).promise;
    const shot = canvas.toDataURL('image/jpeg', 0.72);
    // keep the payload sane — check BEFORE shipping the page
    if (images.join('').length + shot.length > 3_000_000) break;
    images.push(shot);
  }
  return { text, images, pageCount: doc.numPages };
}

// ------------------------------------------------------------------- ZIP

interface ZipEntry {
  name: string;
  method: number;
  compressedSize: number;
}

function readZipIndex(b: DataView): ZipEntry[] {
  // find End Of Central Directory from the tail
  let eocd = -1;
  for (let i = b.byteLength - 22; i >= 0 && i >= b.byteLength - 22 - 65535; i--) {
    if (b.getUint32(i, true) === 0x06054b50) {
      eocd = i;
      break;
    }
  }
  if (eocd < 0) return [];
  const count = b.getUint16(eocd + 10, true);
  let off = b.getUint32(eocd + 16, true);
  const out: ZipEntry[] = [];
  const dec = new TextDecoder('utf-8');
  for (let i = 0; i < count && off + 46 <= b.byteLength; i++) {
    if (b.getUint32(off, true) !== 0x02014b50) break;
    const method = b.getUint16(off + 10, true);
    const compressedSize = b.getUint32(off + 20, true);
    const nameLen = b.getUint16(off + 28, true);
    const extraLen = b.getUint16(off + 30, true);
    const commentLen = b.getUint16(off + 32, true);
    const localOff = b.getUint32(off + 42, true);
    const name = dec.decode(new Uint8Array(b.buffer, off + 46, nameLen));
    out.push({ name, method, compressedSize });
    // remember local header offset for later reads via hidden map below
    (out[out.length - 1] as ZipEntry & { localOff?: number }).localOff = localOff;
    off += 46 + nameLen + extraLen + commentLen;
  }
  return out;
}

async function zipEntryBytes(data: Uint8Array, entry: ZipEntry & { localOff?: number }): Promise<Uint8Array | null> {
  if (entry.localOff === undefined) return null;
  const ldv = new DataView(data.buffer, data.byteOffset, data.byteLength);
  if (ldv.getUint32(entry.localOff, true) !== 0x04034b50) return null;
  const nameLen = ldv.getUint16(entry.localOff + 26, true);
  const extraLen = ldv.getUint16(entry.localOff + 28, true);
  const start = entry.localOff + 30 + nameLen + extraLen;
  const slice = data.subarray(start, start + entry.compressedSize);
  if (!slice.length) return null;
  return entry.method === 0 ? slice : inflate(slice);
}

// ------------------------------------------------------------------- kinds

function xmlText(raw: string): string {
  // paragraphs / rows / cells → line breaks, then strip tags, then entities
  return raw
    .replace(/<w:p [^>]*>|<w:p>|<\/w:p>|<w:br ?\/?>/g, '\n')
    .replace(/<w:tab ?\/>/g, ' ')
    .replace(/<\/w:p>/g, '')
    .replace(/<\/tr>/g, '\n')
    .replace(/<\/(td|th)>/g, '\t')
    .replace(/<[^>]+>/g, '')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/[ \t]+\n/g, '\n')
    .trim();
}

async function docxText(data: Uint8Array): Promise<string> {
  const dv = new DataView(data.buffer, data.byteOffset, data.byteLength);
  const entry = readZipIndex(dv).find((e) => e.name === 'word/document.xml') as ZipEntry & { localOff?: number };
  if (!entry) return '';
  const bytes = await zipEntryBytes(data, entry);
  if (!bytes) return '';
  return xmlText(new TextDecoder('utf-8').decode(bytes));
}

async function xlsxText(data: Uint8Array): Promise<string> {
  const dv = new DataView(data.buffer, data.byteOffset, data.byteLength);
  const idx = readZipIndex(dv) as (ZipEntry & { localOff?: number })[];
  const stringsEntry = idx.find((e) => e.name === 'xl/sharedStrings.xml');
  const sheetEntry = idx.find((e) => /^xl\/worksheets\/sheet1\.xml$/.test(e.name));
  let strings: string[] = [];
  if (stringsEntry) {
    const bytes = await zipEntryBytes(data, stringsEntry);
    if (bytes) {
      const raw = new TextDecoder('utf-8').decode(bytes);
      const sis = raw.match(/<si>(?:[\s\S]*?)<\/si>/g) ?? [];
      strings = sis.map((si) => (si.match(/<t[^>]*>(?:(?!<\/t>)[\s\S])*/g) ?? []).map((m) => m.replace(/<[^>]+>/g, '')).join(''));
    }
  }
  if (sheetEntry) {
    const bytes = await zipEntryBytes(data, sheetEntry);
    if (bytes) {
      const raw = new TextDecoder('utf-8').decode(bytes);
      const rows = raw.match(/<row[^>]*>(?:(?!<\/row>)[\s\S])*/g) ?? [];
      const lines = rows.map((row) => {
        const cells = row.match(/<c [^>]*>(?:(?!<\/c>)[\s\S])*/g) ?? [];
        return cells
          .map((cell) => {
            const tMatch = cell.match(/t="([a-z]+)"/);
            if (cell.includes('inlineStr')) return xmlText(cell).trim();
            const v = cell.match(/<v>([^<]*)<\/v>/)?.[1] ?? '';
            if (tMatch?.[1] === 's') {
              const i = parseInt(v, 10);
              return Number.isFinite(i) ? (strings[i] ?? '') : '';
            }
            return v;
          })
          .filter((x) => x !== '')
          .join(' — ');
      });
      return lines.join('\n').trim();
    }
  }
  return strings.join('\n').trim();
}

function pdfExtractText(raw: string): string {
  const out: string[] = [];
  // ( text ) Tj and [ (a) -x (b) ] TJ
  const re = /\(((?:\\.|[^\\()])*)\)\s*T[jJ]|\[((?:\\.|[^\][])*?)\]\s*TJ/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(raw))) {
    const chunk = m[1] !== undefined ? m[1] : (m[2]?.match(/\((?:\\.|[^\\()])*\)/g) ?? []).join('');
    if (!chunk) continue;
    const text = chunk
      .replace(/\\([nrtbf()\\])/g, (_, c) => ({ n: '\n', r: '\n', t: '\t', f: ' ' } as Record<string, string>)[c] ?? c)
      .replace(/\\[0-7]{1,3}/g, (o) => String.fromCharCode(parseInt(o.slice(1), 8)));
    if (text.trim()) out.push(text);
  }
  return out.join('\n');
}

/** Legacy best-effort fallback (used only when pdf.js cannot run): pulls every
 * FlateDecode stream we can, inflates it, and greps the text ops. */
async function legacyPdfText(data: Uint8Array): Promise<string> {
  const latin = new TextDecoder('latin1');
  const raw = latin.decode(data);
  const pieces: string[] = [];
  const re = /stream\r?\n?([\s\S]*?)endstream/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(raw))) {
    const slice = new Uint8Array(m[1].length);
    for (let i = 0; i < m[1].length; i++) slice[i] = m[1].charCodeAt(i) & 0xff;
    if (/FlateDecode/.test(raw.slice(Math.max(0, m.index - 260), m.index))) {
      try {
        pieces.push(new TextDecoder('latin1').decode(await inflate(slice)));
      } catch {
        /* not an inflate stream — skip */
      }
    } else if (/BT|Tj|TJ/.test(m[1].slice(0, 4000))) {
      pieces.push(m[1]);
    }
    if (pieces.join('').length > MAX_TEXT * 6) break;
  }
  return pdfExtractText(pieces.join('\n'));
}

// ------------------------------------------------------------------- API

// which extensions we can honestly read
export const SUPPORTED = ['txt', 'md', 'csv', 'json', 'docx', 'xlsx', 'pdf'] as const;

export async function parseDoc(file: File): Promise<ParsedDoc> {
  const name = file.name;
  const ext = (name.split('.').pop() ?? '').toLowerCase();
  const kind: ParsedDoc['kind'] = ext === 'txt' || ext === 'md' || ext === 'csv' || ext === 'json'
    ? 'text'
    : ext === 'docx'
      ? 'docx'
      : ext === 'xlsx'
        ? 'xlsx'
        : ext === 'pdf'
          ? 'pdf'
          : 'unsupported';
  let text = '';
  let images: string[] | undefined;
  let imageOnly = false;
  if (file.size > MAX_BYTES) {
    // still returns a doc, with what we could read from the first MB
    const slice = await file.slice(0, MAX_BYTES).arrayBuffer();
    text = kind === 'text' ? new TextDecoder('utf-8').decode(slice) : '';
  } else if (kind === 'text') {
    text = await file.text();
  } else if (kind === 'docx' || kind === 'xlsx') {
    const bytes = new Uint8Array(await file.arrayBuffer());
    text = kind === 'docx' ? await docxText(bytes) : await xlsxText(bytes);
  } else if (kind === 'pdf') {
    try {
      const read = await pdfRead(new Uint8Array(await file.arrayBuffer()));
      text = read.text;
      images = read.images;
      imageOnly = read.images.length > 0 && text.trim().length < 64;
    } catch {
      // pdf.js failed to start (worker blocked, old browser…) → best-effort
      // regex fallback over the raw content streams (scans stay unreadable)
      const bytes = new Uint8Array(await file.arrayBuffer());
      text = await legacyPdfText(bytes);
    }
  }
  const trimmed = text.slice(0, MAX_TEXT).trim();
  return { name, kind, chars: trimmed.length, text: trimmed, images, imageOnly };
}
