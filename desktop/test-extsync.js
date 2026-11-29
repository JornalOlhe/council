// node desktop/test-extsync.js — atualização automática da extensão (a partir dos arquivos do instalador)
const assert = require("assert"), fs = require("fs"), os = require("os"), path = require("path");
const { sync, newer, FILES } = require("./extsync.js");
const risk = require("./risk.js");
const source = path.join(__dirname, "..", "extension");
const ver = JSON.parse(fs.readFileSync(path.join(source, "manifest.json"))).version;
(async () => {
  assert.ok(newer("1.0.10", "1.0.9") && !newer("1.0.4", "1.0.4") && newer("1.1.0", "1.0.99"));
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "iacext-"));
  const r1 = await sync(dir, source);
  assert.equal(r1.updated, true); assert.equal(r1.version, ver);
  for (const f of FILES) assert.ok(fs.existsSync(path.join(dir, f)), f);
  const r2 = await sync(dir, source);
  assert.equal(r2.updated, false, "não copia de novo a mesma versão");
  await assert.rejects(() => sync(dir, path.join(dir, "nada")), /não encontrou/);
  const filter = require("./package.json").build.extraResources[0].filter;
  for (const f of FILES) assert.ok(filter.includes(f) || f.startsWith("icons/"), "o instalador precisa levar " + f);
  console.log("✓ app atualiza a pasta da extensão sozinho (sem baixar nada do site)");
  assert.ok(risk.dangerousKeys({ type: "hotkey", keys: ["shift", "delete"] }) && !risk.dangerousKeys({ type: "key", key: "enter" }));
  const re = new RegExp(risk.RISKY, "i");
  assert.ok(re.test("Finalizar compra") && re.test("Enviar") && re.test("Excluir conta") && !re.test("Pesquisar") && !re.test("Displayed results"));
  assert.equal(risk.pageProbe({ type: "scroll" }), "");
  new Function(risk.pageProbe({ type: "type", id: 1, enter: true })); // o código injetado é válido
  console.log("✓ regras fixas de ações sensíveis");
})().catch((e) => { console.error(e); process.exit(1); });
