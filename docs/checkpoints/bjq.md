# bjq in BerkOS

The bridge uses Anomaly’s Blood v0.0.25 `apps/bjq` (bjq 0.1.2) and
`pkg/regex`. It calls the upstream query parser, document decoder, evaluator
and pretty printer in a fresh Wasm instance with zero imports.

Import `run` from `public/tools/bjq.js` in a disposable worker with a hard
deadline. `await run({query, input})` accepts a filter and one JSON text.
It returns a string with a newline between results and no final newline.
An empty stream returns `""`. Invalid JSON, filter errors and limit violations
reject the promise. JavaScript checks strict JSON syntax before passing the
original UTF-8 bytes to bjq.

For `[{"title":"Äpple","n":5},{"title":"🐈","n":2}]`, `.[].title` prints
two quoted strings on separate lines, `map(.title)` prints a JSON array,
`length` returns `2` and `map(.n) | add` returns `7`.

Filters are limited to 16 KiB, input to 128 KiB and output to 512 KiB.
The evaluator materializes results before formatting. Large generators or
deep recursion can hit the 128 MiB memory cap, stack limit or worker deadline.
There are no CLI flags, files, modules or additional input streams. Filters
using host input, environment, diagnostics, halt or `now` are rejected even
in unused branches. Local date formatting uses UTC.

Run `tools/build-utilities bjq` with Blood 0.0.25 on PATH, Bash, GNU timeout, Node
and absolute `BLOOD_CC` and `BLOOD_WASM_LD` paths to clang and wasm-ld.
Export `BLOOD_SOURCE` for an unpacked Blood tree to override the
pinned download. The build copies sources into scratch space.

Keep the [Anomaly MIT license](../../public/guest/credits/Blood-MIT.txt),
[third-party notices](../../public/guest/credits/Blood-notices.txt) and
[Unicode License V3](../../public/guest/credits/UNICODE-LICENSE.txt) with the binary.
