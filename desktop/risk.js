// Regras fixas de ações sensíveis (valem mesmo que a IA não peça confirmação).
"use strict";
const RISKY = "(^|[^a-zà-ú])(comprar|finalizar|pagar|enviar|publicar|postar|excluir|apagar|deletar|remover|transferir|assinar|aceitar|concordo|confirmar (pedido|compra|pagamento)|fazer pedido|buy|pay|checkout|place order|send|publish|delete|remove|transfer|subscribe|accept|agree)($|[^a-zà-ú])";

// tecla/atalho do PC que apaga arquivos
function dangerousKeys(a) {
  const keys = a && a.type === "key" ? [a.key] : a && a.type === "hotkey" && Array.isArray(a.keys) ? a.keys : [];
  return keys.some((k) => String(k).toLowerCase() === "delete");
}

// código que roda na página do navegador do Copiloto: devolve o rótulo se o clique/Enter for sensível
function pageProbe(a) {
  const enter = (a.type === "type" && !!a.enter) || (a.type === "key" && String(a.key).toLowerCase() === "enter");
  if (a.type !== "click" && !enter) return "";
  const target = a.id != null ? `document.querySelector('[data-iac="${Number(a.id)}"]')`
    : Array.isArray(a.point) ? `document.elementFromPoint(${Number(a.point[1]) || 0} / 1000 * innerWidth, ${Number(a.point[0]) || 0} / 1000 * innerHeight)` : "document.activeElement";
  return `(() => { const el = ${target}; if (!el || !el.closest) return "";
    const txt = (e) => e ? [e.getAttribute("aria-label"), e.innerText, /^(submit|button)$/.test(e.type) ? e.value : "", e.title].filter(Boolean).join(" ") : "";
    const risky = new RegExp(${JSON.stringify(RISKY)}, "i");
    let s;
    if (${enter}) { const f = el.closest("form");
      s = [el.getAttribute("aria-label"), el.getAttribute("placeholder"), el.getAttribute("name"), f && txt(f.querySelector("[type=submit],button:not([type])"))].filter(Boolean).join(" ");
      if (/mensagem|message|coment|comment|reply|responder/i.test(s)) return s.slice(0, 80); }
    else s = txt(el.closest("button,a,[role=button],input") || el);
    return risky.test(s) ? s.slice(0, 80) : ""; })()`;
}

module.exports = { RISKY, dangerousKeys, pageProbe };
