# K2 · Compiled supervisor

On 2026-12-29 UTC, Z3 5.5.0 discharged 21 counterexample queries
derived from the kernel with the Switchblade grant. This is a separate
result from the [hand-written supervisor model](kernel-proof.md).
It covers selected instructions in the exact image shipped to visitors.
The original eight-kind checkpoint is preserved in the history on `main`.

## Inputs

| Input | SHA-256 |
| --- | --- |
| `public/system/berkos.wasm` | `6c8282b743a2a9d8216d513c698d06a2d1dc34d37339b1e0aea8aa0ab48c5c46` |
| `public/system/machine.js` | `a6b82ecd0ac81348593ef0ece363202154a8df50988249af9d32e5e410793eeb` |
| Flat WAT | `719e9c89a03155de975ba5fca3548ccd4599cef212eef4e6434bad1a2f594f49` |
| Generated SMT-LIB | `70cf631234978180715b3935cff6a9dcb4252ec0031fc54c10533a17f01eeb9a` |

The [translator](../../proofs/compiled-dispatch.mjs) pins the entire
WAT by digest and reads the approved kinds and grants from the host
manifest. A different WAT requires inspection before accepting it.
Used WABT 1.0.42 and Node 26.14.0. WABT validated all fifteen Wasm images.
Compared with the sixteen-kind build, the upper zero-based index
is now 16. The table at 1048596 adds one byte of value 23. The static
runtime cells did not move. The allocator starts at 1049424 and
the observed 784-word allocation returned 1049440 on a fresh boot.

## Reproduce

From the repository root with Node, GNU timeout, shasum, WABT and Z3 available,
run these commands in Bash. The local directory is ignored by Git.

```sh
set -euo pipefail
export CI=1
f=.local/formal
mkdir -p "$f"
for image in public/{system,guest,tools}/*.wasm; do
  timeout -k 2 15 wasm-validate "$image" </dev/null
done
timeout -k 2 8 wasm2wat public/system/berkos.wasm -o "$f/berkos.wat" </dev/null
timeout -k 2 8 node proofs/compiled-dispatch.mjs "$f/berkos.wat" > "$f/dispatch.smt2" </dev/null
shasum -a 256 public/system/berkos.wasm public/system/machine.js "$f/berkos.wat" "$f/dispatch.smt2"
timeout -k 2 25 z3 -T:20 "$f/dispatch.smt2" </dev/null
```

The first result was `sat` for the base assumptions, followed by 12
`unsat` results. A second `sat` established that successful allocation
is possible under the additional assumptions. The allocation counterexample
returned `unsat`. Each of eight additional operations returned `sat` for
a permitted call and `unsat` for a return or state discrepancy.

## What was checked

The translation starts at line 1240 of function 15, after the ABI
descriptor is saved, and ends just before cleanup at 1751. Operands
are 32-bit words. The symbolic array maps aligned byte offsets to
little-endian words. Out-of-range or unaligned arena reads and unsupported
paths produce a distinct failure tag that must be unreachable. One query
per opcode and one for every unsigned opcode above 11 compare the lifted
instructions to the following specification.

The version must equal `0x424b0001`, the caller must be in
`1..0x7fffffff` and its full PID must match the word at its slot.
Failed guards select zero. Root means PID 1.

| Op | Additional guard and first observable outcome |
| --- | --- |
| 1 | Root, approved kind, 1–256 pages and widened total at most 1024. Look up exactly the kind’s table index and approved ceiling byte. |
| 2 | Reach release helper 16. |
| 3 | Root and target above 1. Reach liveness helper 17. |
| 4 | Return 1 exactly when the requested mask is nonempty and every requested bit is granted. |
| 5 | IPC bit granted. Reach delivery helper 18. |
| 6 | Root. Reach scheduling helper 19. |
| 7 | Reach receive helper 20. |
| 8 | Caller other than root. Reach resize helper 21. |
| 9 | Root or self and field below 8. Reach liveness helper 17. |
| 10 | Root and slot below 32. Return that slot’s PID. |
| 11 | Root and header index 2 through 5. Return that header word. |
| 12 and above | Return zero. |

The thirteenth query continues past the table read for opcode 1.
The compiled loop probes two slots per iteration. The translation
unrolls 16 iterations and treats a seventeenth as an error. A separate
specification considers 32 individual candidates in order. It picks
the first free PID no greater than `0x7fffffff`. A failed call returns
zero with no arena writes. A successful call returns that exact PID
and makes eight ordered stores. They write the page charge, ready state,
requested bits intersected with the ceiling, kind, PID, next candidate,
new page total and new live count. No bit above 6 is granted. Subsequent
loads see preceding stores.

## Effects of the compiled operations

The remaining queries follow the six helpers and their returns, starting
from the same calling convention. An independent [specification](../../proofs/kernel-effects.mjs)
describes the expected result and value at an arbitrary aligned word
of the arena. Each path must preserve every unmodified word and stay
within the arena. Unsupported instructions, including runtime traps, cannot
be reached under the assumptions. Loads through the saved slice descriptor
use the supplied base and 784-word extent. The model splits the boot
stores into little-endian halves.

| Op | Successful result and changes |
| --- | --- |
| 0 | With a zero version word, set version, next PID, live count and root slot. Every other word is cleared. A second boot is rejected. |
| 2 | Only root or the same live child can release it. Subtract its pages and one live process, then zero all 24 slot words. |
| 3 | Only root can set a live child to ready or paused. Return its new state. |
| 5 | With IPC, a live destination, nonzero handle and space, append at the circular tail and increment queue length. |
| 6 | Scan in order for a populated, ready slot with mail. Return its PID, advance the cursor and saturate both dispatch counters. |
| 7 | A ready caller with mail consumes its oldest handle. Clear that cell, advance the circular head and decrement length. |
| 8 | A child may reserve 1–256 pages if the new total fits. Replace its charge and update the total, compared with widened arithmetic. |
| 9 | Read the requested field from a live target for root or self. No changes. |

For scheduling the translation checks loop initialization, then generalizes
the offset to any value from 0 to 31. A taken back edge requires an
ineligible slot, unchanged memory, the same base and cursor and exactly
the next offset below 32. Unused locals must be assigned before they can
be read. At offset 31 a miss returns zero. Induction on the remaining
slots gives the first eligible result within 32 probes. This proof uses
the compiled loop body. It makes no timing guarantee for the host.

## Assumptions and limits

- The host allocated 784 words at a four-byte aligned address in
  `1049424..4294964156`. The arena is disjoint from runtime data and
  the initialized 17-byte mask table is intact. The input page
  total is at most 1024. For the allocation query the next PID lies in
  `32..0x80000000` and the live count is 1–32. Counter consistency with
  occupied slots is **not** inferred from those bounds. The query proves
  the exact updates, including the increment, under those assumptions.
- For the effect checks, the 128-byte ABI scratch area ends at or below
  1048576. Release assumes a live child has a charge no greater than
  the total and a live count of at least two. Resize uses the same
  charge bound on the live caller. Send and receive assume a queue
  head below 16 and length at most 16 on the relevant live slot.
  Dispatch assumes a cursor below 32.
- The translation trusts WABT, the translator, the specification and Z3.
  It handles only the pinned kernel. The ABI prologue and cleanup,
  allocation of the arena, host PID
  binding, the compiler and the rest of the system remain outside the
  proof. [The direct port](browser-port.md) records real browser behavior.
