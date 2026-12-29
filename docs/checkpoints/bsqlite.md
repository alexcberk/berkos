# bsqlite in BerkOS

The browser runs Anomaly’s unmodified Blood v0.0.25 `pkg/bsqlite/cabi` package.
The local workspace selects only bsqlite and its ABI. The Wasm has no imports.
The adapter fetches the sibling binary without credentials on each invocation.
Run it in a disposable worker with a hard deadline. The linker caps linear
memory at 128 MiB, but joins and sorts can still consume substantial CPU before
the first row appears.

The [public integration](browser-port.md#real-sessions) uses the curated
30-entry catalog. Its process grant allows 8 MiB for an uploaded database
and 64 KiB for the query. The larger limit below describes the standalone
adapter. The local verification section predates curation.

## Interface

Import `run` and `databaseBytes` from `public/tools/bsqlite.js`.

- `await run({query, catalog, database})` returns `{columns, rows, truncated}`.
  Names and cell values are strings. NULL displays as `NULL` and blobs as
  `X'00ffaa'`. Errors reject the promise.
- Supply either a trusted catalog or a nonempty SQLite 3 `Uint8Array` up to
  16 MiB. A supplied file takes precedence. Only a copy enters Wasm. The
  engine opens the snapshot with BSQLITE_OPEN_READONLY. No changes persist.
  Use a checkpointed UTF-8 database. Sidecar journals and WAL files are absent.
- `await databaseBytes(catalog)` returns an independent SQLite `Uint8Array`.
  A private writer creates the same snapshot used by default queries. All
  values use parameter binding. The `projects` columns are nullable TEXT in
  this order — `id`, `title`, `category`, `kind`, `company`, `period`, `summary`,
  `detail`, `url`, `action`, `type`, `art`, `report`. Missing kind falls back to
  category. Other missing values become SQL NULL.

Use one read-only statement that returns columns, without parameters. Try
`SELECT category, count(*) AS n FROM projects GROUP BY category ORDER BY n DESC`.
The SQL and each catalog field are limited to 64 KiB UTF-8. Results allow 64
columns, 500 rows and 262,144 UTF-16 units including one separator per cell.
Text and names clip at 4,096 bytes and blobs at 2,048 bytes. Clipping or
omitting rows sets `truncated`. SQL time uses the worker’s UTC clock at query
start. See upstream `pkg/bsqlite/README.md` for SQL coverage. Recursive CTEs,
RIGHT/FULL joins, ATTACH and EXPLAIN are unsupported.

## Rebuild and distribution

Put Blood 0.0.25 on PATH. Set BLOOD_CC and BLOOD_WASM_LD to absolute paths
for clang and wasm-ld. Run `tools/build-utilities bsqlite` with Bash, timeout, Node and
shasum. Set BLOOD_SOURCE to use an unpacked Blood tree, or let the builder
fetch the pinned release. Scratch builds use `.local/utility`.

Distribute the upstream MIT license (Copyright © 2026 Anomaly), third-party
notices and Unicode License V3 (Copyright © 1991–2026 Unicode, Inc.) with the
binary. The release files are LICENSE, THIRD-PARTY-NOTICES.md and
UNICODE-LICENSE.txt at the Blood source root.

## Local verification

On 2026-12-28 Node loaded the built module using a local file response.
Grouping the catalog returned six categories and 48 projects. Native SQLite
reported `ok` for integrity_check on the 28,672-byte export. An independent
SQLite file returned a signed 64-bit maximum integer, an apostrophe, emoji
and a blob intact. UPDATE failed and both the input bytes and file checksum
were unchanged. A catalog cross join stopped at 500 rows. Browser UI and
worker termination are separate integration checks.
