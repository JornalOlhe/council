// Mantém a extensão Jarvis sempre atualizada numa pasta fixa do PC.
// Os arquivos vêm DENTRO do instalador do app (nada é baixado do site); a própria extensão percebe e se recarrega sozinha.
"use strict";
const fs = require("fs"), path = require("path");
const FILES = ["background.js", "content.js", "confirm.html", "confirm.js", "icons/icon16.png", "icons/icon32.png", "icons/icon48.png", "icons/icon128.png", "manifest.json"]; // manifesto por último

function localVersion(dir) { try { return JSON.parse(fs.readFileSync(path.join(dir, "manifest.json"), "utf8")).version || ""; } catch { return ""; } }
function newer(a, b) {
  const x = String(a || "0").split(".").map(Number), y = String(b || "0").split(".").map(Number);
  for (let i = 0; i < Math.max(x.length, y.length); i++) { const d = (x[i] || 0) - (y[i] || 0); if (d) return d > 0; }
  return false;
}
async function sync(dir, source) {
  const available = localVersion(source);
  if (!available) throw new Error("o app não encontrou os arquivos da extensão");
  const cur = localVersion(dir);
  if (cur && !newer(available, cur)) return { updated: false, version: cur, dir };
  const files = FILES.map((name) => ({ name, data: fs.readFileSync(path.join(source, name)) })); // lê tudo antes de gravar
  for (const f of files) {
    const t = path.join(dir, f.name);
    fs.mkdirSync(path.dirname(t), { recursive: true });
    fs.writeFileSync(t + ".tmp", f.data); fs.renameSync(t + ".tmp", t);
  }
  return { updated: true, version: localVersion(dir) || available, from: cur, dir };
}
module.exports = { sync, newer, localVersion, FILES };
