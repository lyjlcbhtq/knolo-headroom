import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { advise, audit } from '../tools/advice.mjs';
import { hash, json, pretty, read, temporary } from '../tools/shared.mjs';

const routes = [
  ['exact', 'all', 'any-serial-order', '01-peak'],
  ['install', 'some', 'require-order', '03-order'],
  ['crossed', 'none', 'stop', '06-act'],
  ['missing', 'unknown', 'measure', '04-evidence']
];

for (const [name, verdict, action, source] of routes) {
  test('real MCP round trip and independent audit: ' + verdict, () => temporary(async dir => {
    const ledger = read('cases/' + name + '.json');
    const out = join(dir, 'local');
    const report = await advise(ledger, out);
    assert.equal(report.decision.verdict, verdict);
    assert.equal(report.action, action);
    assert.equal(report.guidance.source, 'knowledge/' + source + '.md');
    assert.equal(report.ledgerSha256, hash(ledger));
    assert.equal(report.citation.bundleSha256, 'sha256-' + hash(readFileSync(join(out, 'receipt.json'))));
    assert.deepEqual(await audit(ledger, out), report);
    if (verdict !== 'some') return;

    const file = join(out, 'advice.json');
    // The bundle still verifies after someone makes an unsafe recommendation.
    // The audit must recompute the decision instead of trusting that bundle.
    report.action = 'any-serial-order';
    writeFileSync(file, pretty(report));
    await assert.rejects(audit(ledger, out), /advice and fresh calculation disagree/);
    report.action = action;
    writeFileSync(file, pretty(report));
    await assert.rejects(audit(Buffer.concat([ledger, Buffer.from(' ')]), out), /ledger changed/);
    writeFileSync(join(out, 'receipt.json'), read('evidence/headroom.receipt.json'));
    await assert.rejects(audit(ledger, out), /wrong branch receipt/);
  }));
}

test('private identifiers stay out of the bundle, including after the ledger changes', () => temporary(async dir => {
  const plan = json('cases/missing.json');
  const privateName = 'UnsharedJobQ71295';
  for (const step of plan.steps) {
    if (step.id === 'Expand') step.id = privateName;
    step.after = step.after.map(id => id === 'Expand' ? privateName : id);
  }
  const input = Buffer.from(pretty(plan));
  const out = join(dir, 'private');
  const result = await advise(input, out);
  assert.equal(result.decision.missing[0], privateName + '.expanded.bytes');
  const receipt = readFileSync(join(out, 'receipt.json'), 'utf8');
  assert.ok(!receipt.includes(privateName));
  assert.ok(!receipt.includes(plan.volumes[0].free));
  assert.ok(!receipt.includes(hash(input)));
  assert.deepEqual(await audit(input, out), result);
  await assert.rejects(advise(input, out), { code:'EEXIST' });
  assert.equal(readFileSync(join(out, 'receipt.json'), 'utf8'), receipt);
}));
