# Preflight instructions for an agent

Use this pack when recommending an installation, extraction, export or staging sequence near a storage limit. Do not feed private filenames, drive readings or raw logs into a search. The fixed example uses only the public query `headroom replay contract`. The ledger stays local.

1. Verify the image against [the pin](evidence/pin.json). Run `npm run verify` for the saved evidence and `npm run replay` to check a fresh build and MCP session.
2. Identify independent volumes, available bytes at one instant, explicit reserve requirements, dependencies and physical lifetimes. Use anonymous IDs and the [ledger format](MODEL.md).
3. Run `node tools/check.mjs plan.json`. An unrestricted schedule passes only when `verdict` is `all`.
4. For `some`, give the exact `best.order`. Double-check it by appending every step ID to the command as a separate argument. Require an executor that enforces this order and serialization. Report the first unsafe step of the counterexample.
5. For `none`, explain the bottleneck. For `unknown`, name the missing measurements. Stop on stale input, a malformed ledger or a failed receipt. Never infer permission to remove files from a storage calculation.

## Decisions and privacy

`tools/advise.mjs` accepts a JSON ledger and a new output directory. It never runs a proposed step. For private work choose a local directory outside this checkout. The CLI writes nothing there until the Knolo checks have passed.

| Verdict | Response | Note read via Knolo | Preflight exit |
| --- | --- | --- | --- |
| all | Any legal serial order fits | [Peak before release](knowledge/01-peak.md) | 0 |
| some | Require the complete order in the result | [Schedule witnesses](knowledge/03-order.md) | 1 |
| none | Stop and report the best margin | [Escalation](knowledge/06-act.md) | 1 |
| unknown | Collect the missing byte estimates | [Evidence boundary](knowledge/04-evidence.md) | 2 |

Check `checked` before using the output. A failed check exits 2. The audit exits 0 for any faithfully reproduced report, including a decision to stop. Do not use the audit exit as permission to run a plan.

- **advice.json** is private by default. It includes a byte-level ledger digest, identifiers, volumes, per-step quantities, the relevant guidance and a citation. Retain the original ledger unchanged. Even reformatting changes its digest.
- **receipt.json** is the unmodified Knolo export. The query comes from four fixed phrases. It reveals the decision branch, public reader, session and timing. Neither the input JSON nor its digest enters the search.
- **Audit** reads these two files, the original ledger and the local pin. It checks the query, returned range, identity and policy, verifies and cites the bundle, and compares the whole report to a fresh calculation. This works offline after installation. It assumes a trusted checkout and cannot detect false estimates or concurrent writes on the real machine.

For a minimal independent receipt check, use the verification commands in the [README](README.md) with your report's `receipt.json`. That check covers retrieval only.

## Mount the pack in another host

Run the Node binary with the absolute path to `node_modules/@knolo/mcp/bin/knolo-mcp.mjs`, followed by `--config` and an absolute config filename. Use a writable audit directory outside the repository. Replace the path placeholders below with absolute paths on the host. The read-only agent ID is fixed in the config.

```json
{
  "agentId": "headroom-reader",
  "sessionId": "headroom-demo-v1",
  "auditDir": "/absolute/audit",
  "mounts": [{
    "id": "headroom",
    "path": "/absolute/evidence/headroom.v5",
    "sha256": "ac037767a524c6d689fdd1ac1f8fb16fec77d0221a96606b8212b1d93e41760e",
    "stateRoot": "sha256-a20f678e3e705bcba6e8ffc019fb0b4a0e9985dca98698f294b651a2df4959d8",
    "policyPath": "/absolute/pack.policy.json",
    "agents": ["headroom-reader"],
    "principal": "headroom:reader"
  }]
}
```

Check `knolo_status` and `knolo_verify`, search with `knolo_search`, then use the returned image ID, object ID and state root with `knolo_get`. Try the queries `physical identity hard links`, `schedule witnesses` or `crossed transfers` to retrieve a rule. The [working client](tools/stdio.mjs) demonstrates all four operations.

For a new search, run the installed CLI from the repository and supply your own receipt ID and absolute configuration path. Export into a fresh destination on a filesystem with hard-link support.

```sh
node node_modules/@knolo/cli/bin/knolo.mjs receipt export YOUR_QUERY_ID --config /absolute/config.json --pack-ref lyjlcbhtq/headroom@1.0.0 --out new.receipt.json
node node_modules/@knolo/cli/bin/knolo.mjs receipt verify new.receipt.json --pack evidence/headroom.v5
node node_modules/@knolo/cli/bin/knolo.mjs receipt cite new.receipt.json --pack evidence/headroom.v5
```

The printed citation belongs to this retrieval only. A changed plan always needs a new calculation. Only the four supplied examples match the replay note.
