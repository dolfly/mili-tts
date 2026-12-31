# Build & release design

This fork exists to give folio a pinnable, checksum-verified WebAssembly build of
mili-tts, without vendoring the module into the folio repository.

## Branch model

| Branch | Role | Rules |
| --- | --- | --- |
| `main` | upstream mirror | Tracks `kevinzhow/mili-tts` `main`; fast-forward only (`git pull upstream main`), no local commits. |
| `dev` | fork changes + releases | Branches from `main`, carries `CHANGELOG.md`-documented changes, tagged `v<upstream>-dolfly.<n>` for releases. |

Upstream sync: `git checkout main && git pull upstream main`, then merge `main`
into `dev`. `LICENSE`/`NOTICE` must stay identical to `main`; the CI `checks` job
enforces this.

## What gets built

`mili-web` (`web/wasm`) is a single WebAssembly module that bundles the Mandarin
frontend, `mili-yomi-zh`, and the voice model runtime. Model weights are GGUF files
loaded at runtime, so the module itself needs no model files to compile.

Two variants are produced, matching upstream `web/build.mjs`:

| Variant | `-C target-feature` | `--out-name` | Used on |
| --- | --- | --- | --- |
| `simd128` | `+simd128` | `mili_web_simd128` | Any browser with WebAssembly SIMD |
| `relaxed-simd` | `+simd128,+relaxed-simd` | `mili_web_relaxed-simd` | Chromium / WebView2 (relaxed SIMD) |

Each variant is a pair of files, emitted flat under `dist/` so a GitHub Release
can attach them side by side (release assets are keyed by basename):

- `mili_web_simd128_bg.wasm` + `mili_web_simd128.js`
- `mili_web_relaxed-simd_bg.wasm` + `mili_web_relaxed-simd.js`
- `checksums.sha256`

The `*_bg.wasm` is the compiled module and the `.js` is the `wasm-bindgen
--target web` glue. `wasm-bindgen --out-name` is what gives each pair a
variant-distinct name and makes the glue reference its own `*_bg.wasm`.

## Pipeline

1. `scripts/build-wasm.mjs` runs, per variant:
   - `cargo build --locked --release --target wasm32-unknown-unknown --target-dir ...`
     with the variant's `-C target-feature` and `--remap-path-prefix` for
     reproducible paths;
   - `wasm-bindgen --target web --no-typescript --remove-name-section
     --remove-producers-section --out-name <variant>` on the resulting `.wasm`;
   - It copies the `.wasm` + glue into `dist/` (flat, variant-named) and writes
     `dist/checksums.sha256`.
2. CI (`.github/workflows/wasm-release.yml`):
   - `build` job: runs the script, verifies `sha256sum --check`, uploads
     `dist/` as an artifact (runs on PR, push to `dev`, tag).
   - `checks` job: asserts `wasm-bindgen = "=0.2.130"` is pinned, `LICENSE`/`NOTICE`
     are unchanged against `origin/main`, and the `native` build switch compiles.
   - `release` job (tag `v*` only, `needs: [build, checks]`): downloads the artifact
     and publishes it to a GitHub Release via `gh release create`, attaching both
     `*_bg.wasm`, both `.js` glue files, and `checksums.sha256`.

## How folio pins a version

folio references a release tag (e.g. `v0.2.0-dolfly.1`), downloads the
`mili_web_relaxed-simd_bg.wasm` + `mili_web_relaxed-simd.js` (or the
`mili_web_simd128_*` pair), and verifies them against `checksums.sha256`.
No model weights are distributed here; folio sources weights separately per the
upstream license.
