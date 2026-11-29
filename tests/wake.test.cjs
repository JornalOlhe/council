// Ativação por voz: limpeza do chamado e comandos instantâneos. (O detector em si roda no navegador.)
const assert = require("assert"), fs = require("fs"), path = require("path");
const dir = path.join(__dirname, "..", "wake");
const W = require(path.join(dir, "wake.js")), C = require(path.join(dir, "commands.js"));

assert.equal(W.stripWake("Hey Jarvis, abre o YouTube"), "abre o YouTube");
assert.equal(W.stripWake("Ei, Járvis. aumenta o volume"), "aumenta o volume");
assert.equal(W.stripWake("Jarvis"), "");
assert.equal(W.stripWake("abre o jarvis"), "abre o jarvis");
assert.equal(W.stripWake("vis, abre o YouTube", true), "abre o YouTube");
assert.equal(W.stripWake("isso mesmo", true), "isso mesmo");
assert.deepEqual(C.quick("Minimiza a janela.").actions, [{ type: "hotkey", keys: ["win", "down"] }]);
assert.equal(C.quick("aumenta o volume, por favor").actions.length, 5);
assert.equal(C.quick("digite Olá, tudo bem.").actions[0].text, "Olá, tudo bem");
assert.equal(C.quick("como aumentar o volume de vendas?"), null);
assert.equal(C.quick("continua"), null);
assert.ok(C.isPcCommand("abre o bloco de notas") && C.isPcCommand("fecha essa janela"));
assert.ok(!C.isPcCommand("qual a capital da França"));
for (const t of ["gera um documento sobre energia solar", "faz uma planilha de gastos", "me cria um logo", "quero um relatório de vendas", "pode mandar uma mensagem", "pesquisa o preço do ps5", "mexe no volume", "abre o bloco de notas", "Escreva uma carta"]) assert.ok(C.isTask(t), t);
for (const t of ["qual a capital da França", "como se faz um bolo", "me explica a fotossíntese", "bom dia", "mudança climática é real", "geralmente chove em março", "faz sentido isso"]) assert.ok(!C.isTask(t), t);
assert.ok(C.isStop("pare tudo") && C.isNo("não") && !C.isNo("sim"));
for (const yes of ["sim", "pode fazer", "ok", "confirmo", "aperta"]) assert.equal(C.quick(yes), null, "voz não aprova nada");
// nenhum comando instantâneo aperta uma tecla que aceite um botão de confirmação
const src = fs.readFileSync(path.join(dir, "commands.js"), "utf8");
assert.ok(!/K\("(enter|space)"\)|H\([^)]*"(enter|space)"/.test(src));
for (const f of ["melspectrogram.onnx", "embedding_model.onnx", "hey_jarvis_v0.1.onnx", "ort/ort.wasm.min.js"]) assert.ok(fs.statSync(path.join(dir, f)).size > 10000, f);
console.log("✓ ativação por voz: texto, comandos e arquivos");
