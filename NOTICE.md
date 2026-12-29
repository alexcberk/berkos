# BerkOS source and credits

BerkOS is Alex C. Berk's personal portfolio and software project. No
general license is granted here for the original BerkOS code, writing,
portrait, artwork, branding or other portfolio material. The projects,
employer names, trademarks, screenshots and episode artwork belong to
their respective owners. Contact [Alex Berk](https://alexcberk.com/) for
permission to reuse original portfolio materials.

The six game pages in [play](public/play) are local web editions of Alex’s
Spawn projects. The source games and standalone art packs are separate
from this repository. Saber Budokai uses original characters built on a
CC0 MakeHuman base. Unwrapped uses Grandstander glyphs under the
[SIL Open Font License](public/play/unwrapped/Grandstander-OFL.txt).

## Browser and tools

- Blood Browser 0.1.12 is distributed under the
  [Context.dev and contributors MIT license](public/guest/credits/Browser-MIT.txt).
  Keep its [third-party notices](public/guest/credits/Engine-notices.txt)
  and [Unicode license](public/guest/credits/UNICODE-LICENSE.txt).
  The [BerkOS port](https://github.com/alexcberk/blood-browser/tree/berkos/ports/berkos)
  provides the network and display adapters.
- [Live Spawn](https://github.com/alexcberk/blood-browser/tree/live-spawn/experiments/port)
  uses a second build based on Blood Browser 0.1.12 and Blood 0.0.21.
  The same project MIT licenses apply. Keep its
  [engine notices](public/guest/credits/Live-engine-notices.txt),
  [library notices](public/guest/credits/Live-Blood-notices.txt) and
  [Unicode notices](public/guest/credits/Live-Blood-Unicode.txt).
  Its Wisp, policy and direct network adapters use modules from
  [unkernel](https://github.com/pithings/unkernel/tree/8c60aa603a3e57e385b2abc7217702faf9a6cf81/js)
  under the [MIT license](public/guest/credits/unkernel-MIT.txt).
  The [asset builder](tools/browser/live-assets.mjs) adds a handshake
  callback to the Wisp client to request a one-use relay ticket.
- The launcher uses [Switchblade 0.1.4](https://github.com/anomalyco/switchblade/tree/2cd7926839a9ab99623f10ce395c1d8470f73abb)
  and its icon under the [Anomaly MIT license](public/guest/credits/Switchblade-MIT.txt).
  It uses Blood 0.0.26 under the [same terms](public/guest/credits/Blood-MIT.txt).
  Keep the [0.0.26 library notices](public/guest/credits/Switchblade-Blood-notices.txt).
- Blood 0.0.25, its standard library, compiler frontend and utilities
  carry the [Anomaly MIT license](public/guest/credits/Blood-MIT.txt)
  and [third-party notices](public/guest/credits/Blood-notices.txt).
  Keep the license files beside the ported programs.
- The browser's Public Suffix List table remains under
  [MPL 2.0](public/guest/credits/MPL-2.0.txt). Its
  [source](public/guest/credits/suffixes.blood) and
  [generator](public/guest/credits/psl.py) accompany the binary.
- The HTTP transport uses the unmodified ipaddr.js 2.5.0 library.
  Its [MIT notice](tools/transport/ipaddr.LICENSE) accompanies the source.

## Fonts

The desktop includes [Inter](public/assets/fonts/inter.txt),
[Instrument Serif](public/assets/fonts/instrument-serif.txt),
[Spline Sans Mono](public/assets/fonts/spline-sans-mono.txt) and
[Caveat](public/assets/fonts/caveat.txt). The browser uses a
[Liberation Sans subset](public/guest/credits/OFL.txt) and
[a Lato subset](public/guest/credits/Lato-OFL.txt). Each linked file
contains the applicable copyright notice and SIL Open Font License.

See the [engine inventory](docs/checkpoints/browser-credits.md) and
[visitor-facing credits](public/guest/sources.html) for upstream sources.
