# Six games in Blood Browser

Choose **Play** in [Personal](https://alexcberk.com/personal) or enter the
game’s original HTTPS address in Browser. Both use the same navigation
path. The live build sends the URL into Blood’s page loader. Blood runs
Spawn’s scripts, makes the guest connection and paints the page, including
the frames it gets back from the host GPU. The display receives pixels
and forwards input. It cannot pick levels, declare a game ready or supply
game assets. An HTTP success code alone only confirms the page response.

## Rebuilding the live browser

The [build script](../../tools/browser/build-live) pins the Blood Browser
fork and unkernel network modules. Use Blood 0.0.21, a Wasm-capable
Clang and wasm-ld 23, Node.js, Bun 1.4.5, Git, curl, tar, shasum and
GNU coreutils. Set `BLOOD_CC` and `WASM_LINKER` to absolute paths if
the compilers are outside PATH. For local copies of the original source
archives, set `BLOOD_LANGUAGE_ARCHIVE` and `UNKERNEL_ARCHIVE` to their
absolute paths. The same hashes are checked on both paths.

```sh
CI=1 timeout -k 8 900 tools/browser/build-live </dev/null
```

Review the output in `public/guest` and `tools/transport` together.
The ordinary browser and its HTTP transport remain separate. Run the
[local origin](../../README.md#local-use) on a fresh port to avoid the
browser's cache of versioned Wasm files. Pages served over HTTPS need
the exact origin configured at the relay. The browser must expose WebGPU,
WebTransport and WebAssembly JSPI in workers. This release supports one
primary pointer, keyboard events and a maximum of 403,200 pixels. The
game session ends when the user stops it or changes tabs inside Blood Browser.

## Mobile connection and game links

The [live browser](https://github.com/alexcberk/blood-browser/tree/6b1e316e8b0827595139509d914b1c2bdcb67f02/experiments/port)
uses Blood Browser v0.1.12. A fresh macOS arm64 build from that commit
produced `spawn.wasm` with SHA-256
`293c817803b7ed46d8fd99a13d18693c80525860b0e9d31b85aacd5020942eb4`.
The [asset builder](../../tools/browser/live-assets.mjs) requests a new
WebSocket protocol offer before each Wisp handshake. The worker obtains
a one-use, 15-second same-origin ticket. The protocol response contains
only the protocol name. No ticket goes into a URL.

The previous cookie was tied to an IP address. On a local production-mode
relay, a change of address between grant and upgrade produced 403. With
the ticket the same transition produced 101. A second redemption, an
absent ticket and a different origin were all refused. Client limits
still apply to the connections, and the relay checks the server name,
TLS port and public address for every connection.

On 2026-12-29, `timeout -k 2 14 z3 -T:11 proofs/relay-tickets.smt2 </dev/null`
returned five `unsat` results for the [ticket model](../../proofs/relay-tickets.smt2).
The model covers replay, origin separation, independent tickets, the
expiry boundary and acceptance of an unexpired matching ticket. It
assumes fresh IDs, serialized operations and monotone time. Browser
implementation, transport and entropy are outside the model.

In a 402-pixel-wide desktop browser the [live route](https://alexcberk.com/browser/unwrapped)
reached Tiny Apartment and its running clock. The [local route](https://alexcberk.com/browser/unwrapped/local)
opened the separate local game. Back and Forward selected existing tabs.
The path identifies the game and edition. It carries no saved state,
invitation parameters or other private parts of the original address.
These checks did not use a physical iPhone or mobile network.

## Playing the original pages

On 2026-12-29 UTC, a desktop browser on macOS loaded the original URLs
through the Wasm page engine. The development build reported requests,
WebSocket and WebTransport transitions, frame delivery and heap use.
These observations came from controlling the games with the mouse
and keyboard. No original page or asset was substituted.

| Game | What happened on the live page |
| --- | --- |
| [Berk Tanks](https://www.spawn.co/@alexcberk/berk-tanks) | Chose Berry and Lantern Bay. A shot left a crater and the CPU took its turn. |
| [Learn Chess](https://www.spawn.co/@alexcberk/learn-chess) | Played e2–e4. The opposing knight moved from b8 to c6. |
| [Unwrapped](https://www.spawn.co/@alexcberk/unwrapped) | Started the countdown and entered Tiny Apartment with 16 candies. |
| [Saber Budokai](https://www.spawn.co/@alexcberk/saber-budokai) | Drew the blade and attacked the Ferryman. The tutorial advanced to movement controls. |
| [Berk Ball](https://www.spawn.co/@alexcberk/berk-ball) | Quick Match connected over WebTransport. Four players took the court and the controlled player caught the ball. |
| [Judah’s Journey](https://www.spawn.co/@alexcberk/judah-s-journey) | Met the Storyteller, opened Creation, lit the scene and raised all three clouds. The sticker counter advanced from zero to two. |

The clean v18 build used [the pinned fork](https://github.com/alexcberk/blood-browser/tree/9ff6455f79918fa47a87357900d71e2e9250c123/experiments/port).
In the desktop shell, Learn Chess answered e2–e4 with c7–c6. Quick Match
in Berk Ball placed the player alongside Ella against Oliver and Ben.
I also reached the Ferryman duel and the Tiny Apartment instructions.
A resumed Tanks session displayed a CPU turn without advancing during
the observation window. Its starting menu and first shot had worked
in the development session.

On the public v18 preview I started a new Tanks game on Lantern Bay,
fired a cluster shot and watched Freeze return fire. Ember regained
control on turn three. The v18 Judah cover stayed at 95%.

## WebGPU pass recording

[The v19 fork](https://github.com/alexcberk/blood-browser/tree/874cfab00fb359aa712e599bacf3093445ef0285/experiments/port)
fixes two interactions with code that instruments WebGPU methods.
First, compute passes called the public render pass method to set a
bind group. When the page wrapped both methods this could call the
wrapper recursively. Both now use a private recorder. Next, render
bundles inherited the instrumented pass methods. This reached 16,384
JavaScript frames and stopped presenting new pictures. The two
prototypes now own their draw methods independently. Neither change
modifies the game.

The development session in Story Meadow reached 100% and the render
worker still delivered frames after 130 seconds. In the clean desktop
build I clicked the gold ring, selected the open book and touched the
light. After daybreak I selected three clouds in sequence. The progress
indicator filled with each click and the second sticker appeared.
The fresh build from the public pin produced the same
`public/guest/spawn.wasm` as v18, SHA-256
`472fcb7fbee5ff6c50d284360ce832688d230ae1ac221fdf03a8ef08cd6e7956`.
The change is in the guest JavaScript WebGPU adapter.

Run `timeout -k 2 15 z3 -T:12 proofs/live-passes.smt2 </dev/null`.
Z3 5.5.0 returned three `unsat` results and one `sat` witness on
2026-12-29 UTC. [The model](../../proofs/live-passes.smt2) checks
independence of per-interface method slots, bounds for a selected
slice of dynamic offsets and the default suffix length. The witness
shows an inherited method changing under instrumentation. The model
assumes independent own properties and ordinary integer sequences.
It does not prove termination of page scripts or GPU driver behavior.

## Session limits

In Berk Ball the busiest worker's heap stayed at 72,668 KiB between
10 and 91 seconds. Before reusing free runs it reached 507,520 KiB
at 61 seconds. This measures one guest JavaScript heap. The browser,
its other workers, network buffers and host GPU use additional memory.
In Saber Budokai the game still accepted input after 200 seconds.

The games run silently because this port lacks Web Audio. These sessions
cover the desktop web client. Native iPhone behavior, completion of every
level and the identity of other players were outside this check.

## Import map resolution

In the initial Judah’s Journey session, one module defined a shared
function. A second module imported it with a relative path. Spawn’s import
map named the same file by its full URL and pointed to a blob. Looking
up the relative spelling first caused Blood to load a second copy. The
function was missing there. The loader now resolves URL-like keys
against the document base and URL-like imports against the referring
module before checking the map. Bare names still require a mapping.

Run `timeout -k 2 15 z3 -T:12 proofs/live-imports.smt2 </dev/null`.
On 2026-12-29 UTC, Z3 returned three `unsat` results and one `sat`
witness for [the lookup model](../../proofs/live-imports.smt2).
For a fixed map and already serialized URLs, equivalent addresses
select the same target, an explicit block takes precedence over a prefix,
and each prefix comparison preserves the longest eligible match. The
witness shows how a raw lookup could select a different copy.
This model assumes correct URL parsing and excludes resource loading
and module execution.

## Live display bounds

On 2026-12-29 UTC, Z3 5.5.0 returned five `unsat` results and one
intentional `sat` result for [the live display model](../../proofs/live-display.smt2).
Run `timeout -k 2 15 z3 -T:12 proofs/live-display.smt2 </dev/null`.
The model checks the 25-page grant for RGBA frames and UTF-8 metadata,
admission of a header with binary data into the display queue, progress
and bounds of a stream copy, and the preservation of the session, client
and global queue limits including release. The witness admits a 403,200
pixel frame and two packets. These are integer models of the code’s guards.
They exclude object overhead, OS socket buffers, GPU resources, the TLS
implementation and the behavior of the remote service. They assume each
accounted item contributes its current size to all three counters.

## Reusing free JavaScript heap space

Run `timeout -k 2 15 z3 -T:12 proofs/live-heap.smt2 </dev/null`.
On 2026-12-29 UTC, Z3 returned `unsat` twice and then `sat` for
[the allocation model](../../proofs/live-heap.smt2). A free run is
identified by its length in the upper 32 bits and its address in the
lower 32 bits. Assuming the priority queue returns its maximum key,
no smaller key can fit an allocation when that maximum cannot.
For a successful allocation, the returned words, reserved space for
smaller allocations and free remainder partition the run without
wrapping an index or leaving a one-word tail. A witness exercises
all three parts. This covers the allocator arithmetic, excluding
reachability, reclamation, priority queue implementation and page behavior.

Run `timeout -k 2 15 z3 -T:12 proofs/live-workers.smt2 </dev/null`.
On 2026-12-29 UTC, Z3 returned three `unsat` results and one `sat`
witness for [worker transfers](../../proofs/live-workers.smt2).
The pair of 32-bit document and cell indices identifies an object across
frame visits. A shared buffer growth admitted under the 64 MiB page cap
preserves the bytes attributed to other blocks. A heap leaving a task
accounts for its own growth and charges only the peer's increase upon
reentry. The model assumes valid handles, one active heap, successful
reservation before growth and a single exchange on each switch. It
does not verify origin checks, GC roots or event ordering.

## Local editions

Choose **Play local edition** from a project’s details to open its page
under `/play/`. This is a separate choice even if a live launch fails.
No Spawn account is needed for a local edition.

[Blood Browser](browser-port.md#direct-controls-for-interactive-pages) requests
the document, script and artwork, runs the JavaScript and paints the page.
The OS only sends events and displays Blood's pixels. The script in each
game page supplies a local player, a clock, input and drawing primitives
for the original game code. There is no host game canvas, game-specific
renderer in the browser or iframe. The same URLs can open independently.

## Local sessions on 2026-12-28

Used the real Wasm browser in a Mac desktop session, including a narrow
window and touch pointer events. These observations cover play in BerkOS.
They do not cover a physical iPhone, Spawn's native client or all levels.

| Game | Original revision | Observed in Blood |
| --- | --- | --- |
| [Learn Chess](https://alexcberk.com/play/chess/) | `62955da` | Moved e2–e4. The opponent answered f7–f6. |
| [Berk Tanks](https://alexcberk.com/play/tanks/) | `5162807` | Chose Berry and Aurora Fjord. Held and released the Wrecker. The computer fired and the counter reached turn 03. |
| [Unwrapped](https://alexcberk.com/play/unwrapped/) | `8a88bb4` | In The Early Birds, moved with the touch stick and picked up a present. In a separate two-player round, WASD and the arrow keys moved the players in opposite directions. |
| [Saber Budokai](https://alexcberk.com/play/saber/) | `f62767b` | Started the Ferryman duel, swiped the blade and reached the blade lock prompt. |
| [Berk Ball](https://alexcberk.com/play/ball/) | `5905392` | Steered a blue player with the stick, dodged to the ball and charged a shot. |
| [Judah’s Journey](https://alexcberk.com/play/judah/) | `caf9e9f` | Met the Storyteller, opened Creation and turned the dark scene into daylight. |

### Scope of the local editions

Play is local and switching browser tabs or reloading starts over.
The editions have no Spawn login, online matchmaking or cloud saves.
Saber uses the game's poses with simplified skinned meshes. Ball uses
the match simulation with a top-down court. Both draw with Canvas 2D.
Unwrapped supports solo touch play and a shared keyboard on wider screens.
The native WebGPU layer of the finale is unavailable. Chess uses
the built-in move evaluator and captions. Spoken hints need Web Audio.
Judah uses the original atlas and captions, with local sticker labels.
The native soundtracks and hosted narration for Judah are omitted.

## Rebuilding an edition

The [builder](../../tools/games/build.mjs) needs Bun 1.4.5, GNU timeout,
the corresponding trusted game checkout and any extra inputs below.
The source checkouts and art packs stay outside the site repository.
Install the locked build tools once from the repository root. Set
`id`, `game` and, if needed, `art` for the edition to rebuild.

```sh
timeout -k 3 40 npm ci --prefix tools/games --ignore-scripts --no-audit --no-fund \
  --fetch-retries=0 --fetch-timeout=18000 </dev/null
timeout -k 2 30 bun tools/games/build.mjs "$id" "$game" "${art:-}" </dev/null
```

- `chess` needs the final spoken lines in `kit/voice/final`. The builder
  verifies each MP3 against the game's clip table and packs the ranges.
- `tanks` needs the six original map PNGs under `cdn/` inside the art
  directory and `cwebp` on PATH. The builder checks the input digests.
- `saber` reads the eight model files from `kit/model/out`. Meshoptimizer
  simplifies the geometry and keeps each vertex's bone influences.
- `ball`, `judah` and `unwrapped` use the game directories alone. Resvg
  renders the four faces. The atlas packer checks each sprite position
  against the placement table before pngjs encodes the sheet.

Review the changed files under `public/play/<id>/` and use that URL
inside Blood before committing. The Pi serves the checked-in output
without any of the build tools or private authoring directories.
