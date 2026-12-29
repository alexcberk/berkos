# B4 · Live Blood Browser for BerkOS

[Browser](https://alexcberk.com/browser) · [Games](games.md) · [Up](https://alexcberk.com/browser/up) · [PianoTuner](https://alexcberk.com/browser/piano) · [Public port](https://github.com/alexcberk/blood-browser/tree/e65c25cc2a560e2dea70accb093e0a5d034cd078/ports/berkos)

Enter a public web address in Browser or run `open https://example.com`
in Terminal. Bookmarks, typed addresses and links share the same
navigation path. Spawn’s HTTPS origins use the [WebGPU build](games.md)
of Blood Browser. The engine below handles ordinary web pages and
the standalone games. Plain words search the project directory.
An explicit video launch uses the separate media player.

## Engine boundary

The [Blood entry point](../../programs/browser/main.blood) opens a live
[web.Page](../../programs/browser/page.blood). The upstream engine
creates requests, parses HTTP replies, checks redirects and resource
policies, builds the DOM, runs scripts, computes layout and paints.
The [network adapter](../../tools/browser/transport.blood) drains the
upstream command queue without blocking the page thread. It identifies
a request by its live ID so late responses cannot claim a reused job slot.

The [worker](../../public/guest/runtime.js) hosts a freestanding Wasm
module. Its five imports provide frames and input, HTTP request submission,
response delivery, random bytes and the clock. Binaryen Asyncify suspends
the worker's Blood call between events. Idle turns keep the previous frame.
The [display adapter](../../public/guest/blood.js) transfers RGBA pixels
to a canvas and supplies up to 16 KiB of reading text. It also receives
the current title and address. A new tab or address ends the previous
renderer. Navigation history stores URLs in memory and reloads a page on
return. Closing the window or ending the PID terminates the worker.

The [renderer proof](renderer-proof.md) covers the 25-page display grant,
queue limits and viewport changes. The separate 768 MiB Wasm memory limit,
HTTP device, upstream browser, JavaScript runtime and page behavior remain
outside this proof.

## Direct controls for interactive pages

The public port at `e65c25c` and the BerkOS checkout produced identical
17,520,894-byte browser modules with SHA-256
`7bf307fefd995cd6a9b936e790f4adbf9198f1fff953b0ed2d7521d9dcdb4561`.

The v13 port reads the root element's computed `touch-action` after paint.
Pages opting into `none` receive pointer down, motion, up and cancellation
with separate touch IDs and primary state, plus separate key down and up
with the physical key code. The display adapter releases held keys and
contacts on blur and before a resize. Other pages keep tap and scroll.
Blood still owns hit testing, script execution and all pixels.

The host reads same-origin GET and HEAD resources directly with credentials
omitted and redirects disabled. It counts decoded response bytes as they
arrive, reconstructs the HTTP head and hands both back to Blood. This
allows local pages to run without a relay connecting back to the server.
Remote addresses use the existing HTTP transport.

In a local desktop session Learn Chess accepted e2–e4 and the opponent
replied f7–f6. In Berk Tanks a held pointer fired the Wrecker on Aurora
Fjord. The computer returned fire and the turn indicator reached 03.
Z3 discharged the revised [input queue model](renderer-proof.md).

## HTTP transport and limits

The worker's connection policy allows only same-origin requests.
[The device](../../tools/transport/http.mjs) at `POST /net/http` accepts
one anonymous GET or HEAD operation. It resolves public addresses and
pins one answer per connection. Certificate validation and TLS run on
the server. The server sees URLs and response bodies, so avoid login
details and private URLs. No visitor credentials or browser cookies are
forwarded. For a CORS fetch, the device forwards the validated origin of
the document inside Blood. The host browser's own origin stays at the
device. The device sends status and response headers as binary data,
removing transport framing. It streams the site's original body.
Blood receives the bytes in its own heap. Remote HTML is never inserted
into the host page. Blood chooses the next URL for each redirect, so
the device validates every hop.

The device rejects private and local addresses, nonstandard ports and
other schemes. Requests have time, concurrency and byte limits. The
maximum body is 12 MiB, with 64 KiB reserved separately for the HTTP
status and fields. Per client, the device allows a burst of 360 requests
and 48 MiB, replenishing 180 requests and 48 MiB per minute. At most six
requests per client and twelve overall can be active at once.
The redirect limit is ten. The server must be
able to list its network interfaces. A shared server can encounter
rate limits and bot challenges. Authentication, form uploads, persistent
cookies and WebSockets are unavailable on this anonymous HTTP path.
The [live game engine](games.md) handles secure WebSockets separately.
Complex pages may render partly
or exhaust the resource limits. Do not treat a public HTTP device as
a private browsing session.

Sites that issue a POST for search or navigation can show an offline
message. If the address has changed, **Refresh** makes a new read-only
request for that address. The upstream [media implementation](https://github.com/context-dot-dev/blood-browser/blob/a14972a33970b607dfe22ae0657918fe6bc9c643/pkg/engine/web/html_media_types.blood)
reports media capabilities to scripts but does not decode video. Typing
a video URL stays in Blood Browser.

## Build and upstream record

At 07:38 UTC on 2026-12-28 the latest stable releases reported by GitHub
release endpoints were the following. The [source and license inventory](browser-credits.md)
records archive checksums and includes the [public notices](https://two.alexcberk.com/guest/sources.html).

| Component | Release | Use |
| --- | --- | --- |
| [Blood Browser](https://github.com/context-dot-dev/blood-browser/releases/tag/v0.1.12) | 0.1.12 | Page engine at `a14972a33970b607dfe22ae0657918fe6bc9c643` |
| [Blood](https://github.com/anomalyco/blood/releases/tag/v0.0.25) | 0.0.25 | SDK and sources at `427981f4d5a53da52eaa1f70b75170bd23c2de46` |
| [WASI SDK](https://github.com/WebAssembly/wasi-sdk/releases/tag/wasi-sdk-35) | 35 | Clang and wasm-ld 23.1.6 on the build host |
| [Binaryen](https://github.com/WebAssembly/binaryen/releases/tag/version_134.a) | 134.a | Asyncify |
| [WABT](https://github.com/WebAssembly/wabt/releases/tag/1.0.42) | 1.0.42 | Image validation and flat WAT |
| [Z3](https://github.com/Z3Prover/z3/releases/tag/z3-5.5.0) | 5.5.0 | Model and compiled supervisor queries |

The [lockfile](../../tools/browser/package.lock) pins nine dependencies.
[Build preparation](../../tools/browser/prepare.mjs) separates two HTML
package names, moves the shared site helper, adjusts four read permissions
and makes the receive loop nonblocking. On Wasm, the JS collector
excludes script metadata when scheduling its next sweep and caps the
interval at 8 MiB of allocation debt. After a partial sweep it schedules
a full one at the next safe point.

[WordHeap](../../tools/browser/word-heap.blood) gives each 32,768-word
region its own backing allocation. Adding a region no longer requires
a contiguous copy of all existing JS cells. The collector retains its
existing word indices. The [build adapter](../../tools/browser/prepare-heap.mjs)
checks 202 loads and 88 stores, handles overlapping list moves and
materializes BigInt digits when a caller needs a contiguous value.
See the [index and copy bounds](renderer-proof.md#javascript-heap).

The [clock change](../../tools/browser/prepare-clock.mjs)
uses the platform clock for timers on Wasm. The build checks both upstream
archives, the lockfile and the exact import set. A build of v11
and a separate build of the public fork produced identical 17,518,915-byte
images with SHA-256 `5ee5efaa3d5881fad17a312f6ad2c975c04c2961882b858b38c0b99f0d4c19c7`.

Use Bash, GNU timeout, Node 22.7 or newer, shasum, a native C compiler,
Blood with its matching standard store and wasm-opt on PATH. Set
`BLOOD_CC` and `BLOOD_WASM_LD` to absolute paths to the SDK's clang
and wasm-ld. The build seals a separate temporary standard store using
the native compiler.

```sh
set -euo pipefail
export CI=1 GIT_TERMINAL_PROMPT=0 GCM_INTERACTIVE=never
timeout -k 4 115 tools/build </dev/null
timeout -k 5 540 tools/build-browser </dev/null
timeout -k 4 340 tools/build-utilities </dev/null
```

The [CLI build record](cli.md#build-record) covers the two additional
compiler images, the native guide and the starter executable.

## Script-heavy pages

The old device refused a 9,806,043-byte script with HTTP 413, leaving
YouTube's initial markup on screen. Raising the transfer limit exposed
a second issue. A live watch page trapped in the freestanding allocator
and a search page reproduced the trap in Mac JavaScriptCore. Blood
recorded an arena allocation failure (code 7). A trace showed the JS
word array requesting a 512 MiB block while retaining its 256 MiB
predecessor. The renderer also needs space for styles, images and code.

The collector change in v10 helped, but a live search still exhausted
memory once. The same address loaded on refresh. Version 11 stores JS
words in 256 KiB regions under the same 768 MiB ceiling.

Each module ran four page captures in the Mac JavaScriptCore shell for
four minutes per page. The table gives the largest Wasm linear memory
observed between turns, rounded up to whole MiB.

| Page | v10 | v11 |
| --- | ---: | ---: |
| Learn Chess | 299 | 246 |
| YouTube home | 513 | 380 |
| YouTube search results | 642 | 547 |
| Shipium watch page | 535 | 478 |

All four v11 runs reached the end without a trap. These measurements
exclude host allocations. Replay used stored responses from real loads.
Request order and timers varied. Requests without a captured reply became
network failures. In v11 there were 12 such requests on Learn Chess,
six on the home page, none on search results and six on the watch page.
The measurements provide a comparison for these captures only.

With the Mac JavaScriptCore thread stack set to 512 KiB, separate
165-second replays of Learn Chess and search results accepted repeated
scroll events without trapping. A Learn Chess capture also ran for
122 seconds with both Wasm JIT tiers and fast memory disabled. Learn
Chess did not trap during those Mac replays.

## Missing document root

An eight-millisecond turn can end after the HTTP headers arrive and
before the first element exists. Reading text from the missing root
triggered Blood trap 4 at the first bounds check in `Document.text_content`.
A script can cause the same failure by removing the document element.
In v12 the renderer sends empty reading text until a root exists. It
resumes reading on the next frame with a root.

On an iPhone 14 Pro with iOS 26.1, a temporary app ran the same 20 offline
cases in isolated WebKit sessions. Six trapped on v11, five before the
first element and one after removal. All six identified function
`212986233`, expression `4`. The v12 module passed all 20. Mac WebKit
and Peach also passed all 20 with this module. The phone test used
controlled responses. The original Safari session reported only the
trap number, so other causes remain possible.

Run the [two regression tests](../../tools/browser/page.test.mjs) from
the repository root with Node 24 or newer.

```sh
timeout -k 2 8 node --test --test-timeout=3500 tools/browser/page.test.mjs </dev/null
```

## Real sessions

The live checks used desktop Chromium through T3 on the Mac. Narrow
dimensions are resized browser windows. The sessions do not establish
behavior on a physical phone or a native boot.

**Video and games.** At 460 × 832, both a direct link and Games → Learn
Chess → Play on Spawn rendered Spawn's page and its instructions to
open the game in the Spawn app. Some later resource requests returned
502 while the page remained visible. YouTube loaded its signed-out home
page and offered search suggestions for `blood lang`.
Submitting the search changed the address but the site's POST failed.
Refreshing the new address returned results with thumbnails. The
Shipium watch page displayed YouTube's playback warning and remained
scrollable through its description and related videos. Launching the
same recording separately in [Player](https://two.alexcberk.com/player/show-MwMTugrUzmQ)
showed advancing frames and captions.

**Browser.** On the public release at 460 × 832, typing `google.com`
loaded Google's homepage at `https://www.google.com/` with HTTP 200
in the Blood canvas. Up served puzzle 22. The Keyboard control sent
MAY and Enter, advancing the live game from 1/7 to 2/7. Page Down and
a click on PianoTuner's link opened its privacy policy. Back and Forward
reloaded both documents. Terminal opened the live credits URL in Browser.

In local sessions the same engine accepted text in Google's search box.
Submitting it reached Google's HTTP 429 traffic check. MDN rendered
its JavaScript reference and Spawn displayed its own download screen.
A desktop resize retained the active Up puzzle. A request to the local
server's private address returned a policy error.

**Tools.** The following observations used the curated 30-entry catalog
in the public `d2b1adf` release. All five utility images remain unchanged
in `980dfe2`. Early standalone reports below used the larger research
inventory. The application now supplies only the public selection.

| Program | Public operation and observed result |
| --- | --- |
| [bsqlite](bsqlite.md) | The category query returned Work 14, Games 7, Appearances 5, Apps 2 and Websites 2. Saved the result as the 62-byte sections.tsv. |
| [bgrep](bgrep.md) | Searching sections.tsv for `^Work` returned Work and 14. |
| [bjq](bjq.md) | Filtering for type Spawn and taking the length returned six. |
| [bmd](bmd.md) | Edited the sample, saved a 117-byte charleston.md and reopened the rendered Charleston log in Notes. |
| [terminal and vt](vt.md) | A live process list traveled through Blood’s terminal grid, ANSI and VT. Arrow keys and Enter focused Monitor. Ending VT released four pages and left Terminal running. |

Files exported a 24,576-byte projects.db with SHA-256
`8e04ec822fd9be4a481e476a029b1b245547c266935034be351b4213c67b668a`.
Native SQLite opened the download read-only, returned `ok` for
`PRAGMA integrity_check` and showed the expected counts and SkyLine.
Opening that actual download in Files at 320 pixels, querying six Spawn
dates and saving a 165-byte published.tsv produced readable rows in Notes.
Cancel and Ctrl+C stopped work and the subsequent process list contained
no abandoned query.

The Files worker accepts standalone SQLite snapshots up to 8 MiB.
The lower-level adapter also has its own 16 MiB ceiling. Queries are
read-only with 64 KiB of SQL, at most 500 rows and 64 columns. Truncated
results cannot be saved as a complete export. The compiler and editor
have a [separate session record](cli.md).
