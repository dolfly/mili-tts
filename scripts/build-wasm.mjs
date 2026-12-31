// Builds the two WebAssembly variants of mili-web without needing the model files:
// the module is the frontend + mili-yomi-zh + voice model; weights are loaded at runtime.
//
//   node scripts/build-wasm.mjs [out-dir]
//
// Emits, under `out-dir` (default `dist/`):
//   simd128/mili_web_bg.wasm + mili_web.js      (feature +simd128)
//   relaxed-simd/mili_web_bg.wasm + mili_web.js (feature +simd128,+relaxed-simd)
//   checksums.sha256
//
// The cargo and wasm-bindgen invocations match upstream web/build.mjs so the two
// variants stay aligned with what the demo page serves.
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { cpSync, mkdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = resolve(fileURLToPath(new URL("..", import.meta.url)));
const WASM = join(ROOT, "web/wasm");
const OUT = resolve(process.argv[2] ?? join(ROOT, "dist"));
const WORK = join(WASM, "target", "wasm");
const CARGO = process.env.CARGO_HOME ?? join(homedir(), ".cargo");

// feature name -> the -C target-feature string.
const variants = {
  simd128: "+simd128",
  "relaxed-simd": "+simd128,+relaxed-simd",
};

rmSync(OUT, { recursive: true, force: true });
mkdirSync(OUT, { recursive: true });

/** Copies a file to `dir/name` and records its sha256. */
function add(src, dir, name) {
  const bytes = readFileSync(src);
  writeFileSync(join(dir, name), bytes);
  return { name, hash: createHash("sha256").update(bytes).digest("hex") };
}

const checksums = [];
for (const [variant, features] of Object.entries(variants)) {
  const target = join(WORK, variant);
  const out = join(WORK, `${variant}-bindgen`);
  execFileSync("cargo", ["build", "--locked", "--release", "--target", "wasm32-unknown-unknown", "--target-dir", target], {
    cwd: WASM,
    stdio: "inherit",
    // Panic messages name source files; without this they would name the builder's home folder.
    env: { ...process.env, RUSTFLAGS: `-C target-feature=${features} --remap-path-prefix=${CARGO}=/cargo --remap-path-prefix=${ROOT}=/mili-tts` },
  });
  execFileSync("wasm-bindgen", ["--target", "web", "--no-typescript", "--remove-name-section", "--remove-producers-section", "--out-dir", out,
    join(target, "wasm32-unknown-unknown/release/mili_web.wasm")], { stdio: "inherit" });

  const variantDir = join(OUT, variant);
  mkdirSync(variantDir, { recursive: true });
  const wasm = add(join(out, "mili_web_bg.wasm"), variantDir, "mili_web_bg.wasm");
  const glue = add(join(out, "mili_web.js"), variantDir, "mili_web.js");
  checksums.push([wasm.hash, `${variant}/mili_web_bg.wasm`], [glue.hash, `${variant}/mili_web.js`]);
}

writeFileSync(join(OUT, "checksums.sha256"), checksums.map(([h, n]) => `${h}  ${n}`).join("\n") + "\n");
console.log(`Wrote ${checksums.length} files to ${OUT}`);
for (const [hash, name] of checksums) console.log(`${hash}  ${name}`);
