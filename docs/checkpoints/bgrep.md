# bgrep 0.1.9 in BerkOS

The build selects `parse_engine`, `find_nl_in`, `crlf_text_end` and `regex_line_is_match` from Anomaly’s `apps/bgrep`. A Blood loop compiles one Unicode pattern with `pkg/regex` and runs the verifier on each line. It skips the CLI, file walker, PCRE mode and literal fast paths.

Import `/tools/bgrep.js` and await `run({input, query})`. Each argument is limited to 128 KiB in UTF-8. The result contains matching lines with LF endings, including a final LF for an unterminated match. CRLF is normalized. No matches yield an empty string. Invalid or unsupported patterns throw. Use inline flags such as `(?i)`. No line numbers or multiline search. Newline patterns cannot match a line separator.

## Build and operation

Run `tools/build-utilities bgrep` with Blood 0.0.25 on PATH, Node, GNU timeout and absolute paths to clang and wasm-ld in BLOOD_CC and BLOOD_WASM_LD. The build fetches the pinned Blood release unless BLOOD_SOURCE names a local copy. The script copies sources to a temporary workspace under `.local/utility` and builds with two jobs. Keep the Anomaly MIT and Unicode V3 notices in `programs/tools/bgrep/` with distributions.

The shared loader fetches the Wasm image on demand. Run it in a disposable worker with an external deadline. The only Wasm import is `env.berkos_output`, which copies the result before Blood releases it. There is no filesystem access. Input limits do not bound processing time or peak memory.

## Local use on 2026-12-28

On macOS, Node ran the public module with fetch backed by the local Wasm file. The query `^## .+` returned the Interaction evidence and Distribution headings from the Blood Browser checkpoint. A case-insensitive anchored alternation matched CAFÉ and numbered lines across CRLF and LF. An unclosed bracket threw. Searching 65,536 lines of `a` plus LF returned all 131,072 bytes. A 131,073-byte input was refused. Worker deadlines and desktop integration were outside this check.

Original Wasm SHA-256 before the common memory limit was applied to all five tools — `a2b46b43ca3e35ddaf412f5cb3eda4ee3a3c9118a4497c366558b87bf13991c8`.
