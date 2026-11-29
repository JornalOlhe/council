import assert from "node:assert/strict";
import copilot from "../api/copilot.js";
import { retryDelayMs } from "../api/council.js";
import { spotifyDevice, wantsSpotifyEcho } from "../api/_pcagent.js";

const REQ = "troca o dispositivo que está tocando do Spotify pro meu Echo Alexa";
const el = (id, kind, name, point = [950, 880]) => ({ id, kind, name, point });
const ui = (elements, extra = {}) => ({ window: "Spotify Premium", process: "Spotify", outside: false, elements, ...extra });
const hist = (...k) => k.map((key) => ({ key, changed: true }));
const btn = el(1, "botão", "Conectar a um dispositivo");

assert(wantsSpotifyEcho(REQ));
assert(!wantsSpotifyEcho("toque beatles no spotify"));
// abre o Spotify -> botão de dispositivos -> Echo -> confere -> termina
let s = spotifyDevice(REQ, ui([], { process: "chrome", window: "Google" }), []);
assert.equal(s.key, "receita:abrir");
assert.equal(s.then[1].text, "spotify");
s = spotifyDevice(REQ, ui([btn, el(2, "item", "Echo (playlist)", [300, 100])]), []);
assert.equal(s.key, "receita:conectar");
assert.deepEqual(s.action.point, [950, 880]);
const panel = [btn, el(3, "texto", "Dispositivo atual"), el(4, "botão", "Echo Dot de Henrique", [700, 850])];
s = spotifyDevice(REQ, ui(panel), hist("receita:conectar"));
assert.equal(s.key, "receita:escolher");
assert.deepEqual(s.action.point, [700, 850]);
s = spotifyDevice(REQ, ui([el(5, "texto", "Ouvindo no Echo Dot de Henrique")]), hist("receita:conectar", "receita:escolher"));
assert.equal(s.action.type, "done");
// Echo não apareceu: espera uma vez e pede ajuda (não clica em mais nada)
assert.equal(spotifyDevice(REQ, ui([btn]), hist("receita:conectar")).action.type, "wait");
assert.equal(spotifyDevice(REQ, ui([btn]), hist("receita:conectar", "receita:procurar")).action.type, "ask_user");
// dois aparelhos: pergunta, a não ser que o pedido diga qual
const two = [el(1, "botão", "Echo da Sala"), el(2, "botão", "Echo do Quarto"), el(3, "texto", "Dispositivo atual")];
assert.equal(spotifyDevice(REQ, ui(two), []).action.type, "ask_user");
assert.equal(spotifyDevice(REQ + " do quarto", ui(two), []).target, "Echo do Quarto");
// sem lista ou sem botão: deixa para a IA que vê a imagem
assert.equal(spotifyDevice(REQ, null, []), null);
assert.equal(spotifyDevice(REQ, ui([el(1, "botão", "Tocar")]), []), null);

// ---------- rota act ----------
const run = async (body) => {
  let code, json;
  const res = { status(c) { code = c; return this; }, json(j) { json = j; return this; }, setHeader() {}, end(d) { if (d) json = JSON.parse(d); } };
  Object.defineProperty(res, "statusCode", { set(v) { code = v; }, get() { return code; } });
  await copilot({ method: "POST", headers: {}, body: { stage: "act", image: "data:image/jpeg;base64,AAAA", ...body } }, res);
  return { code, json };
};
for (const k of ["GEMINI_API_KEY", "OPENROUTER_API_KEY", "CEREBRAS_API_KEY", "GITHUB_MODELS_TOKEN"]) delete process.env[k];
process.env.GROQ_API_KEY = "q";
let replies = [], calls = [];
globalThis.fetch = async (url, init) => {
  const b = JSON.parse(init.body); calls.push(b);
  return new Response(JSON.stringify({ choices: [{ message: { content: replies.shift() || "x" } }] }), { status: 200 });
};
const many = ui([1, 2, 3, 4, 5, 6, 7].map((i) => el(i, "botão", i === 7 ? "Enviar" : "Botão " + i, [i * 10, i * 20])), { process: "notepad", window: "Bloco" });
let r = await run({ goal: REQ, ui: ui([btn]) });
assert.equal(r.json.provider, "Jarvis"); assert.equal(calls.length, 0);
// modelo de texto escolhe pelo id e a posição vem do elemento real
replies = ['{"say":"Clicando.","action":{"type":"click","id":3}}'];
r = await run({ goal: "clicar no botão 3", ui: many });
assert.deepEqual(r.json.action, { type: "click", point: [30, 60] });
assert.equal(r.json.key, "click:Botão 3");
assert.equal(calls[0].model, "openai/gpt-oss-120b");
assert.match(calls[0].messages[1].content, /\[3\] botão "Botão 3"/);
// clicar num elemento sensível sempre pede confirmação
replies = ['{"say":"Vou clicar.","action":{"type":"click","id":7}}'];
assert.match((await run({ goal: "mandar", ui: many })).json.confirm, /Enviar/);
// "preciso ver" -> usa o modelo com visão
calls = []; replies = ['{"action":{"type":"look"}}', '{"say":"Abrindo.","action":{"type":"key","key":"win"}}'];
r = await run({ goal: "abrir algo", ui: many });
assert.equal(r.json.action.key, "win"); assert.equal(calls[1].model, "qwen/qwen3.8-27b");
// id inventado nunca vira clique
replies = Array(3).fill('{"say":"x","action":{"type":"click","id":99}}');
assert.equal((await run({ goal: "x", ui: many })).code, 502);
// trava: tela parada ou mesmo clique sem efeito
calls = [];
r = await run({ goal: "x", ui: many, history: [1, 2, 3].map((i) => ({ key: "click:a" + i, changed: false })) });
assert.equal(r.json.action.type, "ask_user"); assert.equal(calls.length, 0);
replies = ['{"say":"de novo","action":{"type":"click","id":3}}'];
r = await run({ goal: "x", ui: many, history: [{ key: "click:Botão 3", changed: false }, { key: "key:tab", changed: true }, { key: "click:Botão 3", changed: false }] });
assert.equal(r.json.action.type, "ask_user");
// tempo de espera informado pelo Groq
assert.equal(retryDelayMs({ body: "Please try again in 7.5s." }), 7500);
assert.equal(retryDelayMs({ body: "try again in 1m2s" }), 62000);
assert.equal(retryDelayMs({ body: "try again in 850ms" }), 850);
assert.equal(retryDelayMs({ body: '{"retryDelay":"40s"}' }), 40000);
console.log("agente do PC: todos os testes passaram");
