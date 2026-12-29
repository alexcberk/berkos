# Process monitor on Blood VT

The worker imports `public/tools/vt.js` and calls `await run({processes, columns, rows, selected})` with a supervisor list, 30–120 columns, 8–48 rows and a zero-based selection. The result contains `lines` of styled text runs and `first`, the process index at screen row 2 (zero-based). The last two rows hold details and shortcuts. For touch, map row y to `first + y - 2` only in the list and within the process count.

The adapter copies up to 32 records and 16 UTF-8 bytes per name. Blood draws the table in a fresh `terminal.Grid`, encodes it with `terminal.diff`, feeds the ANSI bytes to `vt.Terminal` and walks its snapshot. The only Wasm import is `env.vt_run`, which copies text and styles into the current frame. The adapter exposes truecolor as six-digit CSS hex and preserves bold. Grants are decimal permission masks. Below 42 columns the selected process's mask appears in the detail row. From 62 columns the table includes state and pages, with totals below.

The worker reuses its instance and input buffer. Each frame is independent. The desktop owns keyboard and touch events, focus, refresh, sizing and worker termination. This port has no host TTY, PTY, shell execution or general-purpose ANSI input endpoint.

## Build and distribution

Use [Anomaly Blood v0.0.25](https://github.com/anomalyco/blood/tree/v0.0.25) with the matching compiler on PATH, local LLVM tools and GNU timeout. From the repository root run

```sh
export PATH="$PWD/.local/browser/blood:$PATH"
export BLOOD_SOURCE="$PWD/.local/browser/language"
export BLOOD_CC="$PWD/.local/browser/llvm/bin/clang"
export BLOOD_WASM_LD="$PWD/.local/browser/llvm/bin/wasm-ld"
tools/build-utilities vt
```

`BLOOD_SOURCE` can be omitted to fetch the pinned release. The script copies unmodified packages into a disposable workspace under `.local/utility`, builds for wasm32-unknown-unknown with two jobs, and checks the import list before installing the module. The terminal package declares Env for its host path. No OS services are imported by the linked program.

Distribute Anomaly's 2026 MIT license, Unicode License V3 and [upstream third-party notices](https://github.com/anomalyco/blood/blob/v0.0.25/THIRD-PARTY-NOTICES.md) with the image. Include the Ghostty attribution for VT capability, color and Kitty tables and the notcurses attribution for terminal subcell tables. Shared desktop credits are maintained separately.

## Local evidence, 2026-12-28

Before the common memory limit, builds from both a local source and the exported path produced 922,818 bytes with SHA-256 `c68fcf1a8328f6014aa00ac5de09be958d1463d41cf3f6a5a736cd5105ee7392`.

On the Mac in Node, file-backed fetch loaded the shipped supervisor and VT modules. Used the boot list and allocated one process per program via the supervisor ABI. With 10 entries and selection 7, the 30×8 frame started at index 5 and highlighted PID 39 (notes) in bold dark text on #76e2c1. The detail row showed grants 31 and pages 2. Inspected 42, 62 and 80 columns with the same selection. At 120×48, cycling selection for 100 frames in one instance showed 1,900,544 bytes of linear memory at frames 1, 50 and 100. This checks the rendering path only. Browser input and desktop integration were outside this check. No test suite ran.
