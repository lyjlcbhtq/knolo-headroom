import assert from 'node:assert/strict';
import { mkdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { mountKnowledgeImageV5 } from '@knolo/core';
import { analyze, checkOrder } from '../src/planner.mjs';
import { agent, cli, hash, json, location, pretty, principal, put, read, ref, temporary } from './shared.mjs';
import { checkEvidence, verifyCommands } from './proof.mjs';
import { consult, mountConfig } from './stdio.mjs';

// No user-provided text goes into a search. Only the branch is observable
// in the receipt. The exact, potentially private ledger stays with the caller.
const routes = {
  all:     ['any-serial-order', '01-peak',     'peak storage release'],
  some:    ['require-order',    '03-order',    'schedule witnesses shared'],
  none:    ['stop',             '06-act',      'agent decision escalation'],
  unknown: ['measure',          '04-evidence', 'evidence boundary preflight']
};
const imagePath = location('evidence/headroom.v5');

function prepare(ledger) {
  const pin = json('evidence/pin.json');
  const image = read('evidence/headroom.v5');
  // The immutable contract in the image binds the engine bytes. Check that
  // boundary before calculating anything about the new ledger.
  checkEvidence(image, json('evidence/headroom.receipt.json'), pin, read('evidence/decisions.json'));
  const plan = JSON.parse(ledger);
  const decision = analyze(plan);
  if (decision.best) {
    for (const witness of [decision.best, decision.worst]) {
      assert.deepEqual(checkOrder(plan, witness.order), witness);
    }
  }
  const [action, note, query] = routes[decision.verdict];
  const source = 'knowledge/' + note + '.md';
  const chunk = mountKnowledgeImageV5(image).objects.find(o => o.kind === 'chunk' && o.meta.docId === source);
  assert.ok(chunk, 'guidance missing in pin');
  const text = Buffer.from(chunk.bytes).toString('utf8').trim();
  assert.equal(text, read(source).toString('utf8').trim(), 'guidance differs from pin');
  const report = {
    format: 'headroom-advice-v1',
    ledgerSha256: hash(ledger),
    engineSha256: hash(read('src/planner.mjs')),
    action,
    decision,
    guidance: { source, text, query, objectId:chunk.id }
  };
  return { pin, report, length:chunk.bytes.length };
}

function check(dir, raw, { pin, report, length }) {
  const bundle = JSON.parse(raw);
  const { receipt } = bundle;
  assert.equal(bundle.principal, principal);
  assert.deepEqual(bundle.policy, json('pack.policy.json'));
  assert.equal(bundle.pack.reference, ref);
  assert.equal(receipt.query, report.guidance.query, 'wrong branch receipt');
  assert.equal(receipt.imageId, 'headroom');
  assert.equal(receipt.match, 'all');
  assert.equal(receipt.hitCount, 1);
  assert.deepEqual(receipt.caller, { agentId:agent, sessionId:'headroom-demo-v1' });
  assert.deepEqual(receipt.returned, [{ objectId:report.guidance.objectId, start:0, end:length }]);
  const target = join(dir, 'check.json');
  put(target, raw);
  const { verify, cite } = verifyCommands(dir, target, imagePath, pin);
  return { ...report, receiptId: verify.receiptId, citation:cite };
}

export async function advise(ledger, destination) {
  const prepared = prepare(ledger);
  return temporary(async dir => {
    const config = mountConfig(dir, imagePath, prepared.pin);
    const { query, text } = prepared.report.guidance;
    const { hit, path } = await consult(dir, config, text, query);
    const bundle = join(dir, 'export.json');
    const result = JSON.parse(cli(dir, [
      'receipt', 'export', hit.receiptId, '--config', path, '--pack-ref', ref, '--out', bundle
    ]));
    assert.equal(result.ok, true);
    const raw = readFileSync(bundle);
    const checked = check(dir, raw, prepared);
    assert.equal(checked.receiptId, hit.receiptId);
    // Write only to a new directory. Write the report last, after verifying
    // the portable receipt and matching its full chunk to the selected rule.
    mkdirSync(destination);
    put(join(destination, 'receipt.json'), raw);
    put(join(destination, 'advice.json'), pretty(checked));
    return checked;
  });
}

export async function audit(ledger, directory) {
  const prepared = prepare(ledger);
  const supplied = JSON.parse(readFileSync(join(directory, 'advice.json'), 'utf8'));
  assert.equal(supplied.ledgerSha256, prepared.report.ledgerSha256, 'ledger changed');
  const raw = readFileSync(join(directory, 'receipt.json'));
  const expected = await temporary(dir => check(dir, raw, prepared));
  assert.deepEqual(supplied, expected, 'advice and fresh calculation disagree');
  return expected;
}
