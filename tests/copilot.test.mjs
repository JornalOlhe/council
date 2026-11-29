// node tests/copilot.test.mjs
import assert from "node:assert/strict";
const { default: copilot, sanitizePlan, sanitizeAct, sanitizeWeb } = await import("../api/copilot.js");
const { default: transcribe, cleanTranscript } = await import("../api/transcribe.js");

let reply = "", calls = [], groqAudio = { status: 200, text: "olá mundo" };
globalThis.fetch = async (url, init = {}) => {
  const u = String(url);
  calls.push(u);
  if (u.includes("audio/transcriptions")) {
    assert.ok(init.body instanceof FormData);
    if (groqAudio.status !== 200) return new Response("not found", { status: groqAudio.status });
    return new Response(JSON.stringify({ text: groqAudio.text }), { status: 200 });
  }
  if (u.includes("googleapis")) return new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: "Na tela há um erro 404." }] } }] }), { status: 200 });
  return new Response(JSON.stringify({ choices: [{ message: { content: reply } }] }), { status: 200 });
};
const run = async (h, body) => { const r = { code: 0, json: null }; await h({ method: "POST", body, headers: {} }, { status(c) { r.code = c; return this; }, json(o) { r.json = o; return this; } }); return r; };
Object.assign(process.env, { GROQ_API_KEY: "q", GEMINI_API_KEY: "g" });
let ok = 0; const t = async (n, f) => { calls = []; await f(); ok++; console.log("✓", n); };

await t("plano com pesquisa no YouTube", async () => {
  reply = 'Claro! {"say":"Abrindo o YouTube.","actions":[{"type":"search","engine":"youtube","query":"lofi para estudar"}]}';
  const r = await run(copilot, { stage: "plan", text: "abre o youtube com lofi" });
  assert.equal(r.code, 200);
  assert.deepEqual(r.json.actions, [{ type: "search", engine: "youtube", query: "lofi para estudar" }]);
  assert.equal(r.json.by, "Groq");
});
await t("sanitiza ações perigosas ou inválidas", async () => {
  const p = sanitizePlan({ say: "x", actions: [
    { type: "open", url: "javascript:alert(1)" }, { type: "open", url: "g1.globo.com" },
    { type: "search", engine: "hack", query: "a" }, { type: "whatsapp", text: "oi", phone: "+55 (11) 9999-0000" },
  ] });
  assert.deepEqual(p.actions.map((a) => a.type), ["open", "search", "whatsapp"]);
  assert.deepEqual(sanitizePlan({ actions: [{ type: "rm", path: "/" }, { type: "timer", seconds: 999999 }] }).actions, []);
  assert.equal(p.actions[0].url, "https://g1.globo.com/");
  assert.equal(p.actions[1].engine, "google");
  assert.equal(p.actions[2].phone, "551199990000");
});
await t("resposta fora do formato: tenta o próximo provedor", async () => {
  reply = "sem json";
  const r = await run(copilot, { stage: "plan", text: "x" });
  assert.equal(r.code, 502);
});
await t("ver a tela usa o modelo gratuito com visão do Groq", async () => {
  reply = "Na tela há um erro 404.";
  const r = await run(copilot, { stage: "see", question: "qual o erro?", image: "data:image/jpeg;base64,AAAA" });
  assert.equal(r.code, 200);
  assert.match(r.json.answer, /404/);
  assert.equal(r.json.model, "qwen/qwen3.8-27b");
});
await t("transcrição pelo Whisper do Groq", async () => {
  const audio = "data:audio/webm;codecs=opus;base64," + Buffer.alloc(2000, 1).toString("base64");
  const r = await run(transcribe, { audio });
  assert.equal(r.code, 200);
  assert.equal(r.json.text, "olá mundo");
});
await t("Whisper indisponível: cai para o Gemini", async () => {
  groqAudio = { status: 404 };
  const audio = "data:audio/webm;base64," + Buffer.alloc(2000, 1).toString("base64");
  const r = await run(transcribe, { audio });
  assert.equal(r.json.by, "Gemini");
  groqAudio = { status: 200, text: "ok" };
});
await t("descarta silêncio e frases fantasma do Whisper", async () => {
  assert.equal(cleanTranscript("."), "");
  assert.equal(cleanTranscript("Obrigado por assistir!"), "");
  assert.equal(cleanTranscript("  abra o youtube  "), "abra o youtube");
});
await t("controle do PC: só com Gemini, ele decide a próxima ação a partir do print", async () => {
  const saved = globalThis.fetch; delete process.env.GROQ_API_KEY;
  globalThis.fetch = async (url, init) => {
    const body = JSON.parse(init.body);
    assert.ok(body.contents[0].parts.some((p) => p.inlineData));
    return new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: '{"observation":"Área de trabalho","elements":[{"label":"Botão Iniciar","point":[985,20]}],"say":"Vou abrir o menu Iniciar.","action":{"type":"click","point":[985,20]},"confirm":""}' }] } }] }), { status: 200 });
  };
  const r = await run(copilot, { stage: "act", goal: "abrir o bloco de notas", image: "data:image/jpeg;base64,AAAA", steps: [] });
  globalThis.fetch = saved; process.env.GROQ_API_KEY = "q";
  assert.equal(r.code, 200);
  assert.deepEqual(r.json.action, { type: "click", point: [985, 20] });
  assert.equal(r.json.elements[0].label, "Botão Iniciar");
});
await t("controle do PC: ações perigosas/inválidas viram pedido de ajuda", async () => {
  assert.equal(sanitizeAct({ action: { type: "rm -rf" } }).action.type, "ask_user");
  assert.equal(sanitizeAct({ action: { type: "click" } }).action.type, "ask_user");
  assert.equal(sanitizeAct({ action: { type: "hotkey", keys: ["ctrl", "<script>"] } }).action.type, "ask_user");
  assert.deepEqual(sanitizeAct({ action: { type: "click", point: [5000, -3] } }).action.point, [1000, 0]);
  assert.deepEqual(sanitizeAct({ action: { type: "hotkey", keys: ["CTRL", "s"] } }).action.keys, ["ctrl", "s"]);
  assert.equal(sanitizeAct({ action: { type: "scroll", amount: -999 } }).action.amount, -25);
  // várias ações de uma vez (mais rápido) — inválidas e "done" cortam a sequência
  const b = sanitizeAct({ action: { type: "key", key: "win" }, then: [{ type: "wait", seconds: 0.6 }, { type: "type", text: "bloco de notas", enter: true }, { type: "rm" }, { type: "key", key: "enter" }] });
  assert.deepEqual(b.then.map((x) => x.type), ["wait", "type"]);
  assert.equal(sanitizeAct({ action: { type: "done" }, then: [{ type: "key", key: "enter" }] }).then.length, 0);
});
await t("plano pode pedir controle do PC", async () => {
  reply = '{"say":"Vou abrir o Bloco de Notas no seu PC.","actions":[{"type":"pc","goal":"Abrir o Bloco de Notas e escrever lista de compras"}]}';
  const r = await run(copilot, { stage: "plan", text: "abre o bloco de notas e escreve minha lista", pc: true });
  assert.equal(r.json.actions[0].type, "pc");
});
await t("cota esgotada (429): troca de modelo gratuito e continua", async () => {
  const saved = globalThis.fetch, tried = [];
  process.env.OPENROUTER_API_KEY = "o";
  globalThis.fetch = async (url, init) => {
    const u = String(url);
    const body = JSON.parse(init.body);
    tried.push(u.includes("googleapis") ? u.split("models/")[1].split(":")[0] : body.model);
    if (!u.includes("openrouter")) return new Response('{"error":{"code":429,"message":"You exceeded your current quota","details":[{"retryDelay":"40s"}]}}', { status: 429 });
    assert.ok(Array.isArray(body.messages[1].content) && body.messages[1].content.some((c) => c.type === "image_url"));
    return new Response(JSON.stringify({ choices: [{ message: { content: '{"plan":"1) abrir","elements":[],"say":"Abrindo.","action":{"type":"key","key":"win"}}' } }] }), { status: 200 });
  };
  const r = await run(copilot, { stage: "act", goal: "abrir o bloco de notas", request: "abre o bloco de notas", image: "data:image/jpeg;base64,AAAA" });
  globalThis.fetch = saved; delete process.env.OPENROUTER_API_KEY;
  assert.equal(r.code, 200);
  assert.equal(r.json.provider, "OpenRouter");
  assert.deepEqual(tried, ["qwen/qwen3.8-27b", "google/gemma-4-31b-it:free"]);
  assert.equal(r.json.plan, "1) abrir");
});
await t("navegador do Copiloto: escolhe elemento da lista e traz a resposta", async () => {
  reply = '{"plan":"1) buscar 2) ler","say":"Vou buscar.","action":{"type":"type","id":3,"text":"preço ps5","enter":true},"then":[{"type":"wait","seconds":1}]}';
  const r = await run(copilot, { stage: "web", goal: "ver o preço do PS5", request: "pesquise o preço do ps5 e me diga",
    page: { url: "https://www.google.com", title: "Google", elements: [{ id: 3, kind: "campo:text", label: "Pesquisar" }], text: "Google" } });
  assert.equal(r.code, 200);
  assert.deepEqual(r.json.action, { type: "type", id: 3, text: "preço ps5", enter: true });
  assert.equal(r.json.then[0].type, "wait");
});
await t("navegador do Copiloto: bloqueia ações perigosas", async () => {
  assert.equal(sanitizeWeb({ action: { type: "navigate", url: "javascript:alert(1)" } }).action.type, "ask_user");
  assert.equal(sanitizeWeb({ action: { type: "navigate", url: "g1.globo.com" } }).action.url, "https://g1.globo.com/");
  assert.equal(sanitizeWeb({ action: { type: "click" } }).action.type, "ask_user");
  assert.equal(sanitizeWeb({ action: { type: "key", key: "F12" } }).action.type, "ask_user");
  assert.equal(sanitizeWeb({ action: { type: "done" }, answer: "R$ 3.999 na Amazon" }).answer, "R$ 3.999 na Amazon");
});
await t("plano usa o navegador do Copiloto só no app", async () => {
  reply = '{"say":"Vou pesquisar.","actions":[{"type":"web","goal":"Pesquisar o preço do PS5 e trazer o menor"}]}';
  const r = await run(copilot, { stage: "plan", text: "veja o preço do ps5 e me diga o menor", app: true });
  assert.equal(r.json.actions[0].type, "web");
});
await t("áudio inválido = 400", async () => {
  assert.equal((await run(transcribe, { audio: "data:text/plain;base64,AAAA" })).code, 400);
});
console.log(`\n${ok} testes do copiloto passaram`);
