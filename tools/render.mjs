import { readFileSync, writeFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { cases, json, location, read } from './shared.mjs';
const source = name => read(name).toString('utf8');
const cite = json('evidence/cite.json');
const report = json('evidence/verify.json');
const examples = Object.fromEntries(cases.map(name => [name,json('cases/'+name+'.json')]));
const proof = {
  'Receipt ID':report.receiptId,
  'V5 SHA-256':report.byteSha256,
  'State root':report.stateRoot,
  'Bundle digest':cite.bundleSha256
};
const script = [
  "'use strict';", '(() => {',
  source('src/planner.mjs').replace(/^export function /gm,'function '),
  'const examples = '+JSON.stringify(examples)+';',
  'const proof = '+JSON.stringify(proof)+';',
  source('viewer/ui.js'),
  '})();'
].join('\n');
assert.ok(!script.includes('</script>'));
const html = source('viewer/shell.html')
  .replace('/* stylesheet */',() => source('viewer/screen.css'))
  .replace('/* application */',() => script);
const out = location('index.html');
if (process.argv.includes('--check')) {
  assert.equal(readFileSync(out,'utf8')===html,true,'rebuild the offline viewer');
} else {
  writeFileSync(out,html);
}
console.log('Offline viewer · '+Buffer.byteLength(html)+' bytes');
