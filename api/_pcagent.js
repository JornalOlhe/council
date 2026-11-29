// Agente do PC: elementos reais da tela, receitas de tarefas conhecidas e trava contra clique à toa.
// (arquivo com "_" não vira rota na Vercel)
const text = (v, n) => String(v == null ? "" : v).replace(/\s+/g, " ").trim().slice(0, n);
const point = (p) => Array.isArray(p) && p.length === 2 && p.every((n) => Number.isFinite(Number(n)))
  ? p.map((n) => Math.round(Math.min(1000, Math.max(0, Number(n))))) : null;

export function cleanUi(ui) {
  if (!ui || typeof ui !== "object" || !Array.isArray(ui.elements)) return null;
  const elements = ui.elements.slice(0, 180)
    .map((e) => ({ id: Number(e && e.id), kind: text(e && e.kind, 20), name: text(e && e.name, 100), point: point(e && e.point), bar: !!(e && e.bar) }))
    .filter((e) => Number.isInteger(e.id) && e.id > 0 && e.name && e.point);
  return { window: text(ui.window, 120), process: text(ui.process, 60), outside: !!ui.outside, elements };
}

// lista menor para o modelo que também recebe a imagem (cota por minuto): botões, campos e alvos prováveis primeiro
function trim(list, max) {
  if (list.length <= max) return list;
  const rank = (e) => /echo|alexa|dispositiv|aparelho|device/i.test(e.name) ? 0 : e.kind === "botão" || e.kind === "campo" ? 1 : e.kind === "texto" || e.bar ? 3 : 2;
  const keep = new Set([...list].sort((a, b) => rank(a) - rank(b)).slice(0, max));
  return list.filter((e) => keep.has(e));
}

export function uiText(ui, max = 180) {
  if (!ui || !ui.elements.length) return "";
  const line = (e) => `[${e.id}] ${e.kind} "${e.name.replace(/"/g, "'")}" @${e.point[0]},${e.point[1]}`;
  const list = trim(ui.elements, max), main = list.filter((e) => !e.bar), bar = list.filter((e) => e.bar);
  return `JANELA EM FOCO: "${ui.window}" (programa: ${ui.process || "?"})${ui.outside ? " — ATENÇÃO: está em outro monitor; traga com win+shift+left" : ""}\n` +
    `ELEMENTOS REAIS DA JANELA (id, tipo, nome, posição y,x):\n${main.map(line).join("\n") || "(nenhum)"}\n` +
    (bar.length ? `BARRA DE TAREFAS:\n${bar.map(line).join("\n")}\n` : "");
}

export const richUi = (ui) => !!ui && ui.elements.filter((e) => !e.bar && e.kind !== "texto").length >= 6;

export function cleanHistory(h) {
  return (Array.isArray(h) ? h : []).slice(-8)
    .map((x) => ({ key: text(x && x.key, 160), changed: x && typeof x.changed === "boolean" ? x.changed : null }))
    .filter((x) => x.key);
}

export function actionKey(a, target) {
  if (!a) return "";
  if (["click", "double_click", "right_click"].includes(a.type))
    return `${a.type}:${target || (a.point || []).map((n) => Math.round(n / 25) * 25).join(",")}`.slice(0, 160);
  if (a.type === "type") return `type:${String(a.text || "").slice(0, 60)}`;
  if (a.type === "key") return `key:${a.key}`;
  if (a.type === "hotkey") return `hotkey:${(a.keys || []).join("+")}`;
  return "";
}

const step = (say, action, extra = {}) => ({ plan: "", progress: "", observation: "", confirm: "", elements: [], say, action, then: [], key: "", ...extra });
export const askHelp = (say) => step(say, { type: "ask_user" });

// tela parada: pede ajuda em vez de sair clicando
export function isStuck(history) {
  return history.length >= 3 && history.slice(-3).every((h) => h.changed === false);
}
export function isRepeating(history, key) {
  if (!/click:/.test(key)) return false;
  return history.filter((h) => h.key === key && h.changed === false).length >= 2 || history.slice(-6).filter((h) => h.key === key).length >= 3;
}

// ---------- receita: trocar o dispositivo do Spotify para o Echo/Alexa ----------
const DEVICE_WORD = /(^|[^\p{L}])(echo|eco|alexa)($|[^\p{L}])/iu;
const SWITCH_VERB = /(^|[^\p{L}])(troc|troqu|mud|pass|transf|conect|conecte|alter|jog)\p{L}*/iu;
const CONNECT_BTN = /(conectar(-se)?|connect)\b.*\b(dispositivo|aparelho|device)|^(connect|conectar)$/i;
const PANEL = /dispositivo atual|current device|selecion\w+ outro dispositivo|select another device|este computador|this computer|neste computador|n[aã]o encontrou (seu|o) (dispositivo|aparelho)|don.t see your device/i;
const PLAYING_ON = /(ouvindo|tocando|reproduzindo|listening|playing)\s+(no|na|em|on)\b/i;
const DEV_NAME = /\b(echo|alexa)\b/i;

export const wantsSpotifyEcho = (s) => /spotify/i.test(s) && DEVICE_WORD.test(s) && SWITCH_VERB.test(s);

export function spotifyDevice(request, ui, history) {
  if (!ui || !wantsSpotifyEcho(request)) return null;
  const done = (k) => history.filter((h) => h.key === k).length;
  const front = /spotify/i.test(ui.process) || /spotify/i.test(ui.window);
  if (!front) {
    if (done("receita:abrir") >= 2) return null; // não abriu: deixa a IA olhar a tela
    return step("Abrindo o Spotify.", { type: "key", key: "win" }, { key: "receita:abrir",
      then: [{ type: "wait", seconds: 0.8 }, { type: "type", text: "spotify", enter: true }, { type: "wait", seconds: 3 }] });
  }
  if (ui.outside) {
    if (done("receita:monitor")) return null;
    return step("Trazendo o Spotify para a tela principal.", { type: "hotkey", keys: ["win", "shift", "left"] }, { key: "receita:monitor" });
  }
  const main = ui.elements.filter((e) => !e.bar);
  const playing = main.find((e) => PLAYING_ON.test(e.name) && DEV_NAME.test(e.name));
  if (playing) return step(`Pronto: ${playing.name}.`, { type: "done" });
  const button = main.find((e) => e.kind !== "texto" && CONNECT_BTN.test(e.name));
  const open = done("receita:conectar") > 0 || main.some((e) => PANEL.test(e.name));
  const devices = open ? main.filter((e) => !["texto", "link", "campo", "controle"].includes(e.kind) && DEV_NAME.test(e.name) && !CONNECT_BTN.test(e.name)) : [];
  if (done("receita:escolher")) {
    if (done("receita:conferir")) return step("Selecionei o Echo no Spotify. Confira se o som já saiu nele.", { type: "done" });
    return step("Conferindo se o som foi para o Echo.", { type: "wait", seconds: 2.5 }, { key: "receita:conferir" });
  }
  if (devices.length) {
    // com mais de um, usa as palavras do pedido (ex.: "echo da sala"); empate = pergunta
    const words = request.toLowerCase().split(/[^\p{L}\p{N}]+/u).filter((w) => w.length > 2 && !/^(echo|eco|alexa|spotify|para|pro|meu|minha|dispositivo|tocando)$/.test(w));
    const score = (e) => words.filter((w) => e.name.toLowerCase().split(/[^\p{L}\p{N}]+/u).includes(w)).length;
    const best = Math.max(...devices.map(score));
    const top = [...new Map(devices.filter((e) => score(e) === best).map((e) => [e.name, e])).values()];
    if (top.length > 1) return askHelp(`Achei mais de um aparelho: ${top.map((e) => e.name).join(" · ")}. Clique no que você quer e depois em continuar.`);
    return step(`Escolhendo “${top[0].name}”.`, { type: "click", point: top[0].point }, { key: "receita:escolher", target: top[0].name, then: [{ type: "wait", seconds: 2 }] });
  }
  if (!open) {
    if (!button) return null; // o Spotify não mostrou o botão na lista: a IA usa a imagem
    return step("Abrindo a lista de dispositivos do Spotify.", { type: "click", point: button.point }, { key: "receita:conectar", target: button.name, then: [{ type: "wait", seconds: 1.5 }] });
  }
  if (!done("receita:procurar")) return step("Esperando o Echo aparecer na lista.", { type: "wait", seconds: 3 }, { key: "receita:procurar" });
  return askHelp("Abri a lista de dispositivos do Spotify, mas o Echo não apareceu. Confira se ele está ligado, na mesma rede e com o Spotify vinculado no app Alexa. Depois clique em continuar.");
}
