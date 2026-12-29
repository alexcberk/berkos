# bmd 0.1.0 in BerkOS

The build takes the renderer selection from Anomaly’s `apps/bmd/main.blood` and the complete Markdown engine from `pkg/md`. It omits CLI annotations and the file operand. Blood feeds one UTF-8 chunk to the default Document renderer with HTML output and heading IDs enabled. It disables raw HTML.

Import `/tools/bmd.js` and await `run({input})` for an HTML fragment. The input limit is 64 KiB in UTF-8. This is the HTML mode only. Links and images can still refer to external resources. Sanitize the fragment and isolate it in a sandbox with networking disabled before display.

## Build and operation

Run `tools/build-utilities bmd` with Blood 0.0.25 on PATH, Node, GNU timeout and absolute paths to clang and wasm-ld in BLOOD_CC and BLOOD_WASM_LD. The build fetches the pinned Blood release unless BLOOD_SOURCE names a local copy. The script copies sources to a temporary workspace under `.local/utility` and builds with two jobs. Keep the Anomaly MIT and Unicode V3 notices in `programs/tools/bmd/` with distributions.

The shared loader fetches the Wasm image on demand. Run it in a disposable worker with an external deadline. The only Wasm import is `env.berkos_output`, which copies the result before Blood releases it. There is no filesystem access. Input limits do not bound processing time or peak memory.

## Local use on 2026-12-28

On macOS, Node ran the public module with fetch backed by the local Wasm file. Rendering the Blood Browser checkpoint produced a heading with an ID and inline code. A note with emphasis and a reference link rendered correctly. Script tags appeared as escaped text and a JavaScript URL lost its link. A 65,536-byte paragraph rendered, and one additional byte was refused. Worker deadlines and desktop integration were outside this check.

Original Wasm SHA-256 before the common memory limit was applied to all five tools — `1696a0c48cd9d605cb96a8751c20bfa1e7efbe6bc4db2b574d9da6ea15c26f79`.
