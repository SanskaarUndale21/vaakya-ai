// Copies the Silero VAD model, worklet and onnxruntime wasm into public/vad so the
// browser loads them from our own origin (no third-party CDN, see PRIVACY.md).
import { createRequire } from "node:module";
import { copyFileSync, existsSync, mkdirSync, readdirSync } from "node:fs";
import path from "node:path";

const require = createRequire(import.meta.url);
const out = path.resolve("public/vad");
mkdirSync(out, { recursive: true });

try {
  const vadDir = path.dirname(require.resolve("@ricky0123/vad-web/dist/index.js"));
  for (const f of ["vad.worklet.bundle.min.js", "silero_vad_legacy.onnx", "silero_vad_v5.onnx"]) {
    copyFileSync(path.join(vadDir, f), path.join(out, f));
  }
  const vadRequire = createRequire(path.join(vadDir, "index.js"));
  // The package hides package.json behind "exports"; its main entry already lives in dist/.
  const ortDist = path.dirname(vadRequire.resolve("onnxruntime-web"));
  for (const f of readdirSync(ortDist)) {
    if (/^ort-wasm.*\.(wasm|mjs)$/.test(f)) copyFileSync(path.join(ortDist, f), path.join(out, f));
  }
  console.log("VAD assets copied to public/vad");
} catch (e) {
  // Not fatal: the call screen falls back to an energy-threshold VAD.
  console.warn("Could not copy VAD assets:", e instanceof Error ? e.message : e);
  if (!existsSync(out)) mkdirSync(out, { recursive: true });
}
