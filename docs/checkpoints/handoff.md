# SkyLine illustration

This is a teaching model for a portfolio article. Two invented sequences
show why it matters to establish the second link before releasing the
first one. The numbers describe positions on a drawing. No aircraft
measurements, actual coverage areas or operational parameters are used.

The Collection worker loads [a Blood program](../../programs/handoff/main.blood)
on the first request and passes its own three-word arena to `handoff_step`.
Operation 0 resets position, first contact and link state. Operation 1
advances to the next sample and holds at 100. The worker returns a copy
of 101 tags so that dragging in either direction needs no further
messages. Bit 0 means North connected, bit 1 South connected and bit 2
South in control. The initial control station is North.

On 2026-12-28 the ARM64 build of Blood 0.0.25 emitted the module for
`wasm32-unknown-unknown`. Source blob `644ceb534e80385d958060c5708c42233d6fe0f5`.
Both machines reported SHA-256
`e1694f76ad54194f38349e7d3db725921e17b5a32f01438bfba4627fac4507ed`.

## Model

Run `z3 -T:8 proofs/handoff.smt2` from the repository root. Z3 5.5.0
reported three `unsat` results on the Mac. The first establishes the
initial state for every delay input. The second establishes that one step
preserves the time range, the expected phase at that time and an active
link to the controlling station. Only the final sample can repeat. The
third checks that both links exist immediately before and after any change
in control, and that the preceding controller is still connected after
each step. Induction requires an initial reset, a fixed scenario and
sequential steps with no external writes. These claims cover the
hand-written bit-vector model only. They say nothing about an operational
network, the actual SkyLine implementation, a real flight, Wasm compilation
or rendering.

## Interaction

The integrated desktop served the module locally with the final frame
policy. At 1280 × 800 the initial route showed North alone. Jump to handoff
showed the blue link change stations at 53% with a second green link still
connected. Enabling the delayed scenario at that same point restored North
alone. Jump then selected 71%. Play reached South alone at 100% and changed
to Replay. At 355 × 690, Tab, Home and Page Up moved to 10% and restored
North. At 320 × 610 a second pass kept the entire map in view when jumping
and the 275px figure fit without horizontal scrolling. These are Chromium
viewports on the Mac.
