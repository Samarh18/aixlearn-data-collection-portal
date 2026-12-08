// Writes js/lib/transcript.js from the compiled checker, so the website and server run the same code.
import { existsSync, readFileSync, writeFileSync } from "node:fs";

const out = new URL("../../js/lib/transcript.js", import.meta.url);
if (existsSync(new URL("../../js/lib/", import.meta.url))) {
  const compiled = readFileSync(new URL("../dist/lib/transcript.js", import.meta.url), "utf8");
  writeFileSync(out, `// GENERATED from api/src/lib/transcript.ts. Don't edit here.
const Transcript=(()=>{const exports={};
${compiled}
return exports})();
`);
}
