#!/usr/bin/env node
import { readFileSync } from 'node:fs';
import { advise, audit } from './advice.mjs';

try {
  const args = process.argv.slice(2);
  const verify = args[0] === '--audit';
  if (verify) args.shift();
  if (args.length !== 2) throw new Error('Usage: node tools/advise.mjs [--audit] <ledger.json | -> <folder>');
  const input = readFileSync(args[0] === '-' ? 0 : args[0]);
  const report = await (verify ? audit : advise)(input, args[1]);
  const { decision, action, receiptId, guidance } = report;
  const summary = { checked:true, action, verdict:decision.verdict, receiptId, source:guidance.source };
  if (action === 'require-order') summary.order = decision.best.order;
  if (action === 'stop') summary.bestMarginBytes = decision.best.margin;
  if (action === 'measure') summary.missing = decision.missing;
  console.log(JSON.stringify(summary, null, 2));
  // A successful audit means the advice was faithfully reproduced. A
  // successful preflight additionally requires unrestricted serial safety.
  if (!verify && decision.verdict !== 'all') process.exitCode = decision.verdict === 'unknown' ? 2 : 1;
} catch (error) {
  console.error(JSON.stringify({ checked:false, error:error.message }));
  process.exitCode = 2;
}
