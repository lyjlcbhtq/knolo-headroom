import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { build } from './image.mjs';
import { fresh } from './proof.mjs';
import { location, json, put, read, temporary } from './shared.mjs';

// A normal replay never overwrites checked-in evidence. Recording a new
// edition is explicit and requires a new, empty destination.
const args = process.argv.slice(2);
assert.ok(!args.length || (args.length === 1 && args[0] === '--record'), 'unexpected option');
await temporary(async dir => {
  const image = await build(dir);
  const files = await fresh(dir,image);
  if (args[0] === '--record') {
    const target = location('evidence');
    mkdirSync(target);
    for (const [name,data] of Object.entries(files)) put(join(target,name),data);
  } else {
    assert.deepEqual(image.pin,json('evidence/pin.json'));
    assert.equal(Buffer.compare(image.bytes,read('evidence/headroom.v5')),0,'image is not reproducible');
    assert.deepEqual(image.data,json('evidence/decisions.json'));
  }
  console.log('Knolo V5 image, ' + image.publish.chunks + ' notes, ' + image.bytes.length + ' bytes');
  console.log('SHA256 ' + image.pin.sha256);
  console.log('Root   ' + image.pin.stateRoot);
  console.log('MCP status, verify, search and get passed');
  console.log('Fresh receipt ' + JSON.parse(files['verify.json']).receiptId + ' verified and cited');
});
