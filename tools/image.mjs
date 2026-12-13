import assert from 'node:assert/strict';
import { mkdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  migrateV4ToV5, mountKnowledgeImageV5, createKnowledgeImageV5,
  verifyKnowledgeImageV5, checkKnowledgePublishV5
} from '@knolo/core';
import { analyze, checkOrder } from '../src/planner.mjs';
import { cases, cli, hash, json, notes, pretty, put, read } from './shared.mjs';

export function decisions() {
  const data = {};
  for (const name of cases) {
    const plan = json('cases/' + name + '.json');
    const decision = analyze(plan);
    for (const key of ['best', 'worst']) {
      if (decision[key]) assert.deepEqual(checkOrder(plan, decision[key].order), decision[key]);
    }
    data[name] = decision;
  }
  return data;
}

// The receipt binds this note to the image. The hashes then bind the separate
// executable and synthetic evidence to the note. These are different checks.
export function contract(data) {
  const files = ['src/planner.mjs', ...cases.map(n => 'cases/' + n + '.json')];
  return [
    '# Headroom replay contract',
    'Read obligations 01 to 08. Reject changed inputs before using a verdict.',
    'Recompute all four decisions and check both complete order witnesses.',
    'Use exact bytes. Ask for missing data. This is a serial preflight only.',
    'SHA256 of UTF-8 files with LF line endings',
    ...files.map(f => hash(read(f)) + '  ' + f),
    hash(pretty(data)) + '  evidence/decisions.json',
    ''
  ].join('\n');
}

export async function build(dir) {
  const data = decisions();
  const card = contract(data);
  const source = join(dir, 'knowledge');
  mkdirSync(source);
  put(join(dir, 'knolo.config.json'), read('knolo.config.json'));
  const entries = notes.map(n => [n+'.md', read('knowledge/'+n+'.md').toString()]);
  entries.push(['09-contract.md', card]);
  for (const [file,text] of entries) put(join(source,file),text);
  const log = cli(dir, ['build']);
  const stage = new Uint8Array(readFileSync(join(dir,'stage.knolo')));
  const { image } = await migrateV4ToV5(stage);
  const v5 = mountKnowledgeImageV5(image);
  // Retain migrated sources and their chunk references, discard transient
  // compiler metadata, and attach the public reader policy to the final V5.
  const objects = v5.objects.filter(o => o.kind === 'source' || o.kind === 'chunk')
    .map(({kind,bytes,meta,id}) => ({kind,bytes,meta,id}));
  const chunks = objects.filter(o => o.kind === 'chunk');
  assert.equal(chunks.length, entries.length, 'each short note must stay in one chunk');
  for (const [file,text] of entries) {
    const item = chunks.find(o => o.meta.docId === 'knowledge/' + file);
    assert.ok(item, 'missing source ' + file);
    assert.equal(Buffer.from(item.bytes).toString().trim(),text.trim(), 'lossy note ' + file);
  }
  const policy = json('pack.policy.json');
  const result = createKnowledgeImageV5({objects, policy, actor:'headroom-publisher'});
  const bytes = result.bytes;
  const verification = verifyKnowledgeImageV5(bytes);
  const publish = checkKnowledgePublishV5(bytes, { license:'Apache-2.0' });
  assert.ok(publish.ok && publish.findings.length === 0, pretty(publish));
  const pin = {sha256:hash(bytes), stateRoot:verification.stateRoot};
  assert.equal(publish.sha256, pin.sha256);
  assert.equal(publish.stateRoot, pin.stateRoot);
  const imagePath = join(dir,'headroom.v5');
  put(imagePath,bytes);
  return { data, card, bytes, pin, publish, imagePath, log };
}
