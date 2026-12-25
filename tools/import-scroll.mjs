// Brings the posts of an Instagram export to the game's «Scroll» app: feed.json and media/ in the repository of the memes.
// Only the page's posts (posts_N.json) and reels are read: posts.json lists other things too.
// The export is the one of "Esporta le tue informazioni": only Media, format JSON. Takes the ZIP or the folder it was
// unpacked into. Replaces feed.json and media/ of the target folder (data/scroll here = a local trial). Uses sips (macOS) to bring pictures down to 1080 px
// and ffmpeg to bring videos down to 480 px; a video still over 12 MB after that is left out.
// Usage: node tools/import-scroll.mjs <export.zip | folder> [how many posts, newest first: all] [target: ../italypilled-memes]
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFile, execFileSync } from 'node:child_process';
import { promisify } from 'node:util';

const [, , src, many = 'all', out = '../italypilled-memes'] = process.argv, VIDEO_MAX = 12e6, SITE_MAX = 980e6;
if (!src) { console.error('uso: node tools/import-scroll.mjs <export.zip | cartella> [quanti] [cartella di destinazione]'); process.exit(1); }
let root = path.resolve(src), tmp = null;
if (fs.statSync(root).isFile()) { tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'scroll-')); execFileSync('unzip', ['-q', root, '-d', tmp]); root = tmp; }
root = fs.realpathSync(root);
const walk = d => fs.readdirSync(d, { withFileTypes: true }).flatMap(e => e.isDirectory() ? walk(path.join(d, e.name)) : e.isFile() ? [path.join(d, e.name)] : []);
const lists = walk(root).filter(f => /(^|\/)(posts_\d+|reels)\.json$/.test(f));
if (!lists.length) { console.error('nessun posts_*.json o reels.json: serve l’esportazione in formato JSON, con «Media»'); process.exit(1); }
// Instagram writes UTF-8 bytes as if they were Latin-1 characters
const text = s => { if (!s) return ''; const t = Buffer.from(s, 'latin1').toString('utf8'); return /[\u0100-\uffff]/.test(s) || t.includes('\ufffd') ? s : t; };
const found = [];
(function dig(o, lists_) {
  if (Array.isArray(o)) { for (const q of o) dig(q); return; }
  if (!o || typeof o !== 'object') return;
  if (Array.isArray(o.media) && o.media.some(m => m?.uri)) { found.push(o); return; }
  for (const q of Object.values(o)) dig(q);
})(lists.map(f => JSON.parse(fs.readFileSync(f, 'utf8'))));
const posts = found.map(p => ({ date: p.creation_timestamp || p.media[0]?.creation_timestamp || 0, text: text(p.title || p.media[0]?.title), media: p.media })).sort((a, b) => b.date - a.date);

const dir = path.join(out, 'media'); fs.rmSync(dir, { recursive: true, force: true }); fs.mkdirSync(dir, { recursive: true });
const feed = [], skipped = [], seen = new Set(), jobs = [], run = promisify(execFile);
async function picture(from, to) {
  try {
    const dims = (await run('sips', ['-g', 'pixelWidth', '-g', 'pixelHeight', from])).stdout.match(/\d+(?=\s*$)/gm).map(Number);
    await run('sips', ['-s', 'format', 'jpeg', '-s', 'formatOptions', '68', ...(Math.max(...dims) > 1080 ? ['-Z', '1080'] : []), from, '--out', to]);
    return true;
  } catch { fs.rmSync(to, { force: true }); return false; }
}
// 480 px on the short side, H.264 held under 360 kbit/s: what a phone screen in a game can show, and what fits on Pages
async function video(from, to) {
  try { await run('ffmpeg', ['-loglevel', 'error', '-y', '-i', from, '-map', '0:v:0', '-map', '0:a:0?', '-vf', "scale='if(gt(iw,ih),-2,min(480,iw))':'if(gt(iw,ih),min(480,ih),-2)',fps=30", '-c:v', 'libx264', '-preset', 'medium', '-crf', '30', '-maxrate', '340k', '-bufsize', '1400k', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-ac', '1', '-b:a', '48k', '-movflags', '+faststart', '-map_metadata', '-1', '-threads', '2', to]); }
  catch { fs.rmSync(to, { force: true }); return false; }
  if (fs.statSync(to).size <= VIDEO_MAX) return true;
  fs.rmSync(to); return false;
}
for (const p of posts) {
  if (feed.length >= +many) break;
  // the name stays the same from one export to the next, so that what has been seen stays seen
  const id = `p${p.date}${feed.some(q => q.date === p.date) ? '-' + feed.length : ''}`, media = [];
  for (const m of p.media) {
    const file = path.resolve(root, m.uri || ''), ext = path.extname(file).toLowerCase();
    // the list comes from outside: nothing outside the export is ever read
    if (!file.startsWith(root + path.sep) || !fs.existsSync(file) || !fs.realpathSync(file).startsWith(root + path.sep) || seen.has(file)) { skipped.push(m.uri); continue; }
    seen.add(file);
    const type = /^\.(jpe?g|png|webp|heic)$/.test(ext) ? 'image' : /^\.(mp4|webm|mov)$/.test(ext) ? 'video' : null;
    if (!type) { skipped.push(m.uri); continue; }
    const item = { src: `media/${id}-${media.length}.${type === 'image' ? 'jpg' : 'mp4'}`, type };
    media.push(item); jobs.push({ file, item, uri: m.uri });
  }
  if (media.length) feed.push({ id, date: p.date, text: p.text, media });
}
let next = 0, done = 0;
await Promise.all(Array.from({ length: Math.max(2, os.cpus().length - 2) }, async () => {
  while (next < jobs.length) {
    const j = jobs[next++];
    if (!await (j.item.type === 'image' ? picture : video)(j.file, path.join(out, j.item.src))) { j.item.failed = true; skipped.push(j.uri); }
    if (++done % 500 === 0) console.log(`${done} di ${jobs.length}`);
  }
}));
for (const p of feed) p.media = p.media.filter(m => !m.failed);
for (let i = feed.length - 1; i >= 0; i--) if (!feed[i].media.length) feed.splice(i, 1);
fs.writeFileSync(path.join(out, 'feed.json'), JSON.stringify({ account: 'italypilled', posts: feed }));
if (tmp) fs.rmSync(tmp, { recursive: true, force: true });
const bytes = fs.readdirSync(dir).reduce((n, f) => n + fs.statSync(path.join(dir, f)).size, 0);
console.log({ post: feed.length, immagini: feed.flatMap(p => p.media).filter(m => m.type === 'image').length, video: feed.flatMap(p => p.media).filter(m => m.type === 'video').length, saltati: skipped.length, MB: +(bytes / 1e6).toFixed(1) });
if (bytes > SITE_MAX) console.warn('ATTENZIONE: troppo per GitHub Pages, non pubblicare così');
