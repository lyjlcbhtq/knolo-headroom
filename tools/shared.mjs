import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdirSync, mkdtempSync, readFileSync, realpathSync, readdirSync, rmdirSync, unlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';

export const root = fileURLToPath(new URL('../', import.meta.url));
export const location = (...parts) => resolve(root, ...parts);
export const read = file => readFileSync(location(file));
export const json = file => JSON.parse(read(file).toString('utf8'));
export const hash = bytes => createHash('sha256').update(bytes).digest('hex');
export const pretty = obj => JSON.stringify(obj, null, 2) + '\n';
export const put = (path, data) => writeFileSync(path, data, { flag: 'wx' });
export const query = 'headroom replay contract';
export const ref = 'lyjlcbhtq/headroom@1.0.0';
export const notes = ['01-peak', '02-identity', '03-order', '04-evidence', '05-boundary', '06-act', '07-install', '08-crossed'];
export const cases = ['install', 'crossed', 'missing', 'exact'];
export const agent = 'headroom-reader';
export const principal = 'headroom:reader';
export const cliPath = location('node_modules/@knolo/cli/bin/knolo.mjs');

export function cli(work, args) {
  return execFileSync(process.execPath, [cliPath, ...args], {
    cwd: work, windowsHide: true, timeout: 20000, encoding: 'utf8',
    stdio: ['ignore','pipe','pipe']
  }).replace(/\r\n/g, '\n').trimEnd();
}

// Delete only files produced inside this invocation's randomly named workspace.
// Never follow links or accept a path argument for cleanup.
export async function temporary(fn) {
  const base = realpathSync(tmpdir());
  const dir = realpathSync(mkdtempSync(join(base, 'knolo-headroom-')));
  assert.equal(dirname(dir), base);
  function dispose(folder) {
    const canonical = realpathSync(folder);
    assert.ok(canonical === dir || canonical.startsWith(dir + sep));
    for (const entry of readdirSync(canonical, {withFileTypes:true})) {
      const file = join(canonical, entry.name);
      if (entry.isSymbolicLink()) throw new Error('unexpected link in replay');
      if (entry.isDirectory()) dispose(file);
      else if (entry.isFile()) unlinkSync(file);
    }
    rmdirSync(canonical);
  }
  try {
    mkdirSync(join(dir,'audit'));
    return await fn(dir);
  } finally {
    dispose(dir);
  }
}
