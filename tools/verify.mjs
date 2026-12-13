import { counterexamples, verifyCheckout } from './proof.mjs';
import { temporary } from './shared.mjs';
const { verify, cite } = verifyCheckout();
console.log('Checked ' + verify.receiptId + ' (' + verify.integrity + ')');
console.log('Citation ' + cite.bundleSha256);
console.log('Matching byte pin, state root, query, policy, engine, inputs, decisions and schedules');
await temporary(counterexamples);
console.log('Rejected a changed query with both CLI commands and a false verdict with the planner');
