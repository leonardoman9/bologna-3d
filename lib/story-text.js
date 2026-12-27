// The words of the story, in Markdown files a person can edit by hand (lib/story/testi/, one per mission): each text is a
// list line `- key = text`; everything else (headings, quotes, blank lines) is notes for whoever writes. The code keeps
// only keys. Nothing here may stop the game: a line that is missing, empty or malformed (or the whole file) shows as
// [DA SCRIVERE: key] where it should have been read.
export function parseTexts(text) {
  const out = {};
  for (const raw of String(text).replace(/^\uFEFF/, '').split(/\r?\n|\r/)) {
    const line = raw.trim(), m = /^(?:[-*+]\s+)?((?:\w|\\?[._])+)\s*=(.*)$/.exec(line);
    if (!m) { if (/^[-*+]\s/.test(line)) console.warn('testi: riga non capita:', line.slice(0, 80)); continue; }
    // (some Markdown editors put a backslash before punctuation)
    const value = m[2].replace(/\\([\\`*_{}[\]()#+\-.!~>])/g, '$1').trim();
    if (value) out[m[1].replaceAll('\\', '')] = value;
  }
  return out;
}
// -> t(key). Read again at every load of the page, never from the cache: an edit shows after a reload.
export async function loadTexts(url) {
  let out = {};
  try {
    const u = new URL(url);
    if (u.protocol === 'file:') out = parseTexts(await (await import('node:fs/promises')).readFile(u, 'utf8'));      // (the tests)
    else { const r = await fetch(u, { cache: 'no-store' }); if (!r.ok) throw new Error(r.status); out = parseTexts(await r.text()); }
  } catch (e) { console.warn('testi non letti:', String(url), e?.message || e); }
  const t = key => Object.hasOwn(out, key) ? out[key] : `[DA SCRIVERE: ${key}]`;
  t.has = key => Object.hasOwn(out, key);
  return t;
}
