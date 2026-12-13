import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { createInterface } from 'node:readline';
import { join } from 'node:path';
import assert from 'node:assert/strict';
import { agent, location, principal, put, pretty, query } from './shared.mjs';

export function mountConfig(dir, imagePath, pin) {
  return {
    agentId:agent, sessionId:'headroom-demo-v1', auditDir:join(dir,'audit'),
    mounts:[{
      id:'headroom', path:imagePath, sha256:pin.sha256, stateRoot:pin.stateRoot,
      policyPath:location('pack.policy.json'), agents:[agent], principal
    }]
  };
}

// A single outstanding JSON-RPC request at a time. All four calls use the
// published MCP server over local stdio, with no mock or network transport.
export async function consult(dir, config, card, text = query) {
  const path = join(dir,'mcp.json');
  put(path,pretty(config));
  const child = spawn(process.execPath, [
    location('node_modules/@knolo/mcp/bin/knolo-mcp.mjs'), '--config', path
  ], {cwd:dir, windowsHide:true, stdio:['pipe','pipe','pipe']});
  const exit = once(child,'close');
  const timer = setTimeout(() => child.kill(), 16000);
  let diagnostic = '';
  child.stderr.setEncoding('utf8').on('data', chunk => { diagnostic = (diagnostic + chunk).slice(-1000); });
  const lines = createInterface({ input:child.stdout, crlfDelay:Infinity })[Symbol.asyncIterator]();
  let counter = 0;
  function send(packet) {
    child.stdin.write(JSON.stringify({jsonrpc:'2.0', ...packet}) + '\n');
  }
  async function call(method, params) {
    const id = ++counter;
    send({method, params, id});
    for (;;) {
      const {value,done} = await lines.next();
      if (done) throw new Error('MCP exited before ' + method + ': ' + diagnostic);
      const packet = JSON.parse(value);
      if (packet.id !== id) continue;
      if (packet.error) throw new Error(JSON.stringify(packet.error));
      return packet.result;
    }
  }
  async function tool(name, args = {}) {
    const result = await call('tools/call',{name,arguments:args});
    const text = result.content?.find(c => c.type === 'text')?.text;
    if (result.isError) throw new Error(name + ': ' + text);
    return result.structuredContent ?? JSON.parse(text);
  }
  try {
    await call('initialize',{ protocolVersion:'2025-11-25', capabilities:{},
      clientInfo:{name:'headroom-replay',version:'1.0.0'} });
    send({method:'notifications/initialized'});
    const exposed = (await call('tools/list',{})).tools.map(t => t.name);
    for (const name of ['knolo_status','knolo_verify','knolo_search','knolo_get']) {
      assert.ok(exposed.includes(name),name);
    }
    const status = await tool('knolo_status');
    const verified = await tool('knolo_verify',{imageId:'headroom'});
    assert.equal(status.mounts.length,1);
    assert.equal(status.mounts[0].status,'ready');
    assert.equal(status.mounts[0].source,'local');
    assert.equal(verified.results[0].valid,true);
    assert.equal(verified.results[0].byteSha256,config.mounts[0].sha256);
    const result = await tool('knolo_search',{query:text,imageIds:['headroom'],limit:1});
    const hit = result.hits?.[0];
    assert.ok(hit && hit.imageId === 'headroom',JSON.stringify(result).slice(0,700));
    assert.equal(hit.stateRoot,config.mounts[0].stateRoot);
    const got = await tool('knolo_get',{imageId:hit.imageId,objectId:hit.objectId,stateRoot:hit.stateRoot});
    assert.equal(got.objectId,hit.objectId);
    assert.equal(got.kind,'chunk');
    assert.equal(got.content.trim(),card.trim(),'MCP returned a different knowledge note');
    assert.equal(result.receipts[0].match,'all');
    assert.equal(hit.receiptId,result.receipts[0].receiptId);
    return { path, result, status, verified, hit };
  } finally {
    child.stdin.end();
    try { await exit; } finally { clearTimeout(timer); }
  }
}
