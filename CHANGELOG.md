# Changelog

All notable changes to the `dolfly/mili-tts` fork are recorded here.

Upstream `kevinzhow/mili-tts` is tracked unmodified on the `main` branch
(`git pull upstream main` fast-forwards it). The `dev` branch carries this fork's
changes and releases; every change below ships on `dev` and is released under a
`v<upstream>-dolfly.<n>` tag (e.g. `v0.2.0-dolfly.1`).

## [0.2.0-dolfly.1] - 2026-12-31

First fork release. No engine or frontend code changes; this release adds a
reproducible WebAssembly build and its release pipeline so downstream (folio)
can pin a concrete version and checksum instead of building from source.

### Added

- `scripts/build-wasm.mjs`: builds the two WebAssembly variants of `mili-web`
  without needing the model files (weights load at runtime). Emits flat under
  `dist/` `mili_web_simd128_bg.wasm` + `mili_web_simd128.js` and
  `mili_web_relaxed-simd_bg.wasm` + `mili_web_relaxed-simd.js`, plus a
  `checksums.sha256`. Each pair is variant-named via `wasm-bindgen --out-name` so
  the GitHub Release can attach them side by side and the glue references its own
  `*_bg.wasm`. The cargo and wasm-bindgen invocations match upstream
  `web/build.mjs`, so the variants stay aligned with what the demo page serves.
- `Makefile` with `wasm` (both variants) and `native` (builds the native
  `zh-frontend` binary with `-C target-cpu=native`) targets.
- `.github/workflows/wasm-release.yml`: builds both variants + checksums in CI,
  uploads them as an artifact, verifies the build config (see below), and, on a
  `v*` tag, publishes them to a GitHub Release.

### Build configuration (three pitfalls locked in)

1. **`wasm-bindgen = "=0.2.130"`** is pinned in `web/wasm/Cargo.toml`
   (already upstream). `jieba-rs ^0.2.126` resolves to `0.2.131`, which conflicts
   with `chibi-tts =0.2.130` and fails with `failed to select a version for
   wasm-bindgen`; the CI `checks` job asserts the pin stays in place.
2. **Native build switch.** A default `cargo build --release` synthesizes at
   ~8.6x real time; `-C target-cpu=native` reaches ~15.8x (measured on Intel
   Xeon E3-1241 v3, DO-829). The `Makefile` `native` target is the switch; it
   applies to native Rust builds in this repository. The WebAssembly target uses
   the SIMD feature flags in `scripts/build-wasm.mjs` and must NOT get
   `target-cpu=native`.
3. **`v0.2.0` ships no prebuilt binaries** — its 12 release assets are all GGUF
   weights. The WebAssembly module must be built from source; this repository's
   CI now does exactly that.

### License

- `LICENSE` and `NOTICE` are kept byte-for-byte identical to upstream (Apache-2.0);
  the CI `checks` job fails if `dev` ever alters them.
- Fork changes are declared in this file. Generated audio is **not** redistributed
  (upstream issue kevinzhow/mili-tts#24 is still unanswered); this repository ships
  only source code and the WebAssembly module.
