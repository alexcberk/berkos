# B4 · Direct renderer invariants

On 2026-12-28 UTC Z3 5.5.0 checked the [renderer model](../../proofs/renderer.smt2)
against the limits and operations in [the display adapter](../../public/guest/blood.js)
and [frame bridge](../../public/guest/engine.js) for the networked port. These are
handwritten models. The actual Wasm paint loop and the host JavaScript
remain outside the proof.

```sh
timeout -k 2 15 z3 -T:12 proofs/renderer.smt2 </dev/null
timeout -k 2 15 z3 -T:12 proofs/guest.smt2 </dev/null
timeout -k 2 15 z3 -T:12 proofs/browser-heap.smt2 </dev/null
```

The renderer returned seven `unsat` answers and one intentional `sat`.

1. The display accepts widths of 300–1,152 and heights of 180–960 with
   an area limit of 403,200 pixels. RGBA pixels, 16,384 reading bytes, an
   8,192-byte URL and a 512-byte title fit 25 pages of 65,536 bytes, with
   512 bytes left. This models the byte slices at the Wasm boundary.
   The compiler heap and structured message overhead are separate.
2. Enqueue and dequeue preserve the limit of 64. Each held key (up to 12)
   and pointer (up to 10) reserves room for its release. A release always
   fits. Only a resize can use the last position, after releasing all
   inputs. Compatible moves and wheel events can merge at the tail.
3. Label each distinct viewport observation with a fresh sequence number.
   Starting from the initial viewport, observation, debounce, ordered
   dispatch and completion preserve the order of the displayed, dispatched,
   submitted and desired revisions. Resizes may coalesce. This assumes one
   sender and at most one unacknowledged frame.
4. In that ordered state, a pointer can pass the object-identity gate
   precisely when all four revisions agree. Plain input keeps the displayed
   revision. A stale resize response cannot enable input.
5. The witness has initial size A, in-flight size B and a new observation
   of A whose timer has yet to fire. Equal dimensions would enable a click
   before B arrives. Distinct viewport objects keep input blocked.
6. A 12 MiB body and up to 64 KiB of HTTP response fields fit the
   12,648,448-byte receive buffer. The bridge checks the actual capacity
   at each handoff. A short buffer gets status 413 and zero bytes.
7. Staged replies and the maximum outstanding reply sizes together stay
   below 56.25 MiB. Dispatch requires fewer than four unfinished requests
   and less than 8 MiB of staged data. Delivering a reply replaces its
   reservation with at most that many bytes. Consumption releases the
   actual size. This assumes the [device](../../tools/transport/http.mjs)
   enforces its response limits. The calculation excludes network copies,
   request metadata, the Wasm heap and allocations made by page scripts.
8. In the HTTP admission model, requests and body bytes have separate
   allowances. Subtracting elapsed credit, clamping debt at zero and
   charging admitted units preserves an upper bound of the initial
   allowance plus elapsed credit. A client starts with 360 requests
   and 48 MiB of body data and regains 180 requests and 48 MiB per minute.
   Two idle minutes clear a full allowance. This uses exact arithmetic
   within one client's accounting interval. It excludes rounding, headers,
   denied chunks, network overhead and identifying the client.

The first two geometry obligations in the [viewport model](../../proofs/guest.smt2)
returned `unsat` with the new bounds. Assuming proportional scaling and rounding
down have already capped area, applying minimum dimensions preserves that cap.
The centered, contained image fits
a positive box and has at most 403,200 pixels. For a point at pixel center
`i + 0.5` and an error strictly below half a displayed pixel, the inverse
projection lies strictly between `i` and `i + 1`. Taking the floor returns
`i`. This uses exact reals. The display adapter independently rejects
out-of-range coordinates. The three remaining queries concern the old
guest transport and do not count toward this release.

These arguments assume an active page with a valid first frame, ordered
events and callbacks, and dimensions from the last observation. They do
not prove callback timing, precision at pixel edges, accessibility,
eventual progress, upstream page behavior or host isolation.

## JavaScript heap

The [heap model](../../proofs/browser-heap.smt2) covers the arithmetic in
[WordHeap](../../tools/browser/word-heap.blood). Z3 returned four `unsat`
answers for the following counterexamples.

1. Dividing a 64-bit word index into a region and an offset preserves the
   original index. Distinct indices cannot address the same word.
2. Appending up to one region chooses the last region or starts a new
   one at a boundary. Each iteration consumes a positive number of
   words, preserves the intended total and places each word in range.
3. For a copy that qualifies for the single-region path, both complete
   ranges lie in that region with the expected local offsets.
4. The split copy visits each offset once. Its traversal order prevents
   any write from overwriting a source word needed in a later iteration.

The append and copy models assume valid ranges fitting 32-bit cell
indices. They model the indices with mathematical integers. The models
assume successful vector allocation and correct library operations.
They do not cover the source transformation, reachability during
collection, a particular page's resource usage or the compiled engine.
