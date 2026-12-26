// Finds programs, scripts and archives anywhere inside a file. Reads every byte and checks the structure of each
// candidate, so ordinary geometry and audio don't set it off. Taken from https://huggingface.co/pearsonkyle/magika-safety
// (js/magika_safety.mjs, Apache-2.0).
const bytesOf = async (blob, at, n) => new Uint8Array(await blob.slice(at, at + n).arrayBuffer());
const latin = (s) => Uint8Array.from(s, (c) => c.charCodeAt(0));
const group = (list, key) => list.reduce((a, m) => a.set(key(m), [...(a.get(key(m)) || []), m]), new Map());
const MAGICS = ["MZ", "\x7fELF", "PK\x03\x04", "Rar!\x1a\x07", "7z\xbc\xaf\x27\x1c", "MSCF\0\0\0\0",
  "L\0\0\0\x01\x14\x02\0\0\0\0\0\xc0\0\0\0\0\0\0\x46", "\xd0\xcf\x11\xe0\xa1\xb1\x1a\xe1", "\xfe\xed\xfa\xce",
  "\xfe\xed\xfa\xcf", "\xce\xfa\xed\xfe", "\xcf\xfa\xed\xfe", "\xca\xfe\xba\xbe", "dex\n0", "\xfd7zXZ\0", "\x01CD001\x01\0"].map(latin);
// long enough that finding one is never chance
const PLAIN = Object.entries({ TVqQAAMAAAAEAAAA: "Windows program (base64)", TVpQAAIAAAAEAA8A: "Windows program (base64)",
  "\n@echo off\r\n": "Windows batch script", "#!/bin/sh\n": "shell script", "#!/bin/bash\n": "shell script",
  "#!/usr/bin/env ": "script", "powershell.exe -": "PowerShell command", "WScript.CreateObject(": "Windows script",
  "<HTA:APPLICATION": "HTML application", "%PDF-1.": "PDF", "1AY&SY": "bzip2 archive" }).map(([t, what]) => ({ m: latin(t), what }));
const NEEDLES = group([...MAGICS.map((m) => ({ m })), ...PLAIN], (n) => n.m[0] | (n.m[1] << 8));
const WANTED = new Uint8Array(65536);                              // is this pair of bytes the start of anything?
for (const k of NEEDLES.keys()) WANTED[k] = 1;
const ATTACHMENT = 0x61 | (0xa7 << 8);
WANTED[ATTACHMENT] = 2;
// every Windows program carries one of these. XOR of neighbouring bytes is the same whatever single-byte key hid it
const STUBS = ["This program cannot be run in DOS mode", "This program must be run under Win32"].map(latin);
const STUB_DIFFS = STUBS.map((s) => s.slice(1).map((c, i) => c ^ s[i]));
const PROGRAM = /^[\x20-\x7e\x80-\xff]+\.(exe|scr|com|bat|cmd|ps1|vbs|vbe|js|jse|wsf|hta|lnk|msi|dll|jar|sh|py|url|iso|zip|rar|7z)[ \t\n\r\f\v]*$/i;
const MP4 = new Set("ftyp moov mdat free skip wide pnot moof mfra sidx ssix styp uuid udta meta emsg prft pdin junk imda".split(" "));
const ZIP_METHODS = new Set([0, 8, 9, 12, 14, 93, 95, 98, 99]);
const CHUNK = 8 * 2 ** 20, OVERLAP = 1024, SPARE = 4096;           // genuine files can have a little padding after the end

const starts = (b, m, i = 0) => { for (let k = 0; k < m.length; k++) if (b[i + k] !== m[k]) return false; return true; };
const str = (b, a = 0, z = b.length) => String.fromCharCode(...b.subarray(a, z));
const view = (b) => new DataView(b.buffer, b.byteOffset, b.length);

function crc32(b) {
  let c = ~0;
  for (const x of b) { c ^= x; for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (c & 1 ? 0xedb88320 : 0); }
  return ~c >>> 0;
}

async function whatIs(magic, at, size, read) {
  const b = await read(at, 64), v = view(b);
  switch (magic[0]) {
    case 0x4d: {
      if (magic[1] === 0x53) return b.length >= 26 && b[24] === 3 && b[25] === 1 ? "CAB archive" : null;
      if (b.length < 64) return null;
      const pe = at + v.getUint32(60, true);
      if (pe < at + 64 || pe > Math.min(size - 24, at + 2 ** 20)) return null;
      const h = await read(pe, 24);
      if (h[0] !== 0x50 || h[1] !== 0x45 || h[2] || h[3]) return null;
      const sections = h[6] | (h[7] << 8), opt = h[20] | (h[21] << 8);
      return sections >= 1 && sections <= 96 && opt >= 96 && opt <= 1024 ? "Windows program" : null;
    }
    case 0x7f: {
      if (b.length < 24 || ![1, 2].includes(b[4]) || ![1, 2].includes(b[5]) || b[6] !== 1 || b.subarray(9, 16).some(Boolean)) return null;
      const kind = v.getUint16(16, b[5] === 1);
      return kind >= 1 && kind <= 4 ? "Linux program" : null;
    }
    case 0x50: {
      if (b.length < 31) return null;
      const n = v.getUint16(26, true), extra = v.getUint16(28, true);
      if ((v.getUint16(4, true) & 0xff) > 63 || !ZIP_METHODS.has(v.getUint16(8, true)) || n < 1 || n > 512 || extra >= 4096) return null;
      const name = await read(at + 30, n);
      return name.length === n && !name.some((c) => c < 32 || c === 127) ? "ZIP archive" : null;
    }
    case 0x52: return b[6] === 0 || (b[6] === 1 && b[7] === 0) ? "RAR archive" : null;
    case 0x37: return b.length >= 32 && b[6] === 0 ? "7z archive" : null;
    case 0x4c: return "Windows shortcut";
    case 0xd0: return b.length >= 32 && b[28] === 0xfe && b[29] === 0xff && (b[26] === 3 || b[26] === 4) && b[27] === 0 ? "Office or MSI file" : null;
    case 0xca: {
      if (b.length < 8) return null;
      const a = v.getUint32(4), c = b.length >= 12 ? v.getUint32(8) : 0;
      if (a >= 45 && a <= 80) return "Java program";
      return a >= 1 && a <= 10 && [7, 12, 18].includes(c & 0xffffff) ? "macOS program" : null;
    }
    case 0x64: return b.length >= 8 && b.subarray(4, 7).every((c) => c >= 48 && c <= 57) && b[7] === 0 ? "Android program" : null;
    case 0xfd: return b.length >= 12 && crc32(b.subarray(6, 8)) === v.getUint32(8, true) ? "XZ archive" : null;
    case 0x01: return "disc image";
    default: {                                                          // Mach-O
      if (b.length < 28) return null;
      const le = b[0] !== 0xfe, u = (i) => v.getUint32(i, le);
      return [7, 12, 18].includes(u(4) & 0xffffff) && u(12) >= 1 && u(12) <= 12 && u(16) >= 1 && u(16) <= 1000 && u(20) <= 2 ** 20 ? "macOS program" : null;
    }
  }
}

/** Name of a program or archive attached to a Matroska file, if b holds such an attachment's name. */
export function attachedProgram(b) {
  for (let i = b.indexOf(0x46); i >= 0; i = b.indexOf(0x46, i + 1)) {
    if (b[i + 1] !== 0x6e || !(b[i + 2] > 0x3f) || b[i + 2] === 0x80) continue;
    const long = b[i + 2] < 0x80;
    if (long && i + 3 >= b.length) continue;
    const n = long ? ((b[i + 2] & 0x3f) << 8) | b[i + 3] : b[i + 2] & 0x7f, at = i + (long ? 4 : 3);
    const name = n <= 1024 ? str(b, at, at + n).replace(/\0+$/, "") : "";
    if (PROGRAM.test(name)) return new TextDecoder().decode(latin(name));
  }
  return null;
}

/** Matroska's variable-length number at i: [value, next i]. Unknown length is -1, not enough bytes is null. */
function vint(b, i) {
  const n = i < b.length && b[i] ? Math.clz32(b[i]) - 23 : 9;
  if (n > 8 || i + n > b.length) return [null, i];
  let v = b[i] & (0xff >> n), ones = v === 0xff >> n;
  for (let k = 1; k < n; k++) { v = v * 256 + b[i + k]; ones &&= b[i + k] === 255; }
  return [ones ? -1 : v, i + n];
}

/** Offset where the video's own structure ends, or null when the format doesn't say. */
async function endOfMedia(blob) {
  const size = blob.size, head = await bytesOf(blob, 0, 12), get = (at, n) => bytesOf(blob, at, n);
  let at = 0;
  if (MP4.has(str(head, 4, 8))) {
    while (at + 8 <= size) {
      const b = await get(at, 16), v = view(b);
      let n = v.getUint32(0);
      if (n === 1) n = b.length >= 16 ? Number(v.getBigUint64(8)) : 0; else if (!n) n = size - at;
      if (n < 8 || !MP4.has(str(b, 4, 8))) return at;
      at += n;
    }
    return at;
  }
  if (str(head, 0, 4) === "RIFF" && str(head, 8) === "AVI ") {
    while (at + 12 <= size) {
      const b = await get(at, 8);
      if (str(b, 0, 4) !== "RIFF") break;
      const n = view(b).getUint32(4, true);
      if (n < 4) return null;                                           // never finalised
      at += 8 + n + (n & 1);
    }
    return at;
  }
  const EBML = "\x1aE\xdf\xa3";
  if (str(head, 0, 4) === EBML) {
    for (;;) {
      for (const id of [EBML, "\x18\x53\x80\x67"]) {
        const b = await get(at, 12);
        if (str(b, 0, Math.min(4, b.length)) !== id) return at;
        const [n, i] = vint(b.subarray(4), 0);
        if (n === null || n < 0) return null;
        at += 4 + i + n;
      }
    }
  }
  return null;
}

async function tail(blob) {
  const end = await endOfMedia(blob);
  if (end === null || blob.size - end <= SPARE) return null;
  for (let i = end; i < blob.size; i += CHUNK) {
    if ((await bytesOf(blob, i, CHUNK)).some(Boolean)) return { offset: end, what: "block of unexplained data" };   // zeros: an unfinished download
  }
  return null;
}

/** [{offset, what}] for the first few programs, archives or unexplained data anywhere in the file. onProgress(0..1) is optional. */
export async function findHidden(blob, { limit = 5, onProgress } = {}) {
  const out = [], size = blob.size;
  if (!size) return out;
  const mkv = str(await bytesOf(blob, 0, 4)) === "\x1aE\xdf\xa3", extra = await tail(blob);
  const [d0, d1] = STUB_DIFFS, first = d0[0] | (d0[1] << 8);           // both stubs start "This program ", so one test does
  for (let start = 0; start < size; start += CHUNK) {
    const part = await bytesOf(blob, start, CHUNK + OVERLAP);
    const read = async (at, n) => (at >= start && at + n <= start + part.length
      ? part.subarray(at - start, at - start + n) : bytesOf(blob, at, n));
    const end = Math.min(CHUNK, part.length), hits = [], seen = new Set();
    let a = part[0], b = part[1], dPrev = a ^ b;
    for (let i = 0; i < end; i++) {
      const c = part[i + 2], d = b ^ c;
      if (WANTED[a | (b << 8)]) hits.push(i);
      if ((dPrev | (d << 8)) === first && a !== 0x54) {
        for (const x of [d0, d1]) {
          let k = 2;
          while (k < x.length && (part[i + k] ^ part[i + k + 1]) === x[k]) k++;
          if (k === x.length && i + k < part.length && !seen.has(x)) { seen.add(x); out.push({ offset: start + i, what: "scrambled Windows program" }); }
        }
      }
      a = b; b = c; dPrev = d;
    }
    for (const i of hits) {
      const pair = part[i] | (part[i + 1] << 8);
      if (pair === ATTACHMENT) {
        if (!mkv) continue;
        const [n, k] = vint(part.subarray(i + 2, i + 10), 0);
        if (n && part[i + 2 + k] === 0x46 && attachedProgram(part.subarray(i, i + 1024))) out.push({ offset: start + i, what: "program or archive attached to the video" });
        continue;
      }
      for (const { m, what } of NEEDLES.get(pair)) {
        if (!starts(part, m, i)) continue;
        if (!what) { const w = await whatIs(m, start + i, size, read); if (w) out.push({ offset: start + i, what: w }); continue; }
        if (seen.has(m) || (what === "bzip2 archive" && !/^BZh[1-9]$/.test(str(await read(Math.max(0, start + i - 4), Math.min(4, start + i)))))) continue;
        seen.add(m);
        out.push({ offset: start + i, what });
      }
    }
    onProgress?.(Math.min(1, (start + CHUNK) / size));
    if (out.length >= limit) break;
  }
  if (extra && !out.some((h) => h.offset >= extra.offset)) out.push(extra);
  return out.sort((x, y) => x.offset - y.offset || (x.what < y.what ? -1 : 1)).slice(0, limit);
}

