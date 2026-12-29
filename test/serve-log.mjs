// The local server's logging and bug reports (tools/serve.py -v): offline, no browser.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { rmSync, readFileSync, existsSync } from 'node:fs';
import { request } from 'node:http';
import { createServer } from 'node:net';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const freePort = () => new Promise(r => { const s = createServer(); s.listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => r(p)); }); });
const sleep = ms => new Promise(r => setTimeout(r, ms));
const made = [];

async function session(flags, run) {
  const port = await freePort(), url = `http://127.0.0.1:${port}`;
  const server = spawn('python3', ['tools/serve.py', ...flags], { cwd: root, env: { ...process.env, PORT: String(port), PYTHONUNBUFFERED: '1' } });
  let out = '', err = '';
  server.stdout.on('data', d => { out += d; }); server.stderr.on('data', d => { err += d; });
  for (let i = 0; i < 100 && !out.includes('running'); i++) await sleep(50);
  const post = (body, origin = url, length) => new Promise((resolve, reject) => {
    const q = request(`${url}/__report`, { method: 'POST', headers: { Origin: origin, 'Content-Type': 'application/json', 'Content-Length': length ?? Buffer.byteLength(body) } }, r => { let s = ''; r.on('data', d => { s += d; }); r.on('end', () => resolve({ status: r.statusCode, body: s })); });
    q.on('error', reject); q.end(body);
  });
  try { await run(url, post); await sleep(300); } finally { const gone = new Promise(r => server.on('exit', r)); server.kill('SIGINT'); await gone; }
  return { out, err };
}

try {
  const quiet = await session([], async (url, post) => {
    assert.equal((await fetch(`${url}/index.html`)).status, 200);
    assert.equal((await fetch(`${url}/nope`)).status, 404);
    assert.equal((await (await fetch(`${url}/__dev`)).json()).log, undefined);
    assert.equal((await post('{}')).status, 404);
  });
  assert.equal(quiet.err, ''); console.log('ok   without flags: nothing logged, no reports');

  const one = await session(['-v'], async (url, post) => {
    const first = await fetch(`${url}/main.js`); await first.arrayBuffer();
    assert.equal((await fetch(`${url}/main.js`, { headers: { 'If-Modified-Since': first.headers.get('last-modified') } })).status, 304);
    await Promise.all(Array.from({ length: 20 }, (_, i) => fetch(`${url}/index.html?n=${i}`).then(r => r.text())));
    assert.equal((await fetch(`${url}/nope`)).status, 404);
    assert.equal((await (await fetch(`${url}/__dev`)).json()).log, 1);
    await fetch(`${url}/__dev`); await fetch(`${url}/__texts`); await fetch(`${url}/__texts`);
    const ok = await post(JSON.stringify({ nota: 'prova', screenshot: 'data:image/jpeg;base64,/9j/2Q==' }));
    assert.equal(ok.status, 200);
    const folder = JSON.parse(ok.body).saved; made.push(folder);
    assert.equal(JSON.parse(readFileSync(root + folder + '/report.json')).nota, 'prova'); assert.ok(existsSync(root + folder + '/shot.jpg'));
    assert.equal((await post('{}', 'http://evil.example')).status, 403);
    assert.equal((await post('not json')).status, 400);
    assert.equal((await post('x'.repeat(9 * 1024 * 1024))).status, 413);
  });
  const lines = one.err.trim().split('\n');
  assert.ok(lines.every(l => /^\d\d:\d\d:\d\d \+\d+\.\d{3} /.test(l)), 'whole lines only');
  assert.equal(lines.filter(l => l.includes('/index.html?n=')).length, 20);
  assert.ok(one.err.includes(' 304 ') && one.err.includes('404') && one.err.includes('rapporto di bug salvato') && one.err.includes('riepilogo'));
  assert.equal(lines.filter(l => l.includes('GET /__texts')).length, 1, 'a repeated poll is silent at -v');
  assert.ok(!one.err.includes('If-Modified-Since'), 'no headers at -v'); console.log('ok   -v: one line each, reports taken and refused, summary');

  const two = await session(['-vv'], async url => { await (await fetch(`${url}/main.js`)).text(); await fetch(`${url}/__texts`); await fetch(`${url}/__texts`); });
  assert.ok(two.err.includes('file ') && two.err.includes('< Content-Type') && !/user-agent/i.test(two.err) && !two.err.includes('connessione aperta'));
  assert.equal(two.err.split('GET /__texts').length - 1, 2); console.log('ok   -vv: files and main headers');

  const three = await session(['-v', '-v', '-v'], async url => { await (await fetch(`${url}/main.js`)).text(); });
  assert.ok(/user-agent/i.test(three.err) && three.err.includes('connessione aperta')); console.log('ok   -v -v -v: all headers and connections');
} finally { for (const f of made) rmSync(root + f, { recursive: true, force: true }); }
