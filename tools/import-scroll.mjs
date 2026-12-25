// Brings the posts of an Instagram export to the game's «Scroll» app: feed.json and media/ in the repository of the memes.
// The export is the one of "Esporta le tue informazioni": only Media, format JSON. Takes the ZIP or the folder it was
// unpacked into. Replaces feed.json and media/ of the target folder (data/scroll here = a local trial). Uses sips (macOS) to bring pictures down to 1080 px
// and ffmpeg to bring videos down to 720 px; a video still over 12 MB after that is left out.
// Usage: node tools/import-scroll.mjs <export.zip | folder> [how many posts, newest first: all] [target: ../italypilled-memes]
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

const [, , src, many = 'all', out = '../italypilled-memes'] = process.argv, VIDEO_MAX = 12e6, SITE_MAX = 900e6;
if (!src) { console.error('uso: node tools/import-scroll.mjs <export.zip | cartella> [quanti] [cartella di destinazione]'); process.exit(1); }
let root = path.resolve(src), tmp = null;
if (fs.statSync(root).isFile()) { tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'scroll-')); execFileSync('unzip', ['-q', root, '-d', tmp]); root = tmp; }
root = fs.realpathSync(root);
const walk = d => fs.readdirSync(d, { withFileTypes: true }).flatMap(e => e.isDirectory() ? walk(path.join(d, e.name)) : e.isFile() ? [path.join(d, e.name)] : []);
const lists = walk(root).filter(f => /(^|\/)(posts(_\d+)?|reels)\.json$/.test(f));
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
const feed = [], skipped = [], seen = new Set();
// 720 px at most on the short side, H.264: what a phone screen in a game can show
function video(from, to) {
  try { execFileSync('ffmpeg', ['-loglevel', 'error', '-y', '-i', from, '-map', '0:v:0', '-map', '0:a:0?', '-vf', "scale='if(gt(iw,ih),-2,min(720,iw))':'if(gt(iw,ih),min(720,ih),-2)'", '-c:v', 'libx264', '-preset', 'medium', '-crf', '29', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-b:a', '80k', '-movflags', '+faststart', '-map_metadata', '-1', to], { stdio: 'ignore' }); }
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
    const name = `${id}-${media.length}`;
    if (/^\.(jpe?g|png|webp|heic)$/.test(ext)) {
      const dims = execFileSync('sips', ['-g', 'pixelWidth', '-g', 'pixelHeight', file]).toString().match(/\d+(?=\s*$)/gm).map(Number);
      execFileSync('sips', ['-s', 'format', 'jpeg', '-s', 'formatOptions', '80', ...(Math.max(...dims) > 1080 ? ['-Z', '1080'] : []), file, '--out', path.join(dir, name + '.jpg')], { stdio: 'ignore' });
      media.push({ src: 'media/' + name + '.jpg', type: 'image' });
    } else if (/^\.(mp4|webm|mov)$/.test(ext) && video(file, path.join(dir, name + '.mp4'))) {
      media.push({ src: 'media/' + name + '.mp4', type: 'video' });
    } else skipped.push(m.uri);
  }
  if (media.length) feed.push({ id, date: p.date, text: p.text, media });
}
fs.writeFileSync(path.join(out, 'feed.json'), JSON.stringify({ account: 'italypilled', posts: feed }));
if (tmp) fs.rmSync(tmp, { recursive: true, force: true });
const bytes = fs.readdirSync(dir).reduce((n, f) => n + fs.statSync(path.join(dir, f)).size, 0);
console.log({ post: feed.length, immagini: feed.flatMap(p => p.media).filter(m => m.type === 'image').length, video: feed.flatMap(p => p.media).filter(m => m.type === 'video').length, saltati: skipped.length, MB: +(bytes / 1e6).toFixed(1) });
if (bytes > SITE_MAX) console.warn('ATTENZIONE: troppo per GitHub Pages, non pubblicare così');
