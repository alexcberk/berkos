# Offline Blood reference

The browser loads the guide JSON on the first guide request. Version and starter
need only the JS module. The JSON contains the release's MIT license and stdout
from `blood guide list` and every topic in its JSON index, including overview
and std. The upstream text describes the full native toolchain. Some commands
and flags in those examples may be unavailable in BerkOS.

From the repository root, regenerate with the extracted v0.0.25 release
(`blood` and `LICENSE` together) in `.local/browser/blood`, or pass its directory
as the first argument to the script.

```sh
CI=1 timeout -k 2 8 node tools/cli/reference.mjs </dev/null
```

The generator checks the complete version string, limits each output to 32 KiB
and caps the combined asset at 128 KiB. All 17 pages and the default invocation
matched native stdout byte for byte with a local file backing the JS fetch.

`starter('garden')` creates a single file for the BerkOS integer entry point.
The unmodified file passed `blood load .` and `blood check` in a scratch
package. Native `blood run` requires a unit or u8 entry point. For the native
run only, I renamed main to result and appended
`pub fn main() -> u8 { result().to_u8() }`. The process exited with 42 using
the host Clang. The bundled Wasm compiler lacks the native macOS target.
