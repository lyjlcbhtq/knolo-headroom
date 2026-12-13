// The unit of a decision is a completed down-set of a dependency DAG.
// All arithmetic concerning storage is in integer bytes. No file I/O.
const idPattern = /^[A-Za-z][A-Za-z0-9_-]{0,39}$/;
const bytePattern = /^(0|[1-9][0-9]{0,24})$/;
const min = (a, b) => a < b ? a : b;
const max = (a, b) => a > b ? a : b;
const improve = (previous, next) => previous === undefined || next > previous;

function requireThat(ok, at) {
  if (!ok) throw new TypeError(at);
}

function record(value, keys, at) {
  requireThat(value !== null && typeof value === 'object' && !Array.isArray(value), at);
  requireThat(Object.keys(value).length === keys.length &&
    keys.every(k => Object.hasOwn(value, k)), at + ' must have exactly ' + keys.join(', '));
}

function sequence(value, limit, at) {
  requireThat(Array.isArray(value) && value.length <= limit, at + ' must be an array of at most ' + limit);
  return value;
}

function names(items, at) {
  const result = new Map();
  items.forEach((item, i) => {
    const id = item?.id;
    requireThat(typeof id === 'string' && idPattern.test(id), at + '[' + i + '].id is invalid');
    requireThat(!result.has(id), 'duplicate ' + at + ' id ' + id);
    result.set(id, i);
  });
  return result;
}

function prepare(plan) {
  record(plan, ['version', 'volumes', 'steps'], 'plan');
  requireThat(plan.version === 1, 'unsupported plan version');
  const volumes = sequence(plan.volumes, 6, 'volumes');
  const steps = sequence(plan.steps, 16, 'steps');
  requireThat(volumes.length > 0 && steps.length > 0, 'supply volumes and steps');
  const volumeById = names(volumes, 'volume');
  const stepById = names(steps, 'step');
  const missing = [];
  const parse = (s, at) => {
    if (s === null) {
      missing.push(at);
      return 0n; // placeholder during validation, never used for a verdict
    }
    requireThat(typeof s === 'string' && bytePattern.test(s), at + ' needs an unsigned decimal byte string or null');
    return BigInt(s);
  };
  const capacity = volumes.map(v => {
    record(v, ['id', 'free', 'reserve'], v.id);
    return parse(v.free, v.id + '.free') - parse(v.reserve, v.id + '.reserve');
  });
  const extents = new Map();
  const ops = steps.map((s, i) => {
    record(s, ['id', 'after', 'write', 'release'], s.id);
    let deps = 0;
    for (const d of sequence(s.after, 15, s.id + '.after')) {
      requireThat(stepById.has(d), s.id + ' names an unknown predecessor');
      const bit = 1 << stepById.get(d);
      requireThat(!(deps & bit), s.id + ' repeats a predecessor');
      deps |= bit;
    }
    const write = volumes.map(() => 0n);
    for (const a of sequence(s.write, 64, s.id + '.write')) {
      record(a, ['id', 'volume', 'bytes'], s.id + '.write');
      requireThat(typeof a.id === 'string' && idPattern.test(a.id), s.id + ' has an invalid extent id');
      requireThat(!extents.has(a.id) && extents.size < 96, 'duplicate extent or more than 96 extents');
      requireThat(volumeById.has(a.volume), a.id + ' names an unknown volume');
      const volume = volumeById.get(a.volume);
      const bytes = parse(a.bytes, s.id + '.' + a.id + '.bytes');
      extents.set(a.id, { creator: i, volume, bytes, released: false });
      write[volume] += bytes;
    }
    return { id: s.id, deps, write, delta: write.slice() };
  });
  // Transitive predecessor sets are also the proof that a released extent exists.
  for (let i = 0; i < ops.length; i++) {
    for (const op of ops) if (op.deps & (1 << i)) op.deps |= ops[i].deps;
  }
  ops.forEach((op, i) => {
    requireThat(!(op.deps & (1 << i)), 'cyclic dependency at ' + op.id);
    for (const id of sequence(steps[i].release, 96, op.id + '.release')) {
      const a = extents.get(id);
      requireThat(a && !a.released, op.id + ' releases an unknown or already released extent');
      requireThat(a.creator === i || (op.deps & (1 << a.creator)),
        op.id + ' could release ' + id + ' before its write');
      a.released = true;
      op.delta[a.volume] -= a.bytes;
    }
  });
  return { volumes, ops, capacity, missing };
}

const strings = values => values.map(String);

function replay(path, { volumes, ops, capacity }) {
  let live = volumes.map(() => 0n);
  const peak = live.slice();
  const order = [];
  let firstBreach = null;
  const trace = [];
  function inspect(name, transient) {
    for (let j = 0; j < volumes.length; j++) {
      peak[j] = max(peak[j], transient[j]);
      if (!firstBreach && transient[j] > capacity[j]) {
        firstBreach = { at: name, volume: volumes[j].id, shortBy: String(transient[j] - capacity[j]) };
      }
    }
  }
  inspect(null, live);
  for (const index of path) {
    const op = ops[index];
    const transient = live.map((n, j) => n + op.write[j]);
    inspect(op.id, transient);
    live = live.map((n, j) => n + op.delta[j]);
    order.push(op.id);
    trace.push({ step: op.id, beforeRelease: strings(transient), afterRelease: strings(live) });
  }
  const margin = capacity.map((n, j) => n - peak[j]).reduce(min);
  return { order, peak: strings(peak), margin: String(margin), firstBreach, trace };
}

/** Check a proposed complete serial schedule independently of the optimizer. */
export function checkOrder(plan, order) {
  const model = prepare(plan);
  requireThat(!model.missing.length, 'unknown sizes prevent replay');
  requireThat(Array.isArray(order) && order.length === model.ops.length, 'incomplete order');
  let mask = 0;
  const indices = order.map(id => {
    const i = model.ops.findIndex(op => op.id === id);
    requireThat(i >= 0 && !(mask & (1 << i)), 'unknown or repeated step');
    requireThat(!(model.ops[i].deps & ~mask), 'unsatisfied predecessor at ' + id);
    mask |= 1 << i;
    return i;
  });
  return replay(indices, model);
}

/** Exhaustive subset DP, O(V n 2^n). A serial step writes before it releases. */
export function analyze(plan) {
  const model = prepare(plan);
  const { ops, capacity, volumes, missing } = model;
  if (missing.length) return { verdict: 'unknown', missing };
  const count = 1 << ops.length;
  const last = count - 1;
  // At most 16! orders fit exactly in Number. Byte margins stay BigInt.
  const orders = new Float64Array(count);
  const safe = new Float64Array(count);
  const best = new Array(count);
  const worst = new Array(count);
  const lower = volumes.map(() => new Array(count));
  const maxPeak = volumes.map(() => 0n);
  const parentBest = new Int8Array(count);
  const parentWorst = new Int8Array(count);
  best[0] = worst[0] = capacity.reduce(min);
  orders[0] = 1;
  safe[0] = Number(best[0] >= 0n);
  for (const table of lower) table[0] = 0n;
  let visited = 0;
  for (let mask = 0; mask < last; mask++) {
    if (!orders[mask]) continue;
    visited++;
    const live = volumes.map(() => 0n);
    for (let bits = mask; bits; bits &= bits - 1) {
      const delta = ops[31 - Math.clz32(bits & -bits)].delta;
      for (let j = 0; j < live.length; j++) live[j] += delta[j];
    }
    for (let i = 0; i < ops.length; i++) {
      const step = ops[i];
      if ((mask & (1 << i)) || (step.deps & ~mask)) continue;
      const next = mask | (1 << i);
      let slack;
      for (let j = 0; j < live.length; j++) {
        const high = live[j] + step.write[j];
        const remaining = capacity[j] - high;
        slack = j === 0 ? remaining : min(slack, remaining);
        maxPeak[j] = max(maxPeak[j], high);
        const bound = max(lower[j][mask], high);
        if (lower[j][next] === undefined || bound < lower[j][next]) lower[j][next] = bound;
      }
      orders[next] += orders[mask];
      if (slack >= 0n) safe[next] += safe[mask];
      const good = min(best[mask], slack);
      const bad = min(worst[mask], slack);
      if (improve(best[next], good)) {
        best[next] = good;
        parentBest[next] = i;
      }
      if (worst[next] === undefined || bad < worst[next]) {
        worst[next] = bad;
        parentWorst[next] = i;
      }
    }
  }
  function witness(parent) {
    const path = [];
    for (let m = last; m; m ^= 1 << parent[m]) path.push(parent[m]);
    return replay(path.reverse(), model);
  }
  return {
    verdict: safe[last] === orders[last] ? 'all' : safe[last] ? 'some' : 'none',
    schedules: orders[last], fitting: safe[last], states: visited + 1,
    volumes: volumes.map((v, j) => ({
      id: v.id, budget: String(capacity[j]),
      minPeak: String(lower[j][last]), maxPeak: String(maxPeak[j])
    })),
    best: witness(parentBest), worst: witness(parentWorst)
  };
}
