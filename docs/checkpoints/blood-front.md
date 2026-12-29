# Blood 0.0.25 source frontend

The `berkfront` package calls Anomaly’s `blood.parse` on one UTF-8 source buffer. It reads the compiler’s `Surface` namespaces and top-level items and forwards the parser’s own diagnostic text and offsets. A file can parse successfully with missing names, type errors or ownership errors. The [separate semantic compiler](cli.md) checks source before a build or run.

In a disposable worker with an external deadline, import `analyze` from `/tools/blood-front.js` and await `analyze(source)`. It returns `outline` and `symbols`. Each symbol has a kind, name, one-based line and column, and a half-open UTF-8 byte range from `start` to `end`. Columns count Unicode code points. A declaration range may start with attributes. The adapter throws on parser diagnostics, input over 64 KiB or runtime failure. Display results as plain text. The second entry point, `lower(source)`, returns instructions in traversal order for the BerkOS target.

## Rebuild

Run `tools/frontend-build` with Blood 0.0.25 on PATH, Node, GNU timeout and absolute clang and wasm-ld paths in BLOOD_CC and BLOOD_WASM_LD. The build uses the checksummed archive cached by `tools/build-utilities` under `.local/utility`, or a local 0.0.25 checkout named by BLOOD_SOURCE. It copies the compiler and dependencies into a disposable workspace under `.local/cli-front`. Keep the Anomaly MIT and Unicode V3 notices from `programs/cli/frontend/` with distributions.

The package manifest grants the upstream compiler dependency its required .Net capability at build time. The build verifies that the only Wasm import is `env.berkos_record`, which copies borrowed text during each callback. The module has a 128 MiB linear memory ceiling and no filesystem or network imports.

## Local use on 2026-12-28

Node ran the public adapter with fetch backed by the local Wasm file. The upstream parser and surface files produced 62 and 68 outline entries respectively. The VT bridge and frontend source also parsed. A missing operand after a Unicode string reported the closing brace’s column. Unclosed braces and excessive nesting produced upstream diagnostics. Exactly 65,536 bytes parsed and a 65,538-byte string was refused. A function returning false for u32 passed syntax checking. Browser worker integration was outside this check.

The outline-only build was 552,691 bytes with SHA-256 `1b3249521d49db115b85c268b761596d28827009236adb0442d9cd16043c3a99`. See [the integrated build record](cli.md#build-record) for the current image.
