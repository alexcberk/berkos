# E1 · Editor buffers and home revisions

On 2026-12-28 UTC, Z3 5.5.0 returned five `unsat` results for
[editor.smt2](../../proofs/editor.smt2). The modeled operations are in
[the Blood editor](../../programs/tools/vim/main.blood) and
[the disk adapter](../../public/system/disk.js) in release `980dfe2`.
Each query asks for a violation of one of the claims below.

```sh
timeout -k 2 8 z3 -T:6 proofs/editor.smt2 </dev/null
```

1. **Replacing text.** Assume ordered start and end offsets in a buffer of
   at most 65,536 bytes and an insertion of at most 65,536 bytes. All length
   calculations fit unsigned 32-bit words, including the results calculated
   before the size check. If the result fits, the suffix read ends exactly
   at the old size and the suffix write ends exactly at the new size. The
   insertion and the new cursor fit.
2. **Putting a line.** A line break has one or two bytes. If the preflight
   accepts a put, inserting the separator and then the register contents
   both fit. The second insertion is in bounds whether the register goes
   above the current line or below it.
3. **Entering a prompt.** Appending one UTF-8 scalar to a valid prompt
   increases its byte count without overflow. The editor accepts the
   increase exactly when there is space in the 256-byte prompt.
4. **Saving.** Two editors observe the same revision. The first commit
   advances the revision strictly, even when the clock does not advance.
   The same observation cannot authorize a second replacement. A write
   using revision zero can only create a record.
5. **Installing an executable.** Compare the source and destination in one
   transaction with the revisions recorded before compiling. An intervening
   write to either record prevents the install. With unchanged revisions,
   a destination must be empty or an executable of the same source.

These are integer bounds and transition lemmas. They assume valid input
ranges, nonnegative exact revision numbers, a serialized read/write
transaction, positive revisions on live records and no deletion followed
by recreation with a reused timestamp. The upper bounds are small enough
for the editor’s u64 arithmetic and its saved u32 words. The first
bit-vector formulation exceeded a six-second deadline. The integer
formulation checks the bounds on intermediate values explicitly. The
timeout contributes no result.

The lemmas do not establish that all commands produce valid offsets, that
a copy preserves the intended text, or that the host implements IndexedDB
correctly. See [the live sessions](cli.md) for the observed edits, conflict
recovery and executable results.
