# How to review Headroom

## Without installing anything

Download the repository and open [index.html](index.html) in a recent browser. Use Node.js 22 or newer to run `npm test` before installing dependencies. That suite exercises the dependency-free planner and CLI.

1. In **Model install**, compare the two orders. With 14 GiB free and a 2 GiB reserve the stage has a 12 GiB budget. Indexing early leaves 9 GiB allocated before a 7 GiB expansion. The other order expands first and peaks at 11 GiB. Inspect the byte table to see the release events.
2. Enable **Index after publish** and see one legal order survive. Lower available space until the reserve cannot be maintained. Reset.
3. In **Crossed copies**, switch between drives. The optimal peaks computed separately would fit, but the two transfers require incompatible orders.
4. In **One byte over**, compare the two byte counts. Use **Unknown size** to see a missing field block approval.
5. Open **Try a JSON plan**, introduce a bad predecessor, check the error, then load the example. Inspect **Knolo receipt**. The receipt covers the saved retrieval, even when the current editor contents change.

[Desktop with a shortfall](viewer/peak.jpg) · [Desktop with a fitting order](viewer/safe.jpg) · [Narrow screen](viewer/mobile.jpg)

## With the pinned packages

Run `npm ci --ignore-scripts` once. Use a temporary directory on a local filesystem that supports hard links. The subsequent checks run locally without an API key.

| Command | What must hold |
| --- | --- |
| `npm test` | Compare both witnesses, schedule counts, margins and volume peaks against exhaustive enumeration on 160 small generated DAGs, plus boundary, schema and CLI tests. |
| `npm run verify` | Verify and cite the saved bundle. Check the pin and policy, replay the four reference plans, then reject a changed query and an unsafe recommendation. |
| `npm run replay` | Rebuild the image from its notes and compare the bytes. Start the actual MCP server over stdio, inspect, verify, search, read, export and check a fresh receipt. |
| `npm run advice-test` | Exercise all four decisions against the real server. Reject a swapped receipt, a changed ledger and an edited recommendation. Confirm that private IDs stay out of the export and an existing folder is preserved. |
| `node tools/render.mjs --check` | Compare the downloadable viewer byte for byte with its current HTML, styles, code, cases and receipt values. |

`npm run validate` runs every row, sequentially. Fresh search receipts include timestamps. The reproducible artifact is the image, whose pinned digest is in the [README](README.md).
