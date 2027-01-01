// A release measurement belongs to the runtime files and the scripts that produce the result.
// The old digest is retained only to verify records created before the asset-aware format.
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';

export const FINGERPRINT_VERSION = 2;
const LEGACY = ['index.html', 'main.js', 'style.css', 'play', 'lib', 'layers', 'vendor', 'models'];
const RUNTIME = [...LEGACY, 'data', 'textures', 'sounds', 'tools/perf.mjs', 'tools/perf-page.js'];

function git(root, ...args) {
  return execFileSync('git', args, { cwd: root, encoding: 'utf8' });
}

function measuredFile(path) {
  const name = path.split('/').at(-1);
  // Dialogue texts, credit and licence documents do not enter these gameplay scenarios.
  return !path.startsWith('lib/story/testi/') && !/\.md$/i.test(name)
    && !/(^|[.-])(?:CREDITS|LICENSE|NOTICE)(?:\.|$)/i.test(name);
}

export function fingerprint(root, ref = 'HEAD') {
  const entries = git(root, 'ls-tree', '-r', '-z', ref, '--', ...RUNTIME).split('\0');
  const relevant = entries.filter(entry => entry && measuredFile(entry.slice(entry.indexOf('\t') + 1)));
  return createHash('sha1').update(relevant.join('\0') + '\0').digest('hex');
}

export function legacyFingerprint(root, ref) {
  return createHash('sha1').update(git(root, 'ls-tree', '-r', ref, '--', ...LEGACY)).digest('hex');
}

export function changedInputs(root) {
  const changed = git(root, 'diff', '--name-only', '--no-renames', '-z', 'HEAD', '--', ...RUNTIME).split('\0');
  const untracked = git(root, 'ls-files', '--others', '--exclude-standard', '-z', '--', ...RUNTIME).split('\0');
  return [...new Set([...changed, ...untracked])].filter(path => path && measuredFile(path));
}
