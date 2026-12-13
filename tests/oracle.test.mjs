import { test } from 'node:test';
import assert from 'node:assert/strict';
import { analyze } from '../src/planner.mjs';

// This oracle stores live extents by identity. No bit sets, predecessor
// closure, byte deltas, subset memoization or production replay function.
function enumerate(p) {
  const completed = [];
  const volumes = p.volumes;
  function visit(order, live, peaks) {
    if (order.length === p.steps.length) {
      const margin = Math.min(...volumes.map((v,i) => +v.free - +v.reserve - peaks[i]));
      completed.push({ order, margin, peaks });
      return;
    }
    for (const step of p.steps) {
      if (order.includes(step.id) || step.after.some(id => !order.includes(id))) continue;
      const allocated = live.concat(step.write);
      const next = volumes.map((v,i) => Math.max(peaks[i],
        allocated.filter(e => e.volume === v.id).reduce((s,e) => s + Number(e.bytes), 0)));
      visit(order.concat(step.id), allocated.filter(e => !step.release.includes(e.id)), next);
    }
  }
  visit([], [], volumes.map(() => 0));
  return completed;
}

test('160 small DAGs agree with an independent exhaustive extent simulator', () => {
  let seed = 12345678;
  const pick = n => {
    seed = (Math.imul(seed,1664525) + 1013904223) >>> 0;
    return Math.floor((seed / 4294967296) * n);
  };
  for (let k = 0; k < 160; k++) {
    const volumes = Array.from({length: 1 + pick(3)}, (_,i) =>
      ({id:'V'+i, free:String(pick(32)), reserve:String(pick(6))}));
    const steps = [];
    const n = 2 + pick(6);
    const extent = id => ({id, volume:volumes[pick(volumes.length)].id, bytes:String(pick(11))});
    for (let i = 0; i < n; i++) {
      const after = steps.filter(() => pick(5) === 0).map(s => s.id);
      steps.push({id:'s'+i, after, write:[extent('x'+i),extent('t'+i)], release:['t'+i]});
    }
    for (let i = 0; i < n - 1; i++) {
      if (pick(2)) {
        const target = steps[i + 1 + pick(n - i - 1)];
        if (!target.after.includes('s'+i)) target.after.push('s'+i);
        target.release.push('x'+i);
      }
    }
    const p = {version:1, volumes, steps:steps.reverse()};
    const all = enumerate(p);
    const result = analyze(p);
    assert.equal(result.schedules, all.length);
    assert.equal(result.fitting, all.filter(x => x.margin >= 0).length);
    assert.equal(+result.best.margin, Math.max(...all.map(x => x.margin)));
    assert.equal(+result.worst.margin, Math.min(...all.map(x => x.margin)));
    for (const witness of [result.best, result.worst]) {
      const found = all.find(x => x.order.join() === witness.order.join());
      assert.deepEqual(witness.peak, found.peaks.map(String));
      assert.equal(witness.margin, String(found.margin));
    }
    result.volumes.forEach((v,i) => {
      assert.equal(+v.minPeak, Math.min(...all.map(r => r.peaks[i])));
      assert.equal(+v.maxPeak, Math.max(...all.map(r => r.peaks[i])));
    });
  }
});
