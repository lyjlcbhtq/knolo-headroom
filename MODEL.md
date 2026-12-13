# A serial storage model

## Input

Use an object with exactly three keys. See [the small example](cases/exact.json).

- `version` is the number 1.
- `volumes` contains 1–6 separate physical allocation pools. Each has an `id`, initial `free` bytes and a `reserve` that must remain available. Multiple paths sharing one quota or disk must use one pool.
- `steps` contains 1–16 atomic serial steps. A step has an `id`, a list of predecessor IDs in `after`, an array of allocations in `write` and an array of extent IDs in `release`. A write has an `id`, a `volume` and `bytes`. Use at most 64 writes per step and 96 total.

Each ID starts with an ASCII letter and has at most 40 characters consisting of letters, digits, underscores or hyphens. Step names, volume names and extent names each form their own namespace. Byte values are canonical unsigned decimal strings of at most 25 digits. Use `null` when unknown. Numeric JSON literals are rejected to avoid loss of precision. There is no implicit conversion between decimal GB and binary GiB.

Only new physical extents appear in the ledger. Existing allocations are already reflected in the starting free space. Do not claim a release of an existing file as free capacity. A written extent remains allocated until its sole release. A release is legal only in its creating step or a transitive successor. A same-step temporary still contributes to that step's peak. No ordering is inferred from input array order.

## Why the computation is exact

Take any completed set S that contains every predecessor of its members. For volume v, let L(S,v) be the sum of writes in S minus the releases in S. Each release refers to one known extent, so L is independent of the order used to reach S.

A step i is enabled if it is outside S and every predecessor is in S. Before it releases anything, v holds L(S,v) + W(i,v) new bytes. The margin on this edge is the smallest of the per-volume budgets minus these occupancies. The empty plan starts with the smallest budget, including any deficit present before the first event.

The best margin to reach S with i added is the maximum over predecessor choices of the smaller of the preceding best margin and this edge's margin. Keeping one predecessor that attains the maximum gives an explicit order. Replacing maximum with minimum yields the worst witness. Every prefix reaching a given S has identical future options, so the recurrence discards no potentially better completion. Count all legal prefixes separately, and count safe prefixes only across edges with nonnegative margins. This distinguishes no, some and all orders. Exact equality passes.

Time is O(V n 2^n) and memory is O(V 2^n) for V volumes and n steps. A 16-step plan has at most 65,536 subsets and 16! legal orders, within the exact integer range of a JavaScript Number. Byte values and signed margins stay in BigInt. Independent per-volume minimum peaks are diagnostics and can require mutually incompatible schedules. The [crossed fixture](cases/crossed.json) demonstrates this.

## Limits

The plan assumes serialized, atomic steps with all allocations visible before their releases. It cannot guarantee that a parallel executor, a drive with a changing quota or another writer will honor that model. Use upper bounds for allocation granularity, temporary replicas, filesystem overhead and compression uncertainty. Treat hard links as a single extent until the last link and open handle are gone. Uncertain reclamation should remain allocated.

Later entries of a failing trace are counterfactual. The first breach says where the attempted order must stop. A negative best margin is the worst shortage in the best joint order, measured in bytes. It does not specify a unique storage purchase, a safe cleanup or a minimum total expansion across volumes.
