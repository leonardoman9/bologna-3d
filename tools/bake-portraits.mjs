// The contact pictures of the story's people: head and shoulders of their own in-game model (models/people/, lod 0),
// rendered once and kept as small WebP files, so the phone costs nothing while playing.
//   node tools/bake-portraits.mjs        (writes models/people/faces/<name>.webp)
import { spawn } from 'node:child_process';
import { createServer } from 'node:net';
import { mkdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { open } from '../test/chrome.mjs';

const WHO = { marco: ['Business_Male_04', '#c9b9a2'], silvia: ['Female_Adult_13', '#a9c2b6'] };
const root = fileURLToPath(new URL('..', import.meta.url));
const port = await new Promise(r => { const s = createServer().listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => r(p)); }); });
const server = spawn('python3', ['tools/serve.py'], { cwd: root, env: { ...process.env, PORT: port }, stdio: 'ignore' }); process.on('exit', () => server.kill());
await new Promise(r => setTimeout(r, 800));
const g = await open(`http://127.0.0.1:${port}/LICENSE.portraits`, { size: '400,400' });      // any page of ours that is not the game
await g.evaluate(`(document.head.append(Object.assign(document.createElement('script'), { type: 'importmap', textContent: JSON.stringify({ imports: { three: '/vendor/three.module.js' } }) })), 1)`);
mkdirSync(`${root}/models/people/faces`, { recursive: true });
for (const [name, [file, back]] of Object.entries(WHO)) {
  const url = await g.evaluate(`(async () => {
    const THREE = await import('three'), { GLTFLoader } = await import('/vendor/GLTFLoader.js');
    const gltf = await new GLTFLoader().loadAsync('/models/people/${file}.glb');
    const tex = await new THREE.TextureLoader().loadAsync('/models/people/${file}.webp'); tex.flipY = false; tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
    const mesh = gltf.scene.getObjectByName('lod0'); mesh.material = new THREE.MeshStandardMaterial({ map: tex, roughness: .85, alphaTest: .4, alphaToCoverage: true }); mesh.scale.setScalar(2);
    const scene = new THREE.Scene(); scene.background = new THREE.Color('${back}'); scene.add(mesh, new THREE.HemisphereLight('#fff6ea', '#6a5a50', 2.1));
    const sun = new THREE.DirectionalLight('#fff1dc', 1.6); sun.position.set(-1, 1.2, -2); scene.add(sun);
    const eye = gltf.asset.extras.eye?.[0] ?? 1.65, cam = new THREE.PerspectiveCamera(20, 1, .1, 20);
    cam.position.set(-.16, eye + .02, -1.22); cam.lookAt(0, eye - .045, 0);
    const out = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true }); out.setSize(384, 384, false); out.render(scene, cam);
    const small = document.createElement('canvas'); small.width = small.height = 128; const c = small.getContext('2d'); c.imageSmoothingQuality = 'high'; c.drawImage(out.domElement, 0, 0, 128, 128);
    out.dispose(); return small.toDataURL('image/webp', .86);
  })()`);
  const bytes = Buffer.from(url.split(',')[1], 'base64'); writeFileSync(`${root}/models/people/faces/${name}.webp`, bytes);
  console.log(name, bytes.length, 'byte');
}
await g.close(); server.kill();
