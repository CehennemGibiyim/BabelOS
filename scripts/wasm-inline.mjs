// public/babel-game.wasm → src/wasm/babelGame.ts (base64 inline).
// vite-plugin-singlefile mimarisinde tek dosya prensibini korur:
// fetch/sunucu davranışı yerine derlenmiş modül kod gövdesine gömülür.
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const wasm = readFileSync(join(root, "public", "babel-game.wasm"));
const b64 = wasm.toString("base64");
const out = `/* Bu dosya scripts/wasm-inline.mjs tarafından üretilir — elle düzenlenmez.
   Kaynak: assembly/game.ts → npm run asbuild → public/babel-game.wasm */
export const WASM_BYTES_B64 =
  "${b64}";
`;
writeFileSync(join(root, "src", "wasm", "babelGame.ts"), out);
console.log(`wasm-inline: ${wasm.length} B → src/wasm/babelGame.ts`);
