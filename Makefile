# Build targets for the dolfly/mili-tts fork.
#
#   make wasm     - build the two WebAssembly variants (simd128 / relaxed-simd) + checksums
#   make native   - build the native zh-frontend binary with -C target-cpu=native
#
# `native` is the build switch that lifts synthesis from ~8.6x to ~15.8x real time
# on a host CPU (measured on Intel Xeon E3-1241 v3, see CHANGELOG.md). It applies to
# any native Rust build in this repository; the WebAssembly target uses the SIMD
# feature flags in scripts/build-wasm.mjs instead and must NOT get target-cpu=native.

.PHONY: wasm native

wasm:
	node scripts/build-wasm.mjs

native:
	RUSTFLAGS="-C target-cpu=native" cargo build --release --manifest-path zh_frontend/Cargo.toml --bin zh-frontend
