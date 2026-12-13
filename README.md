# Headroom

**Can you install a 7 GiB model on a machine with 14 GiB free?** In the example below, two legal orders work. A third needs 16 GiB on the staging drive. Delaying one step brings the peak down to 11 GiB, keeps the 2 GiB reserve and leaves the same files behind.

Headroom is a local storage preflight for agents. A Knolo knowledge image carries the rules and a fingerprint of the executable examples. A small exact solver finds a complete order for all volumes, or shows why to stop. Nothing scans your machine, executes the plan or deletes your files.

[Try the interactive demo](https://lyjlcbhtq.github.io/knolo-headroom/) or open [index.html](index.html) offline. Switch from **Worst order** to **Best order**, then enable **Index after publish**. The slider explores different budgets. No install or account required.

![An early index leaves 16 GiB on the staging drive at expansion, four over budget](viewer/peak.jpg)

[Review checklist and tests](TESTING.md)

## Try the CLI

Use Node.js 22 or newer. The planner has no dependencies.

```sh
node tools/check.mjs cases/install.json Fetch Expand Publish Index Tidy
node tools/check.mjs cases/crossed.json
```

The second command deliberately exits 1. Two drives can each fit a transfer in isolation, yet no single order fits both. Give the CLI a JSON plan or pipe it to `node tools/check.mjs -`. Without a supplied order, exit 0 requires **every** legal order to fit. With an order, exit 0 certifies that serial order for the stated inputs. Exit 1 means blocked, and 2 means missing or invalid evidence.

| Case | Question | Result on the pinned inputs |
| --- | --- | --- |
| [Model install](cases/install.json) | Does indexing before expansion fit? | Two of three orders fit. The unsafe order exceeds the stage budget by 4 GiB. |
| [Crossed copies](cases/crossed.json) | Can separate drive optima be combined? | Neither order fits. The second transfer runs out of scratch space. |
| [Exact fit](cases/exact.json) | Does the reserve allow equality? | Yes. Add one byte in the viewer and it fails. |
| [Missing estimate](cases/missing.json) | Can we assume a missing byte count is zero? | The planner names the missing field and withholds a verdict. |

[Best-order screenshot](viewer/safe.jpg) · [Phone](viewer/mobile.jpg) · [Model and proof](MODEL.md) · [Agent handoff](AGENT.md)

## Give your agent an auditable recommendation

After `npm ci --ignore-scripts`, try these commands **separately**. Choose a new output directory for each run.

```sh
node tools/advise.mjs cases/install.json headroom-report
node tools/advise.mjs --audit cases/install.json headroom-report
```

The first command writes a recommendation and a portable Knolo receipt. It exits 1 because a free choice of order is unsafe. The second exits 0 if it reproduces that decision, including the restriction on the order. Replace `cases/install.json` with your own [ledger](MODEL.md) or pass `-` for stdin.

The local agent selects the relevant rule from the image for each outcome. It checks the complete returned text, exports the receipt and verifies the citation. The auditor recomputes the plan from the original input bytes. A genuine receipt paired with a false recommendation fails that check. Keep personal reports outside the repository. [Review the four paths and privacy boundary](AGENT.md#decisions-and-privacy).

## Verify the published example

```sh
npm ci --ignore-scripts
npm run validate
```

The install uses npm. Everything after installation runs locally, including the real MCP server over stdio. The suite checks the four examples and 160 small generated dependency graphs against an independent enumerator. It also exercises an altered query and an incorrect recommendation.

| Artifact | Pinned value |
| --- | --- |
| [Image](evidence/headroom.v5) | 25,247 bytes, nine chunks |
| SHA-256 | `ac037767a524c6d689fdd1ac1f8fb16fec77d0221a96606b8212b1d93e41760e` |
| State root | `sha256-a20f678e3e705bcba6e8ffc019fb0b4a0e9985dca98698f294b651a2df4959d8` |
| [Query receipt](evidence/headroom.receipt.json) | `qr_377f5b027bbd4315922d165b` |
| [Verification](evidence/verify.json) | `record-and-replay`, `allow` |
| [Citation](evidence/cite.json) | `sha256-3332e1d62ef40911f4fc00f68c0027c19c08e9af627890316010c629226aa86d` |

Check the untouched portable bundle directly with the installed Knolo CLI.

```sh
node node_modules/@knolo/cli/bin/knolo.mjs receipt verify evidence/headroom.receipt.json --pack evidence/headroom.v5
node node_modules/@knolo/cli/bin/knolo.mjs receipt cite evidence/headroom.receipt.json --pack evidence/headroom.v5
```

**What the evidence means.** Knolo verifies the image and the retrieval. The [retrieved note](evidence/09-contract.md) commits to the engine, four input ledgers and the [computed decisions](evidence/decisions.json) by SHA-256. A separate check replays those decisions and complete schedules. Changing the ledger alone leaves the historical retrieval intact but fails the application check. Neither check establishes how many bytes are free on a real machine.

`npm run replay` builds a fresh V4 pack with `knolo build`, migrates the nine source/chunk pairs to V5, adds the public reader policy and runs the [publish checks](evidence/publish.json). It mounts the result with `@knolo/mcp`, calls all four [read-only tools](evidence/mcp.json) and performs receipt export, verify and cite. It requires a byte-identical image. Fresh receipt IDs, timestamps, durations and citation digests can differ. The reference `lyjlcbhtq/headroom@1.0.0` is a local citation label, with no registry dependency.

[Knolo Open-Source Challenge, lane 3](https://github.com/HiveForensics-AI/knolo-core/issues/294) · [Apache-2.0](LICENSE) · [AI and license disclosure](LICENSE-NOTICE.md)

OpenAI Codex agents produced and tested this original submission. The knowledge examples are synthetic. The workflow follows the upstream [mount](https://github.com/HiveForensics-AI/knolo-core/blob/main/docs/guides/pack-share-mount.md), [portable receipt](https://github.com/HiveForensics-AI/knolo-core/blob/main/docs/guides/receipt-bundle.md) and [verified answer](https://github.com/HiveForensics-AI/knolo-core/blob/main/docs/guides/verified-answer.md) guides.
