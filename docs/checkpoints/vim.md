# Modal editor for Blood programs

Each dedicated worker imports `run` from `public/tools/vim.js`. Open with `await run({text})`, then send one `{key}` (KeyboardEvent.key) or `{paste}` per call. Opening resets the buffer, register, search and undo history. Paste inserts literal text only in insert mode.

The result contains the full `text`, a UTF-16 `cursor` offset, `mode` (normal, insert or command), and `command` without its `prefix` (`:` or `/`). Display the prefix only in command mode. Show `message` when present. The host handles `save`, `quit`, `saveQuit`, `forceQuit`, `saveIfChangedQuit` and `saveCopy`. It tracks the last successful save, guards dirty quits and keeps the worker alive if a write fails.

## Keys

- Move with h j k l, arrows, Home End, 0 ^ $, w b e, gg G.
- Enter insert mode with i a I A o O. Use Enter, Tab, Backspace, Delete and ordinary text. Escape returns to normal mode.
- Replace one character with r followed by the replacement. Use s to substitute in insert mode. Delete with x, dd, dw and D or d$. Change with cw, cc and C or c$. Use yy, yw and y$ to copy a line, word or rest of line. Put after with p or before with P. Use u to undo one change, including a whole insert session.
- Type / followed by literal text and Enter. Search wraps and matches case. Repeat with n. Backspace edits the prompt and Escape cancels it.
- Use `:w` to save and `:w name` to write a new copy in /home. The copy leaves the original buffer active. Use `:wq` to save and quit. Use `:x` or ZZ to save only if changed and quit. Use `:q` to quit a clean buffer and `:q!` or ZQ to discard changes.

The editor moves by Unicode scalar and treats CRLF as one line break. Enter and open-line commands follow the first newline style, defaulting to LF. Word motions group non-ASCII scalars with letters. The MVP has one register, one undo level, no counts and no regular expressions. The buffer holds 65,536 UTF-8 bytes. Oversized opens throw. Oversized edits leave the buffer unchanged and return a message. Prompts hold 256 UTF-8 bytes.

## Build and local check

Use Blood 0.0.25 with its matching standard library and the shared utility builder.

```sh
CI=1 timeout -k 4 145 tools/build-utilities vim </dev/null
```

The original Blood implementation has no Vim dependency. The Wasm module exports `vim_run` and has zero imports. Its memory section declares a maximum of 2,048 pages. The adapter allocates the state, text, undo, register, command, search and input buffers once per worker. See the [integrated checkpoint](cli.md) for public use and [E1](editor-proof.md) for buffer and storage bounds.

On macOS in Node, file-backed fetch loaded the shipped module. In an in-memory copy of `programs/cli/hello.blood`, searching for `world`, using cw and pasting `BerkOS 🌍` changed the greeting. Escape and :wq returned `saveQuit`. Undo restored the original greeting. Also checked line copy and deletion, CRLF editing, search wraparound and rejection of edits at the buffer and prompt limits. This check did not exercise the terminal, physical keyboard, touch or actual file writes.
