# BerkOS

[Desktop](https://alexcberk.com/) · [Terminal](https://alexcberk.com/terminal) · [Blood Browser](https://alexcberk.com/browser) · [Unwrapped](https://alexcberk.com/browser/unwrapped) · [SkyLine](https://alexcberk.com/project/skyline)

Alex Berk’s portfolio runs a Blood kernel compiled to WebAssembly. The kernel
manages process IDs, grants, mailboxes and dispatch. Blood also runs the
window manager, shell parser, page engine, compiler frontend and a small
Vim-style editor. The host browser supplies workers, graphics, storage,
network access and CPU time. A Raspberry Pi serves the desktop and provides its HTTP transport.

## A first session

The desktop opens Terminal by default. Direct links still open the named
app or project. To restore this tab's layout instead, enable **Reopen
windows on reload** in Desktop settings. **About Alex** in the BerkOS
menu opens [Welcome](https://alexcberk.com/welcome). Social links in
the footer and **Get in touch** open in Blood Browser. Email opens
your mail app.

Open [Switchblade](https://alexcberk.com/switchblade) with ⌘ K or Ctrl K.
Find a project, switch windows, or type `72 F to C`. Use the arrow keys to
select a result and Enter to open it or copy an answer. **Actions** can
pin a favorite. In Terminal, try `switchblade hello.blood`.
Choose **BerkOS → [Open Source Credits](https://alexcberk.com/credits)**
to see the contributors, source links and license notices.

In Terminal, run `./hello`. Open `vim hello.blood`, type `/world`, press
Enter, type `cwCharleston` and press Escape. Type `:wq` and press Enter.
Then run `blood build hello.blood` and `./hello`. Your new greeting
persists in this browser. Choose **Keys** in Vim or use `vim --help`.

Run `blood new answer`, then `blood run answer.blood` for a two-function
example. The single-file target supports a [language subset](docs/checkpoints/cli.md).
Use `blood help` for commands and `tools` for SQL, text search, JSON,
Markdown and the process viewer. Files opens a SQLite snapshot read-only.

Open [Projects](https://alexcberk.com/professional) for professional work.
Switch to [Personal](https://alexcberk.com/personal) for seven games
and two apps. **Play** opens the original Spawn URL in Blood Browser for
each of the six Spawn games. This requires WebGPU, WebTransport and
WebAssembly JSPI in the host browser’s workers. To play the separate
[local editions](docs/checkpoints/games.md), open a project’s details
and choose **Play local edition**.
Switching tabs inside Blood Browser resets the game. Live play is silent.
Interviews have their own Appearances tab.

In [Browser](https://alexcberk.com/browser), enter a public web
address or type a project name. Addresses and project tiles both use Blood.
Try `open https://example.com` in Terminal.

## Share a view

Copy the address from Safari or use **Window → Copy link to this view**.
The path follows the active window, selected project, recording or game.
Back and Forward return to those views. Older links like `/#browser/up`
still work.

| View | Link |
| --- | --- |
| Personal projects | [Personal](https://alexcberk.com/personal) |
| Game details | [Unwrapped](https://alexcberk.com/project/unwrapped) |
| Live game in Blood Browser | [Unwrapped](https://alexcberk.com/browser/unwrapped) · [Tanks](https://alexcberk.com/browser/tanks) · [Saber](https://alexcberk.com/browser/saber) |
| Local edition in Blood Browser | [Unwrapped](https://alexcberk.com/browser/unwrapped/local) |
| Recording | [The Role of Data Science at Shipium](https://alexcberk.com/player/show-CxFoBGEIhus) |

Other public Spawn game links use `/browser/spawn/creator/game`.
A link starts a fresh session. The desktop URL omits private files,
commands, arbitrary web addresses, search text and game session parameters.
For an ordinary web page, the link button in Blood Browser copies the
original address.

## Local use

All fifteen Wasm images and the starter program ship in Git. With Node
20.19 or newer and GNU coreutils, run this from the checkout.

```sh
CI=1 timeout -k 3 900 node tools/serve.mjs </dev/null
```

Open [the local desktop](http://127.0.0.1:18107/) or
[Terminal](http://127.0.0.1:18107/terminal). Outside text fields, use `/` to open Switchblade
and `?` for controls. Only files under `public/` are served. The same loopback server handles
HTTP requests for the page engine at `/net/http`. A separate WebSocket
relay at `/spawn-relay/` carries TLS streams from the live game engine.

## How it works

- [Host contract](docs/ABI.md) and [Blood supervisor](docs/KERNEL.md)
- [Switchblade port, build and limitations](docs/checkpoints/switchblade.md)
- [Page engine and build instructions](docs/checkpoints/browser-port.md) · [Blood Browser fork](https://github.com/alexcberk/blood-browser/tree/berkos/ports/berkos)
- [Live Spawn and local editions](docs/checkpoints/games.md) · [WebGPU and network port](https://github.com/alexcberk/blood-browser/tree/live-spawn/experiments/port)
- [Blood compiler and Vim](docs/checkpoints/cli.md) · [Editor commands](docs/checkpoints/vim.md)
- [Source credits and terms](NOTICE.md)

The browser runs each program in a worker. Files, notes and executables
live in the current origin’s IndexedDB. Export anything you want to keep
before clearing site data. The ordinary HTTP transport can see URLs and
responses. For live Spawn traffic, Blood terminates TLS and the relay
sees the network destinations. Avoid private links and passwords.
Some sites block shared servers or require unsupported
browser features. Read the [network limits](docs/checkpoints/browser-port.md#http-transport-and-limits)
before hosting your own copy.
This desktop targets a web browser and ships no bootable hardware image.

## Verification

The [supervisor](docs/checkpoints/kernel-proof.md), [window manager](docs/checkpoints/window-proof.md),
[handoff illustration](docs/checkpoints/handoff.md), [renderer](docs/checkpoints/renderer-proof.md)
and [editor](docs/checkpoints/editor-proof.md) have 45 model checks.
The [live display model](proofs/live-display.smt2) adds five bounds checks.
The [relay ticket model](proofs/relay-tickets.smt2) covers one-use
redemption, origin checks, concurrent games and expiry.
The [JavaScript heap model](proofs/live-heap.smt2) checks how the live
browser chooses and splits a free run of words.
The [worker](proofs/live-workers.smt2) and [import map](proofs/live-imports.smt2)
models cover cross-frame object identity, shared memory and module lookup.
Another [21 checks](docs/checkpoints/compiled-dispatch.md) cover dispatch
and selected effects in the compiled supervisor. The reports explain
the assumptions and limits. The host browser, compiler and complete
desktop remain outside those proofs.
