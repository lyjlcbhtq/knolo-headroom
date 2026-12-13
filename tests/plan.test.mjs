import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { analyze, checkOrder } from '../src/planner.mjs';

const fixture = name => JSON.parse(readFileSync(new URL('../cases/' + name + '.json', import.meta.url)));
const gib = n => String(n * 2 ** 30);

test('two out of three legal orders fit the installation', () => {
  const p = fixture('install');
  const original = JSON.stringify(p);
  const r = analyze(p);
  assert.equal(r.verdict, 'some');
  assert.equal(r.schedules, 3);
  assert.equal(r.fitting, 2);
  assert.deepEqual(r.volumes.map(v => [v.minPeak, v.maxPeak]), [[gib(11), gib(16)], [gib(7), gib(7)]]);
  assert.deepEqual(r.best.order, ['Fetch','Expand','Publish','Index','Tidy']);
  assert.equal(r.best.margin, gib(1));
  assert.equal(r.best.firstBreach, null);
  assert.equal(r.worst.margin, gib(-4));
  assert.deepEqual(r.worst.firstBreach, { at: 'Expand', volume: 'Stage', shortBy: gib(4) });
  assert.deepEqual(r.worst.trace.at(-1).afterRelease, ['0', gib(7)]);
  assert.deepEqual(checkOrder(p, r.best.order), r.best);
  assert.deepEqual(checkOrder(p, r.worst.order), r.worst);
  assert.equal(JSON.stringify(p), original);
});

test('the instruction to run Index after Publish is independently checkable', () => {
  const p = fixture('install');
  p.steps.find(s => s.id === 'Index').after = ['Publish'];
  assert.equal(analyze(p).verdict, 'all');
  assert.throws(() => checkOrder(p, ['Fetch','Index','Expand','Publish','Tidy']), /predecessor/);
});

test('minimizing each volume separately gives an impossible recommendation', () => {
  const r = analyze(fixture('crossed'));
  assert.ok(r.volumes.every(v => v.minPeak === v.budget));
  assert.equal(r.schedules, 2);
  assert.equal(r.fitting, 0);
  assert.equal(r.verdict, 'none');
  assert.equal(r.best.margin, gib(-6));
});

test('exact fit is inclusive and a single byte can change the answer', () => {
  const p = fixture('exact');
  assert.equal(analyze(p).verdict, 'all');
  p.steps[1].write[0].bytes = String(BigInt(gib(7)) + 1n);
  const r = analyze(p);
  assert.equal(r.verdict, 'none');
  assert.equal(r.worst.firstBreach.shortBy, '1');
});

test('large integers are preserved beyond Number.MAX_SAFE_INTEGER', () => {
  const p = fixture('exact');
  p.volumes[0].reserve = '0';
  p.volumes[0].free = '9007199254740992';
  p.steps[0].write[0].bytes = '9007199254740992';
  p.steps[1].write[0].bytes = '1';
  assert.equal(analyze(p).best.margin, '-1');
});

test('an existing reserve deficit is visible before the first write', () => {
  const p = fixture('exact');
  p.volumes.push({ id: 'Backup', free: '0', reserve: '32' });
  const r = analyze(p);
  assert.deepEqual(r.best.firstBreach, { at: null, volume: 'Backup', shortBy: '32' });
  assert.equal(r.fitting, 0);
});

test('unknowns cannot silently become free bytes', () => {
  const p = fixture('missing');
  assert.deepEqual(analyze(p), { verdict: 'unknown', missing: ['Expand.expanded.bytes'] });
  p.volumes[0].free = null;
  p.volumes[1].reserve = null;
  assert.deepEqual(analyze(p).missing, ['Stage.free', 'Library.reserve', 'Expand.expanded.bytes']);
  assert.throws(() => checkOrder(p, []), /unknown sizes/);
});

test('input order does not imply a dependency', () => {
  const p = fixture('install');
  const reference = analyze(p);
  p.steps.reverse();
  assert.equal(analyze(p).best.margin, reference.best.margin);
  assert.equal(analyze(p).worst.margin, reference.worst.margin);
  assert.equal(analyze(p).schedules, reference.schedules);
});

const bad = [
  ['duplicate volume', p => p.volumes.push(p.volumes[0])],
  ['volume typo', p => p.steps[0].write[0].volume = 'Stag'],
  ['unsafe numeric bytes', p => p.steps[0].write[0].bytes = 1],
  ['scientific notation', p => p.volumes[0].free = '1e10'],
  ['empty string', p => p.volumes[0].free = ''],
  ['negative reserve', p => p.volumes[0].reserve = '-1'],
  ['release before write', p => p.steps[1].after = []],
  ['repeat release', p => p.steps[4].release.push('archive')],
  ['duplicate names', p => p.steps[2].id = 'Fetch'],
  ['duplicate extent', p => p.steps[2].write[0].id = 'archive'],
  ['missing prerequisite', p => p.steps[1].after.push('Missing')],
  ['direct cycle', p => p.steps[1].after.push('Expand')],
  ['transitive cycle', p => p.steps[0].after.push('Publish')],
  ['unknown field', p => p.steps[0].peak = '0'],
  ['unknown plan version', p => p.version = 2],
  ['too many steps', p => p.steps = Array(17).fill(p.steps[0])]
];
for (const [label, change] of bad) {
  test('rejects ' + label, () => {
    const p = fixture('install');
    change(p);
    assert.throws(() => analyze(p), TypeError);
  });
}

test('an order must be a complete permutation', () => {
  const p = fixture('exact');
  for (const o of [['Keep'], ['Keep','Keep'], ['Keep','Ghost'], ['Swap','Keep']]) {
    assert.throws(() => checkOrder(p, o), TypeError);
  }
});

test('safe-by-default CLI distinguishes conditional, approved, and incomplete inputs', () => {
  const cli = fileURLToPath(new URL('../tools/check.mjs', import.meta.url));
  function run(name, ...order) {
    return spawnSync(process.execPath, [cli, '-', ...order], {
      input: JSON.stringify(fixture(name)), encoding: 'utf8', windowsHide: true
    });
  }
  assert.equal(run('install').status, 1);
  assert.equal(run('exact').status, 0);
  assert.equal(run('missing').status, 2);
  assert.equal(run('install','Fetch','Expand','Publish','Index','Tidy').status, 0);
  assert.equal(run('install','Fetch','Index','Expand','Publish','Tidy').status, 1);
  assert.equal(run('install','Fetch','Index').status, 2);
});
