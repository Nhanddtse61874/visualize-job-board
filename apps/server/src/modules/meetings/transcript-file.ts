import { inflateRawSync } from 'node:zlib';

/** File types the upload accepts, as listed by the design's file input. */
export const TRANSCRIPT_EXTENSIONS = ['.vtt', '.docx', '.txt', '.md'] as const;

/** Largest transcript file accepted. A two-hour Teams transcript is well under 1 MB. */
export const MAX_TRANSCRIPT_BYTES = 5 * 1024 * 1024;
/** Longest transcript text sent to Scribe. */
export const MAX_TRANSCRIPT_CHARS = 600_000;
const MAX_DOCUMENT_XML_BYTES = 20 * 1024 * 1024;

export class TranscriptFileError extends Error {
  readonly statusCode = 400;
}

/**
 * The name shown for an uploaded file. It is display text only and never becomes a path:
 * folders, control characters and overlong names are cut away.
 */
export function displayFileName(name: string): string {
  const base = name.split(/[\\/]/).pop() ?? '';
  // eslint-disable-next-line no-control-regex
  const clean = base.replace(/[\u0000-\u001f\u007f]/g, '').trim();
  return clean.slice(-120) || 'transcript';
}

function extensionOf(name: string): string {
  const dot = name.lastIndexOf('.');
  return dot < 0 ? '' : name.slice(dot).toLowerCase();
}

/** Text of an uploaded transcript file. Throws a 400 error for anything it cannot read. */
export function readTranscriptFile(name: string, bytes: Buffer): string {
  const extension = extensionOf(displayFileName(name));
  if (!(TRANSCRIPT_EXTENSIONS as readonly string[]).includes(extension)) {
    throw new TranscriptFileError('Chỉ nhận file transcript .vtt, .docx, .txt hoặc .md');
  }
  if (bytes.length > MAX_TRANSCRIPT_BYTES) throw new TranscriptFileError('File transcript lớn hơn 5 MB');

  let text = extension === '.docx' ? extractDocxText(bytes) : decodeText(bytes);
  if (extension === '.vtt') text = vttToTranscript(text);
  text = text.replace(/\r\n?/g, '\n').trim();
  if (!text) throw new TranscriptFileError('File transcript không có nội dung');
  if (text.length > MAX_TRANSCRIPT_CHARS) throw new TranscriptFileError('Transcript quá dài để xử lý');
  return text;
}

/** UTF-8 unless a byte-order mark says UTF-16. */
export function decodeText(bytes: Buffer): string {
  if (bytes[0] === 0xff && bytes[1] === 0xfe) return bytes.subarray(2).toString('utf16le');
  if (bytes[0] === 0xfe && bytes[1] === 0xff) {
    const swapped = Buffer.from(bytes.subarray(2, 2 + ((bytes.length - 2) & ~1)));
    swapped.swap16();
    return swapped.toString('utf16le');
  }
  const text = bytes.toString('utf8');
  return text.charCodeAt(0) === 0xfeff ? text.slice(1) : text;
}

// ---- WebVTT -----------------------------------------------------------------------------------

const VTT_TIMING = /^\s*(?:(\d+):)?(\d{2}):(\d{2})[.,]\d{3}\s+-->/;

/** Turns WebVTT cues into `[hh:mm:ss] Speaker: text` lines; other text is returned unchanged. */
export function vttToTranscript(text: string): string {
  if (!text.trimStart().startsWith('WEBVTT')) return text;
  const out: string[] = [];
  let time = '';
  let cueLine = -1;
  for (const line of text.split(/\r?\n/)) {
    const timing = line.match(VTT_TIMING);
    if (timing) {
      time = `${(timing[1] ?? '0').padStart(2, '0')}:${timing[2]}:${timing[3]}`;
      cueLine = -1;
      continue;
    }
    if (!line.trim()) {
      time = '';
      continue;
    }
    // Before the first timing line of a cue there is only the header, notes and cue identifiers.
    if (!time) continue;
    const voice = line.match(/^\s*<v(?:\.[^\s>]*)?\s+([^>]*)>(.*)$/);
    const speaker = voice?.[1]?.trim() ?? '';
    const content = (voice ? (voice[2] ?? '') : line).replace(/<[^>]*>/g, '').trim();
    if (!content) continue;
    if (cueLine >= 0 && !speaker) out[cueLine] += ` ${content}`;
    else cueLine = out.push(`[${time}] ${speaker ? `${speaker}: ` : ''}${content}`) - 1;
  }
  return out.length ? out.join('\n') : text;
}

// ---- .docx ------------------------------------------------------------------------------------

const EOCD_SIGNATURE = 0x06054b50;
const CENTRAL_SIGNATURE = 0x02014b50;
const LOCAL_SIGNATURE = 0x04034b50;
const DOCUMENT_XML = 'word/document.xml';
const NOT_A_DOCX = 'File .docx không đọc được';

interface ZipEntry {
  method: number;
  compressedSize: number;
  localOffset: number;
}

/** Looks a file up in the zip central directory (the only place where sizes are always filled in). */
function findZipEntry(zip: Buffer, wanted: string): ZipEntry | null {
  let eocd = -1;
  const lowest = Math.max(0, zip.length - 22 - 0xffff);
  for (let at = zip.length - 22; at >= lowest; at--) {
    if (zip.readUInt32LE(at) === EOCD_SIGNATURE) {
      eocd = at;
      break;
    }
  }
  if (eocd < 0) throw new TranscriptFileError(NOT_A_DOCX);
  const count = zip.readUInt16LE(eocd + 10);
  let at = zip.readUInt32LE(eocd + 16);
  for (let index = 0; index < count; index++) {
    if (at + 46 > zip.length || zip.readUInt32LE(at) !== CENTRAL_SIGNATURE) {
      throw new TranscriptFileError(NOT_A_DOCX);
    }
    const nameLength = zip.readUInt16LE(at + 28);
    // Some zip writers on Windows separate folders with a backslash.
    const name = zip.toString('utf8', at + 46, at + 46 + nameLength).replaceAll('\\', '/');
    if (name === wanted) {
      return {
        method: zip.readUInt16LE(at + 10),
        compressedSize: zip.readUInt32LE(at + 20),
        localOffset: zip.readUInt32LE(at + 42),
      };
    }
    at += 46 + nameLength + zip.readUInt16LE(at + 30) + zip.readUInt16LE(at + 32);
  }
  return null;
}

/**
 * Text of a Word document. A .docx is a zip: `word/document.xml` is located through the central
 * directory and inflated with node:zlib, so no extra dependency is needed.
 */
export function extractDocxText(bytes: Buffer): string {
  const entry = findZipEntry(bytes, DOCUMENT_XML);
  if (!entry) throw new TranscriptFileError(NOT_A_DOCX);
  const header = entry.localOffset;
  if (
    entry.compressedSize === 0xffffffff ||
    header + 30 > bytes.length ||
    bytes.readUInt32LE(header) !== LOCAL_SIGNATURE
  ) {
    throw new TranscriptFileError(NOT_A_DOCX);
  }
  const start = header + 30 + bytes.readUInt16LE(header + 26) + bytes.readUInt16LE(header + 28);
  const data = bytes.subarray(start, start + entry.compressedSize);
  if (data.length !== entry.compressedSize) throw new TranscriptFileError(NOT_A_DOCX);

  let xml: Buffer;
  if (entry.method === 0) xml = data;
  else if (entry.method === 8) {
    try {
      xml = inflateRawSync(data, { maxOutputLength: MAX_DOCUMENT_XML_BYTES });
    } catch {
      throw new TranscriptFileError(NOT_A_DOCX);
    }
  } else throw new TranscriptFileError(NOT_A_DOCX);
  if (xml.length > MAX_DOCUMENT_XML_BYTES) throw new TranscriptFileError(NOT_A_DOCX);
  return documentXmlToText(xml.toString('utf8'));
}

const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };

function decodeEntities(text: string): string {
  return text.replace(/&(#x[0-9a-fA-F]{1,6}|#\d{1,7}|[a-z]+);/g, (whole, body: string) => {
    if (body.startsWith('#')) {
      const code = body[1] === 'x' ? parseInt(body.slice(2), 16) : parseInt(body.slice(1), 10);
      return code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : '';
    }
    return ENTITIES[body] ?? whole;
  });
}

const WORD_TAG = /<(\/?)w:(pPr|p|t|tab|br|cr)(?=[\s/>])([^>]*)>/g;

/** One line per paragraph, from the text runs of WordprocessingML. A single linear pass. */
export function documentXmlToText(xml: string): string {
  const paragraphs: string[] = [];
  let current = '';
  let inProperties = false;
  let textStart = -1;
  for (const tag of xml.matchAll(WORD_TAG)) {
    const closing = tag[1] === '/';
    const name = tag[2];
    const selfClosing = (tag[3] ?? '').endsWith('/');
    if (name === 'pPr') {
      // Paragraph properties hold tab-stop definitions, which are not text.
      inProperties = !closing && !selfClosing;
      continue;
    }
    if (inProperties) continue;
    if (name === 'p') {
      if (closing) {
        paragraphs.push(current);
        current = '';
      }
    } else if (name === 't') {
      if (selfClosing) continue;
      if (!closing) textStart = tag.index + tag[0].length;
      else if (textStart >= 0) {
        current += decodeEntities(xml.slice(textStart, tag.index));
        textStart = -1;
      }
    } else if (!closing) {
      current += name === 'tab' ? '\t' : '\n';
    }
  }
  if (current) paragraphs.push(current);
  return paragraphs.join('\n');
}
