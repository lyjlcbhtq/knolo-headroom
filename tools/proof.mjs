import { join } from 'node:path';
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { checkKnowledgePublishV5, mountKnowledgeImageV5 } from '@knolo/core';
import { agent, cli, hash, json, pretty, principal, put, query, read, ref, root } from './shared.mjs';
import { consult, mountConfig } from './stdio.mjs';
import { contract, decisions } from './image.mjs';

export function checkEvidence(image, bundle, pin, decisionBytes) {
  const publish = checkKnowledgePublishV5(image, {license:'Apache-2.0'});
  assert.equal(publish.ok, true);
  assert.equal(publish.sha256, pin.sha256, 'wrong image');
  assert.equal(publish.stateRoot, pin.stateRoot, 'wrong root');
  assert.deepEqual(bundle.policy, json('pack.policy.json'), 'policy drift');
  assert.equal(bundle.principal,principal);
  assert.equal(bundle.receipt.query,query);
  assert.equal(bundle.receipt.match,'all');
  assert.equal(bundle.receipt.hitCount,1);
  assert.deepEqual(bundle.receipt.caller, {agentId:agent,sessionId:'headroom-demo-v1'});
  assert.equal(bundle.pack.reference,ref);
  assert.equal(bundle.pack.byteSha256,pin.sha256);
  assert.equal(bundle.pack.stateRoot,pin.stateRoot);
  const data = decisions();
  assert.equal(hash(decisionBytes),hash(pretty(data)),'decision replay mismatch');
  const mounted = mountKnowledgeImageV5(image);
  const returned = bundle.receipt.returned;
  assert.equal(returned.length,1);
  const note = mounted.objects.find(o => o.id === returned[0].objectId && o.kind === 'chunk');
  assert.ok(note,'missing receipt target');
  assert.equal(note.meta.docId,'knowledge/09-contract.md');
  assert.equal(returned[0].start,0);
  assert.equal(returned[0].end,note.bytes.length);
  assert.equal(Buffer.from(note.bytes).toString().trim(),contract(data).trim(),'changed engine or inputs');
  return publish;
}

export function verifyCommands(work, bundleFile, imageFile, pin) {
  const receipt = JSON.parse(readFileSync(bundleFile));
  const args = [bundleFile,'--pack',imageFile];
  const verify = JSON.parse(cli(work,['receipt','verify',...args]));
  assert.equal(verify.ok,true);
  assert.equal(verify.decision,'allow');
  assert.equal(verify.integrity,'record-and-replay');
  assert.equal(verify.receiptId,receipt.receipt.receiptId);
  assert.equal(verify.byteSha256,pin.sha256);
  assert.equal(verify.stateRoot,pin.stateRoot);
  const cite = JSON.parse(cli(work,['receipt','cite',...args]));
  assert.equal(cite.version,'knolo-verified-answer-v1');
  assert.equal(cite.pack.reference,ref);
  assert.equal(cite.pack.byteSha256,pin.sha256);
  assert.equal(cite.pack.stateRoot,pin.stateRoot);
  assert.equal(cite.bundleSha256,'sha256-'+hash(readFileSync(bundleFile)));
  return { verify, cite };
}

export async function fresh(dir, image) {
  const config = mountConfig(dir,image.imagePath,image.pin);
  const { hit, path, status, verified } = await consult(dir,config,image.card);
  const bundleFile = join(dir,'headroom.receipt.json');
  const published = JSON.parse(cli(dir,[
    'receipt','export',hit.receiptId,'--config',path,'--pack-ref',ref,'--out',bundleFile
  ]));
  assert.equal(published.ok,true);
  const raw = readFileSync(bundleFile);
  const bundle = JSON.parse(raw);
  checkEvidence(image.bytes,bundle,image.pin,pretty(image.data));
  const {verify,cite} = verifyCommands(dir,bundleFile,image.imagePath,image.pin);
  return {
    'headroom.v5':image.bytes,
    'pin.json':pretty(image.pin),
    'headroom.receipt.json':raw,
    'decisions.json':pretty(image.data),
    '09-contract.md':image.card,
    'publish.json':pretty(image.publish),
    'verify.json':pretty(verify),
    'cite.json':pretty(cite),
    'mcp.json':pretty({
      status,verified,search:{query,receiptId:hit.receiptId,match:bundle.receipt.match,
        count:bundle.receipt.hitCount,objectId:hit.objectId},
      get:{kind:'chunk',path:'knowledge/09-contract.md',matchesContract:true}
    })
  };
}

export function verifyCheckout() {
  const pin = json('evidence/pin.json');
  const bundle = json('evidence/headroom.receipt.json');
  const image = read('evidence/headroom.v5');
  const checked = verifyCommands(root,join(root,'evidence/headroom.receipt.json'),
    join(root,'evidence/headroom.v5'),pin);
  assert.deepEqual(checked.verify,json('evidence/verify.json'));
  assert.deepEqual(checked.cite,json('evidence/cite.json'));
  const report = checkEvidence(image,bundle,pin,read('evidence/decisions.json'));
  assert.deepEqual(report,json('evidence/publish.json'));
  assert.equal(read('evidence/09-contract.md').toString(),contract(decisions()));
  const mcp = json('evidence/mcp.json');
  assert.equal(mcp.search.receiptId,bundle.receipt.receiptId);
  assert.equal(mcp.search.objectId,bundle.receipt.returned[0].objectId);
  assert.equal(mcp.verified.results[0].byteSha256,pin.sha256);
  return checked;
}

// Two orthogonal failures. A changed bundle must fail Knolo replay. A
// changed recommendation must fail our ledger check even if Knolo passes.
export function counterexamples(dir) {
  const pin = json('evidence/pin.json');
  const altered = json('evidence/headroom.receipt.json');
  altered.receipt.query = 'a different query';
  const path = join(dir,'modified.json');
  put(path,pretty(altered));
  const imageFile = join(root,'evidence/headroom.v5');
  for (const op of ['verify','cite']) {
    assert.throws(() => cli(dir,['receipt',op,path,'--pack',imageFile]),
      err => Number.isInteger(err.status) && err.status !== 0 && /digest|validation|query|receipt/i.test(err.stderr || err.stdout));
  }
  const data = json('evidence/decisions.json');
  data.install.verdict = 'all';
  const original = json('evidence/headroom.receipt.json');
  assert.throws(() => checkEvidence(read('evidence/headroom.v5'),original,pin,pretty(data)),/decision replay mismatch/);
}
