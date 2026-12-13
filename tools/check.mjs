#!/usr/bin/env node
// Read only a named JSON ledger or stdin. Never enumerate local storage.
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { analyze, checkOrder } from '../src/planner.mjs';

async function input(arg) {
  if (!arg) return readFile(new URL('../cases/install.json', import.meta.url), 'utf8');
  if (arg !== '-') return readFile(resolve(arg), 'utf8');
  const chunks = [];
  for await (const chunk of process.stdin) chunks.push(chunk);
  return Buffer.concat(chunks).toString('utf8');
}

try {
  const [file, ...order] = process.argv.slice(2);
  const plan = JSON.parse(await input(file));
  const report = order.length ? checkOrder(plan, order) : analyze(plan);
  process.stdout.write(JSON.stringify(report, null, 2) + '\n');
  // A caller must explicitly adopt a safe order before a conditional plan passes.
  process.exitCode = order.length ? (report.firstBreach ? 1 : 0)
    : report.verdict === 'all' ? 0 : report.verdict === 'unknown' ? 2 : 1;
} catch (error) {
  console.error(JSON.stringify({ error: error.message }));
  process.exitCode = 2;
}
