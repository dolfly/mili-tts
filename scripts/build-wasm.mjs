// Builds the two WebAssembly variants of mili-web without needing the model files:
// the module is the frontend + mili-yomi-zh + voice model; weights are loaded at runtime.
//
//   node scripts/build-wasm.mjs [out-dir]
//
// Emits, flat under `out-dir` (default `dist/`), one pair per variant:
//   mili_web_simd128_bg.wasm     + mili_web_simd128.js       (feature +simd128)
//   mili_web_relaxed-simd_bg.wasm + mili_web_relaxed-simd.js (feature +simd128,+relaxed-simd)
//   checksums.sha256
//
// Files carry the variant in their name so a GitHub Release can attach them
// side by side (gh release create keys assets by basename). Each glue `.js`
// references its own `*_bg.wasm` by that name via `--out-name`.
//
// The cargo and wasm-bindgen invocations match upstream web/build.mjs so the two
// variants stay aligned with what the demo page serves.
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = resolve(fileURLToPath(new URL("..", import.meta.url)));
const WASM = join(ROOT, "web/wasm");
const OUT = resolve(process.argv[2] ?? join(ROOT, "dist"));
const WORK = join(WASM, "target", "wasm");
const CARGO = process.env.CARGO_HOME ?? join(homedir(), ".cargo");

// variant name -> { feature: -C target-feature string, outName: wasm-bindgen --out-name }
const variants = {
  simd128: { feature: "+simd128", outName: "mili_web_simd128" },
  "relaxed-simd": { feature: "+simd128,+relaxed-simd", outName: "mili_web_relaxed-simd" },
};

rmSync(OUT, { recursive: true, force: true });
mkdirSync(OUT, { recursive: true });

/** Copies a file to `out-dir/name` and records its sha256. */
function add(src, name) {
  const bytes = readFileSync(src);
  writeFileSync(join(OUT, name), bytes);
  return { name, hash: createHash("sha256").update(bytes).digest("hex") };
}

const checksums = [];
for (const [variant, { feature, outName }] of Object.entries(variants)) {
  const target = join(WORK, variant);
  const bindgen = join(WORK, `${variant}-bindgen`);
  execFileSync("cargo", ["build", "--locked", "--release", "--target", "wasm32-unknown-unknown", "--target-dir", target], {
    cwd: WASM,
    stdio: "inherit",
    // Panic messages name source files; without this they would name the builder's home folder.
    env: { ...process.env, RUSTFLAGS: `-C target-feature=${feature} --remap-path-prefix=${CARGO}=/cargo --remap-path-prefix=${ROOT}=/mili-tts` },
  });
  execFileSync("wasm-bindgen", ["--target", "web", "--no-typescript", "--remove-name-section", "--remove-producers-section", "--out-name", outName, "--out-dir", bindgen,
    join(target, "wasm32-unknown-unknown/release/mili_web.wasm")], { stdio: "inherit" });

  const wasm = add(join(bindgen, `${outName}_bg.wasm`), `${outName}_bg.wasm`);
  const glue = add(join(bindgen, `${outName}.js`), `${outName}.js`);
  checksums.push([wasm.hash, wasm.name], [glue.hash, glue.name]);
}

writeFileSync(join(OUT, "checksums.sha256"), checksums.map(([h, n]) => `${h}  ${n}`).join("\n") + "\n");
console.log(`Wrote ${checksums.length} files to ${OUT}`);
for (const [hash, name] of checksums) console.log(`${hash}  ${name}`);
