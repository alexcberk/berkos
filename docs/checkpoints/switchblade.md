# Switchblade in BerkOS

The [Switchblade 0.1.4 source](https://github.com/anomalyco/switchblade/tree/2cd7926839a9ab99623f10ce395c1d8470f73abb)
supplies the fuzzy matcher, typo correction, usage scoring, rank keys,
calculator, unit and time conversions, color parsing and icon.
The [Blood entry point](../../programs/tools/switchblade/main.blood)
adapts these parts to a freestanding WebAssembly target. BerkOS supplies
the panel, keyboard shortcuts, actions, clock and searchable entries.
The native application, system-wide shortcuts, clipboard history, extensions
and online exchange rates are outside this port.

## Run it

Press ⌘ K or Ctrl K, use the menu bar or run `switchblade` in Terminal.
Try `trm`, `20% off 150`, `3pm PST in EST` or `#c7313a`.
Enter opens a selection or copies a result. Use Actions for pins and links.
Press Escape to leave the actions list or dismiss the launcher.
An address opens in Blood Browser only after selection.

## Build

The desktop includes the compiled module. Rebuilding this tool needs
[Blood 0.0.26](https://github.com/anomalyco/blood/releases/tag/v0.0.26)
with its matching standard library, Clang and wasm-ld (23.1.6 here), Bash,
GNU timeout, Git, tar, sed, install and Node. Keep the separate 0.0.25
toolchain for the supervisor and shell.

```sh
timeout -k 5 120 tools/build-switchblade </dev/null
shasum -a 256 public/tools/switchblade.wasm
```

The [builder](../../tools/build-switchblade) fetches the pinned commit.
Set `SWITCHBLADE_SOURCE` to a local repository containing that commit
to build offline. It extracts the pure helpers used by the port and
checks the module’s import and entry point. Both build routes on macOS
produced 393,500 bytes with SHA-256
`efc070a88ed9d9b913af7c6b2f3898761ab0adef81bcda1e16b84dd8011b4c94`.
Preserve the [notices](../../public/guest/sources.html#switchblade).

## Process and storage

The desktop owns one worker while the panel is open. Kernel kind 17
reserves four pages for messages. Its grant is 23, covering IPC,
public read, personal read and the window port. The worker handles a
home listing and lookup requests. It returns file metadata and search
results. File contents stay out of the index. The desktop opens a selected
file through the same routes as Files. The [compiled supervisor proof](compiled-dispatch.md)
covers the grant. The JavaScript adapter and upstream search logic are
outside that proof.

Each query runs in a fresh instance with a 64 MiB memory ceiling and one
output import. The bridge accepts a 1 KiB query, a 192 KiB index, 8 KiB
of usage data and the current time and offset. Results identify rows by
index and carry a 64-bit UTF-8 highlight mask. Only the newest query can
replace the list. Search covers up to 512 recent BerkOS home files when
the directory listing fits in the worker grant. Files remains available
for the full directory.

Pins and up to 64 recent launches of static entries stay in local storage
on this origin. The launcher excludes typed queries, arbitrary addresses,
dynamic window titles and file names from this history. The normal shell
history still includes commands typed in Terminal during the session.

## Observed on 2026-12-29 UTC

- Terminal opened the panel with a query. Searching for `hello.blood`
  opened the source in Vim. Choosing `hello` ran the executable.
- Opening a saved note by name showed its original text. Entering an
  address opened Example Domain in Blood Browser. Pinning SkyLine,
  reopening the panel and unpinning it worked.
- The calculator returned 120 for `20% off 150` and copied the result.
  The temperature conversion returned 22.2222 °C and the time conversion
  returned 6:00 PM EST. The color swatch matched the displayed hex value.
- Activity Monitor showed the four-page worker while the panel was open.
  Dismissing it freed the slot. An immediate Enter during startup still
  opened the selected item. Enter after a search opened Professional.
- Desktop and narrow browser windows showed all four profile links in
  order. The credits panel exposed seven sections. Each local notice,
  font license, source link and the full credits page matched the files
  on disk. Narrow widths used a resized desktop browser.
