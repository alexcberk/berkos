# K2 · Supervisor model

The seven SMT-LIB files under `proofs/` model selected rules in
[KERNEL.md](../KERNEL.md). Each check asks for a counterexample with
arbitrary inputs. Z3 reported `unsat` for all eleven checks. Process words
use unsigned 32-bit bit-vectors, arena addresses use 64 bits, and page
accounting has an independent 64-bit sum.

## Reproduce from the repository root

```sh
timeout -k 2 5 z3 -version </dev/null
for name in authority control fifo layout lifetime pages scan; do
    echo "proofs/$name.smt2"
    timeout -k 2 15 z3 -T:12 "proofs/$name.smt2" </dev/null
done
```

Observed on the Mac on 2026-12-29 with the supervisor resize guard
and all seventeen program kinds, including Switchblade. The original
Linux run used Z3 4.8.7.

```text
Z3 version 5.5.0 - 64 bit
proofs/authority.smt2
unsat
proofs/control.smt2
unsat
proofs/fifo.smt2
unsat
unsat
proofs/layout.smt2
unsat
proofs/lifetime.smt2
unsat
unsat
unsat
unsat
proofs/pages.smt2
unsat
proofs/scan.smt2
unsat
```

## What the checks establish

- **Process table, boot, spawn and exit** (`lifetime`). Boot establishes
  the invariant at every slot. Each probe, exit or unchanged step preserves
  it. Slot 1 holds PID 1. Every other live ID matches its index and lies
  below the next candidate. Occupancy must agree with the probed slot.
  Adding a scan offset of 0–31 cannot wrap.
  A probe of 0x7fffffff advances to 0x80000000, where issuance stops
  without wrapping. Exit clears the matching slot. Any absent app ID below
  the frontier stays absent, including across reuse of its index. Probes
  can advance a local candidate. A failed search that discards local
  progress leaves the committed state unchanged.
- **Arena** (`layout`). For offsets 0–23, addresses lie in words 16–783.
  Two addresses coincide exactly when both indices and offsets agree.
  Different PIDs can share an index, so lookup requires full PID equality.
- **Post-boot access** (`control`). With the root slot intact, stale
  callers fail the gate, as do stale targets of exit, state, send and
  inspect. Exit and state cannot affect the root slot. PID 1 cannot use
  resize to acquire a page grant. Non-root callers
  cannot spawn, change state, dispatch, list, meter, exit another process
  or inspect another process. The gate models necessary identity checks
  only. Passing it does not establish call success.
- **Spawn and authorize** (`authority`). The seventeen approved ceilings are
  contract inputs. Only known kinds have a nonzero ceiling. Application
  grants exclude administer and all higher bits. Kinds 10–16 can hold
  only IPC, public read and window bits. Kind 17 can also hold the
  personal read bit. Authorization succeeds
  exactly for nonempty subsets of both requested and approved permissions.
  This assumes the granted mask stays fixed for that lifetime.
- **Send and receive** (`fifo`). Starting empty at head zero, guarded
  append and removal preserve bounds and logical order for arbitrary
  ring contents. Append writes within fields 8–23 without overwriting a
  queued entry. Removal reads the oldest entry and clearing it leaves
  every remaining entry in order. Full sends, empty receives and rejected
  calls must leave the queue unchanged.
- **Dispatch** (`scan`). With the cursor interpreted as the first index
  to probe, offsets 0–31 visit every index exactly once. Assume each call
  scans in order, selects the first eligible slot and advances past it.
  For a continuously ready, nonempty target, selection occurs at or
  before its distance. Each earlier selection strictly decreases that
  distance, so the target is selected within 32 such calls. The host must
  keep calling. There is no elapsed-time or worker execution guarantee.
- **Spawn, resize and exit** (`pages`). Initially all charges are zero.
  Split the exact total into one reservation and all unchanged others.
  Subtracting the old charge leaves exactly the others without underflow.
  Replacing it preserves the sum and both caps. The acceptance condition
  agrees with the widened calculation even for arbitrary 32-bit requests.
  Spawn starts at zero charge, exit releases the full charge, and rejection
  preserves both counters.

## Boundary

These are hand-written transition lemmas. The induction arguments above
compose them assuming serialized calls, the stated initialization and
guards, and unchanged unrelated fields. They cover one instance. They do
not verify Blood source, compilation, Wasm, caller binding, host message
handle ownership, host resources or epoch teardown. The integration owner
must compare the implementation with these assumptions and record real
interactions separately. No runtime result is claimed here.
