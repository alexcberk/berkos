# System contract, revision 1

The browser loads a freestanding Blood WebAssembly module. Each program has its own worker, working memory and message port. A PID identifies one lifetime in one document. The [kernel](KERNEL.md) mediates launch, grants, lifecycle and mailbox dispatch. Workers do not receive the supervisor’s memory.

The packaged JavaScript modules and their renderers are trusted. They share an origin and have normal browser APIs. Grants describe access through the bus. They cannot sandbox arbitrary same-origin JavaScript. Only bundled workers receive ports. A home executable runs inside the Blood worker with only a bounded output import. External pages have no OS port or privileged message handler. The host controls CPU scheduling, worker termination, storage, graphics, input and networking.

## Presentation contract

Applications export `mount(root, ctx, payload)`. The desktop provides a resizable element and a frozen context containing `pid`, `signal`, `request(op, data)`, `open(app, payload)`, `close()`, `setTitle(title)` and `onActivate(handler)`. The signal aborts on teardown. Notes and Terminal can report dirty state. Terminal and Activity Monitor can request host inventory, focus and guarded closure. Browser, Player and Collection update the public route through `setRoute(payload)`. Browser and Player require a network grant before mounting.

The [route table](../public/system/routes.js) is shared by the server and desktop. It accepts app names, sections, catalog IDs, profile names, public Spawn creator and game slugs, local editions and the Switchblade and credits panels. No path supplies a personal filename, arbitrary remote URL or executable command. Browser, Player and Collection register an `onNavigate` callback for Back and Forward. A history entry identifies a window and optionally a tab entry by number within that document. A new document starts from the public route alone.

Session storage holds window routes and geometry. Local storage holds display preferences, pinned IDs and recent launches. Only the selected explicit route can start a new game or load a remote site on reload. Other restored browser windows start blank. Playback state, note contents, game state and terminal history stay out of shared links.

## Calls and lifecycle

The host binds the sending PID to the worker endpoint. The kernel stores opaque nonzero handles in each FIFO. `machine.js` owns the structured payloads and matches replies against both the request ID and owner. The host drains up to 64 dispatches per turn before yielding to another microtask. Ordinary requests expire after 15 seconds. The renderer has 60 seconds to return the first document and 46 seconds for input that may trigger another navigation. A timeout cannot reverse a write already sent to IndexedDB. Closing a window terminates its children, rejects pending requests, releases the kernel slot and removes its message handles.

| Port | Required grant | Additional restriction |
| --- | --- | --- |
| start, terminal | window | The interpreter belongs to Terminal |
| search, handoff | public read | Only Collection requests the illustrative replay |
| launch | launch | Known program names and catalog IDs |
| list, read | personal read | Origin-local text and executable records |
| save, remove | personal write | Exact previously observed revision, zero for creation |
| install | personal write | Terminal alone. Check source and output revisions in one transaction |
| document | public read, window and network | Renderer opens a public HTTP or HTTPS address |
| input | window and network | Renderer handles keys, clicks, scrolling, resize and script or network turns |
| invoke | public read and window | Only the tool assigned at process creation |

## Children and local files

Browser can start one renderer across the desktop. Starting another ends the previous session. Terminal owns the Blood CLI, Vim, VT, bjq and bgrep. Files and Terminal can both start bsqlite. Notes owns bmd. A completed command relinquishes its worker. Vim and VT keep the same worker until exit. Child focus goes to the owner window.

The desktop starts Switchblade from the menu, a keyboard shortcut or Terminal’s `ctx.switchblade(query)` callback. Its worker can list home metadata. The launcher sends a table of titles and keywords to a fresh Wasm instance per query. Only the desktop holds the actions indexed by the results. It releases the worker on dismissal or selection. Stored history covers at most 64 pairs of a static ID and a timestamp. Dynamic window titles, file names, URLs and search text stay out of that history.

The home directory uses the `home` store in IndexedDB `berkos.personal.v1`. During upgrade to schema 2 the source and executable for Hello World are inserted together only if both names are unused. Deleting either is permanent. A record holds a normalized name, revision, size and either UTF-8 text or a Wasm image with its source name. Text and images are limited to 64 KiB each. The compiler receives a copy of one source. Terminal can replace only an executable built from that same source name. Reading an image as a note or saving text over it fails.

The display server calls `window_call` with a private 264-word arena. Operations 0–12 are display, create, focus, move, resize, minimize, zoom, release, read, front, hide all, tile and reflow. Reflow recenters untouched windows on a normal display. The host keeps the last manually positioned rectangle through compact mode. The [window proof](checkpoints/window-proof.md) lists the limits of this model.
