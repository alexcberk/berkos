# Blood Browser engine attribution

The [guest credits](../../public/guest/sources.html) cover the source dependencies of the direct `wasm32-unknown-unknown` port. This inventory comes from manifests and source files. It does not establish which functions survive linking.

## Source revisions

- [Blood Browser v0.1.12](https://github.com/context-dot-dev/blood-browser/tree/a14972a33970b607dfe22ae0657918fe6bc9c643) supplies the engine, its MIT license and the notices in [THIRD-PARTY.md](https://github.com/context-dot-dev/blood-browser/blob/a14972a33970b607dfe22ae0657918fe6bc9c643/THIRD-PARTY.md). The inspected source archive has SHA-256 `1aea3a07ee2d95ef5e83ea8ffa7bc0ca64c96b98322d036dfe2c55acd2d84452`.
- Our [freestanding lockfile](../../tools/browser/package.lock) pins [Blood v0.0.25](https://github.com/anomalyco/blood/tree/427981f4d5a53da52eaa1f70b75170bd23c2de46). Its [MIT license](https://github.com/anomalyco/blood/blob/427981f4d5a53da52eaa1f70b75170bd23c2de46/LICENSE) matches the browser’s `pkg/webcrypto/LICENSE` byte for byte. The lock includes Brotli, color, image, XML, HTML, HTTP, schedule, TLS and TLS I/O. The [Blood notices](https://github.com/anomalyco/blood/blob/427981f4d5a53da52eaa1f70b75170bd23c2de46/THIRD-PARTY-NOTICES.md) are included in full.

Upstream Blood Browser 0.1.12 targets Blood 0.0.21. The port builds with the [0.0.25 SDK](https://github.com/anomalyco/blood/releases/tag/v0.0.25), its standard library and its four matching packages. The [preparation step](../../tools/browser/prepare.mjs) copies the pure cookie-site helper out of the native jar and adjusts four field visibility declarations in CSS and DOM. Both are confined to the disposable build directory.

## What to keep with the port

The port also uses [web.ttf](https://github.com/context-dot-dev/blood-browser/blob/a14972a33970b607dfe22ae0657918fe6bc9c643/tests/corpus/assets/web.ttf), a renamed Latin subset of Lato from the test corpus. Retain [Lato-OFL.txt](../../public/guest/credits/Lato-OFL.txt) alongside the separate Liberation Sans notice.

Ship [credits](../../public/guest/credits/) beside the page. Fonts and layout use the fallback font and Unicode data. Paint depends on AVIF, so the Alliance for Open Media notice applies. Engine notices include the source headers for fdlibm and Khronos, Arm attribution, W3C counter styles, and BSD terms for [WHATWG source code](https://github.com/whatwg/html/blob/main/LICENSE) and [web-platform-tests](https://github.com/web-platform-tests/wpt/blob/master/LICENSE.md) bindings.

The HTTP device uses [ipaddr.js 2.5.0](../../tools/transport/ipaddr.cjs) under its [MIT notice](../../tools/transport/ipaddr.LICENSE). The [public port](https://github.com/alexcberk/blood-browser/tree/berkos/ports/berkos) includes the network adapter and worker interface.

`pkg/net/psl.blood` reads `SUFFIXES`. Preserve the exact [table](https://github.com/context-dot-dev/blood-browser/blob/a14972a33970b607dfe22ae0657918fe6bc9c643/pkg/net/suffixes.blood) and [generator](https://github.com/context-dot-dev/blood-browser/blob/a14972a33970b607dfe22ae0657918fe6bc9c643/tests/net/psl.py) with [MPL 2.0](https://www.mozilla.org/media/MPL/2.0/index.815ca599c9df.txt). The table SHA-256 is `044bdccc7c67bbe1557d3fdfe203dc8f4252ff59916306f7c8063313bb5ee081`. If the build changes the table, publish the changed source and update the page.

The direct engine target excludes the app service, Linux, unkernel, BusyBox, glibc, MinGW, website assets and other test fixtures. Keep the old distribution’s notices and source access wherever that distribution is still offered. Recheck dependencies if the toolchain, package pins or linked runtime change.
