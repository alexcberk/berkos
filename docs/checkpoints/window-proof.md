# Desktop window policy

Z3 found no counterexample in 13 checks of four hand-written models of
[desktop.blood](../../programs/desktop/desktop.blood) at `d9b3f01`
(Git blob `cc2e4a55669f8ca42284f2e09f2ec00974f1845d`). Line numbers below
refer to that version. Each query negates a claim over arbitrary unsigned
bit-vectors under the stated hypotheses. Words are 32 bits. Slice indices
and independent arithmetic checks use 64 bits.

## Geometry

[window-geometry.smt2](../../proofs/window-geometry.smt2) checks one axis
at a time with minimum 336 or 242. A fitted axis has extent at least the
smaller of the minimum and the display size. Its origin plus extent fits
the display even when added in 64 bits. The six queries, in order, cover
the following rules.

1. **Fit, lines 40–45.** For any input words and display size 1–32768,
   the new extent fits before subtraction. Fit produces a fitted axis
   and leaves already fitted values unchanged.
2. **New and reflow, lines 47–55 and 85–97.** The first fit makes centering safe. The cascade
   product is at most 72. Both multiplication and addition agree with
   widened arithmetic. The second fit bounds the result. The index can be
   any word, covering the count on creation and the supplied index on reflow.
3. **Move and resize, lines 99–110.** Starting fitted, move preserves
   extent. Resize can subtract the origin safely and preserves that
   origin even when fit enforces the minimum. Both results fit. The
   source rejects both operations in compact mode or when zoomed.
4. **Tile width, lines 137–145.** The split subtraction is safe. Both
   tiles fit and touch their respective outer edges. At widths of 672
   or more they partition the display at floor(width / 2). Below 672
   the minimum forces overlap, so disjoint tiling would be a false claim.
5. **Tile height and full-axis reads.** Origin zero and the entire
   display extent are fitted and unchanged by fit.
6. **Display and read, lines 62–74 and 129–136.** For nonzero dimensions,
   display caps each at 32768. Any nonzero mode selects compact. Compact
   display preserves saved coordinates even if they now fall outside the
   display. Normal display refits every occupied slot, including zoomed
   ones. Read returns full bounds in either compact or zoom mode and the
   saved rectangle otherwise. A normal refit can change the rectangle
   later restored by unzoom. New still fits to the current display in
   compact mode. Tile requires normal mode and clears zoom.

The last query models a display followed by a read of an occupied slot.
For intervening calls, compose the fit results above with the source
branches that leave coordinates unchanged. Switching zoom alone changes
no saved coordinate. The display branch rejects either zero dimension
before writing. The model assumes these branches and guards.

## Ownership and reuse

[window-binding.smt2](../../proofs/window-binding.smt2) follows lines
6–9, 61, 83–97, 119–136. The first check bounds every field in words
8–263 and characterizes aliasing by equal PID residues modulo 32 and
equal fields. Loop indices 0–31 map to themselves. The second projects
creation and release onto any slot. Starting empty, every nonzero owner
is at least 2 and maps back to its slot. A different PID cannot overwrite
an occupied slot or pass its lookup. Matching release clears ownership.
Readiness stands for valid length and initialized dimensions. Lookup
models the identity gate for operations 2–8, 11 and 12, before additional
mode and field checks. Display, active and group hide are global.

The third check gives the **exact exception to stale PID rejection**.
Once absent, an old ID fails lookup even after its slot is reused. It can
return in one step exactly when the arena is ready, its slot is empty
and the host issues new for that same ID. Thus absence persists by
induction only if retired IDs are never submitted to new. The desktop
also cannot detect a dead process whose window was never released.
Require unique lifetime IDs within a supervisor epoch, trusted creation
for live processes only, synchronized release on exit and isolation
between epochs. See [KERNEL.md](../KERNEL.md) and the
[supervisor model](kernel-proof.md). The desktop does no supervisor
lookup or caller authentication itself.

## Ordering and active selection

[window-order.smt2](../../proofs/window-order.smt2) models successful
new, focus, minimize, zoom, release, group hide and tile (lines 26–38,
76–81, 85–98 and 111–145). Other operations preserve these fields.
The invariant equates the count with occupancy, assigns positive distinct
ranks through the count to occupied slots and zero to free slots, and
keeps hidden and zoom flags binary and clear in free slots. It holds in
the zero arena. The model uses rank as the occupancy indicator. Creation
and release change the owner in lockstep with that indicator by inspection
of the writes. New relies on the cleared flags left by initialization or
release.

1. Split occupancy into the target and at most 31 others. Count changes
   stay in 0–32 without wrapping. The target and any other slot retain
   valid ranks and flags. Decrements above the old rank are safe and
   preserve other slots' occupancy. Zoom toggles without underflow.
2. Compare the target and two arbitrary other slots. Positive ranks stay
   distinct and other slots keep their relative order. New and raise
   yield a visible strict maximum, including a raise already at the top.
   Focus, zoom and tile all raise. Minimize and group hide retain ranks
   and hide their targets. By counting, N distinct positive ranks bounded
   by N fill 1 through N. This last inference is ordinary finite counting.

[window-front.smt2](../../proofs/window-front.smt2) checks the empty
prefix and one scan step (lines 13–24, 75). A nonempty winner carries
an eligible witness from the visited prefix. Its rank dominates any
previously eligible rank and the new eligible rank. Zero persists exactly
while no eligible slot has appeared. Induction over the 32 visits gives
the unique highest non-minimized owner or zero. This includes zero after
group hide. Compact and zoom do not filter eligibility.

## Verification record

From the repository root run `z3 -version`, then use
`timeout -k 2 34 z3 -T:31 -t:23000 proofs/window-geometry.smt2 </dev/null`
and repeat for each file. Rechecked on the Mac on 2026-12-28 with
the identity guard on reflow. One combined run hit the previous 12-second
deadline during geometry. Running that file on its own with the deadline
above completed all six queries in 9.81 seconds. Only complete results
count toward this checkpoint.

```text
Z3 version 5.5.0 - 64 bit
proofs/window-binding.smt2
unsat
unsat
unsat
proofs/window-front.smt2
unsat
unsat
proofs/window-geometry.smt2
unsat
unsat
unsat
unsat
unsat
unsat
proofs/window-order.smt2
unsat
unsat
```

These are local transition lemmas. Their composition assumes serialized
calls, a zeroed 264-word arena, the source's loop coverage and guards,
unchanged unrelated fields and no external writes. The translation and
induction arguments are manual. This checkpoint does not verify Blood
execution, compiler or Wasm semantics, host lifecycle enforcement,
rendering, input handling or end-to-end behavior. No runtime checks ran.
