# C1 · Editing and running Blood inside BerkOS

On 2026-12-28 UTC we used the public [Terminal](https://two.alexcberk.com/terminal)
in Chromium on the Mac. The first release with a compiler and editor was
`f23509e`. The subsequent release `980dfe2` added write-copy, more keys and
recovery under the original file extension. All files in these sessions
were disposable and local to the browser.

## Try it

1. Run `ls` and `./hello` in Terminal. The program prints `Hello, world!`.
2. Run `vim hello.blood`. Type `/world`, press Enter, type `cwCharleston`
   and press Escape. Type `:w greeting.blood` and press Enter to save a copy.
   Use `:q!` to leave the original alone.
3. Run `blood check greeting.blood`, then `blood build greeting.blood`
   and `./greeting`. The new executable prints `Hello, Charleston!`.
4. Run `blood new answer`, `blood map answer.blood`,
   `blood show answer.blood area` and `blood run answer.blood`.
   The two-function starter returns 42. Use `blood guide list` for the
   local reference. The guide includes native features beyond the commands
   listed by `blood help`.

The [editor keys](vim.md) appear in both `vim --help` and the Keys panel.
Files opens a source in Vim and runs an executable in a new Terminal.
A link to Terminal cannot supply a filename or launch a command.

## What runs

- The Blood shell parses the command line. The Terminal host resolves
  paths in the flat home directory. A separate supervised worker handles
  a command, or stays alive for an editor session. Its grant excludes
  personal files and networking. Terminal reads and writes the named
  records for it.
- The [source frontend](blood-front.md) uses the upstream Blood parser.
  The [semantic bridge](../../programs/cli/semantic/main.blood) resolves
  definitions, checks signatures and bodies, runs upstream ownership
  analysis in dependency order and attempts BIR planning. It accepts up
  to 128 nonrecursive function declarations, with selected standard I/O
  declarations from the pinned source. A successful semantic check can
  still use features the local target cannot compile.
- [Lowering](../../programs/cli/frontend/lower.blood) traverses the parsed
  tree in Blood. [The BerkOS target](../../public/tools/blood-code.js)
  emits Wasm instructions in JavaScript. Its subset includes functions,
  local bindings, conditionals, checked signed 64-bit arithmetic, integer
  comparisons, booleans, strings and selected Stdio output. A zero-argument
  main may return unit, i64 or bool. The integer starter uses this local
  convention. The native entry-point difference is described in
  [the reference notes](blood-reference.md).
- Built executables have one fixed 64 KiB memory and one function import,
  `env.write_out`. The worker accepts up to 64 KiB of output. A home
  executable receives no filesystem, network or process port. A command
  can be canceled and its worker terminated. There is no native package
  installer, host shell, full standard library or LLVM backend in the page.
- The [seed](../../tools/cli/seed.mjs) builds [hello.blood](../../programs/cli/hello.blood)
  through the same semantic and code generation path. It embeds the
  resulting bytes and source in [hello.js](../../public/system/hello.js).
  The first home upgrade inserts both records together when both names
  are unused. Clearing site storage removes local work.

## Observations

**Local compiler and storage.** The native Blood CLI and the 109-byte
BerkOS image printed the same greeting. The local browser loaded the
133-byte source and ran the executable. After changing the greeting to
Charleston, `:q` refused the dirty quit, `:wq` saved and a build produced
114 bytes. Running the saved image after reload printed the edit. Building
the two-function starter with `-o meaning` produced a 145-byte executable
that returned 42. A function returning `false` for `i64` produced
`type_mismatch` with expected and actual types. After replacing `false`
with `42` in Vim the program ran. Deleting the scratch executable and
reloading kept it deleted.

**Upgrades.** Used two separate loopback origins with the older desktop
at `d2b1adf`, then served the new build on the same origins. A 27-byte
note survived alongside the new pair. On the other origin a pre-existing
35-byte text file named `hello` survived, preventing the seed. Creating
`hello.blood` and trying to build over that note required a different
output name. The original note was still readable.

**Editing and recovery.** On the Mac, `vi`, line copy and put, deletion,
undo, search, change-word, replacement, substitution, `:x` and `ZZ`
worked in the editor. Changing one argument with `r9` and saving with
`ZZ` yielded 63. Replacing it with `s6`, Escape and `:x` restored 42.
Keep editing returned keyboard focus to the buffer. After ending the
eight-page Vim process in Activity Monitor, Export .blood downloaded
`Recovered answer.blood`. Its 141 bytes included the unsaved first line
and both functions. A separate Notes edit survived its own close prompt
and was readable from Terminal after saving.

**Conflicting writers.** Two editor windows started on the same source
at 390 × 844. The second saved Grace. The first still held Ada and
`:wq` left the buffer open with a revision warning. Saving it with
`:w /home/rescue.blood` succeeded. Running the original and copy printed
`Hello, Grace!` and `Hello, Ada!`. Both sources retained their own
greetings after reload.

**Public sessions.** The production CLI reported Blood 0.0.25, store
vintage `#e480e909`. Existing notes and TSV exports survived the upgrade.
The public check, run, build, reload and Files launch reproduced the
Charleston edit. The on-screen controls at 320 × 568 restored the
original source, which rebuilt to 109 bytes. The public starter ran,
listed `area` and `main` at lines 2 and 6 and displayed the function
body. On the final release, `open hello.blood`, `/world`, Enter, `rW`,
`:w greeting.blood` and `ZQ` preserved the original. The built copy
printed `Hello, World!`. At 320 × 568 another `vi` session changed the
starter to 8 × 7, saved with `:x` and returned 56. The public verification
profile was left with its original Hello World pair.

These were real browser sessions with a keyboard and pointer, including
clicks on the compact controls. Physical mobile keyboards, IME composition,
iOS Safari and a hardware boot were not exercised. [Five storage and
buffer lemmas](editor-proof.md) cover specific bounds and transition
rules. There is no formal claim for the compiler or editor as a whole.

## Build record

Use the [port toolchain](browser-port.md). With the matching Blood SDK
at `.local/browser/blood`, its compiler on PATH and the LLVM variables
set, run these commands from the repository root. The first command
populates the checksummed Blood archive used by the next two.

```sh
set -euo pipefail
export CI=1
timeout -k 4 145 tools/build-utilities vim </dev/null
timeout -k 4 130 tools/frontend-build </dev/null
timeout -k 4 195 tools/cli/semantic-build </dev/null
timeout -k 2 8 node tools/cli/reference.mjs </dev/null
timeout -k 2 12 node tools/cli/seed.mjs </dev/null
```

| Image | Bytes | SHA-256 |
| --- | ---: | --- |
| blood-front.wasm | 607725 | `692c7428f62029265ebe31b074427d8728b0590cc780c78c6099be7a41ff5d2e` |
| blood-semantic.wasm | 8911098 | `f8f396d33eb635258d4ef750bfb14b3d538fc3698eed67b1a38c654401421fb3` |
| vim.wasm | 15591 | `31a70ac7a2140661b54379c0e67443b6cd5e8a039757ab4e019b4787cc07a73f` |
| /home/hello | 109 | `4e5b8cabcc4bc23f0f3a669e8ebfc05b7ecd3fa7eb361a40c4a283ef4c2398ac` |
