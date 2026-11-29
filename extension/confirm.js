// Janela de permissão/confirmação da extensão (fora do alcance da página do site).
(() => {
  const q = new URLSearchParams(location.search);
  const token = q.get("token"), site = q.get("kind") === "site", msg = q.get("msg") || "";
  document.getElementById("title").textContent = site ? "Permitir este site?" : "Confirmar ação";
  document.getElementById("msg").textContent = site ? "O Jarvis quer ler, clicar e digitar em " + msg + "." : msg;
  const options = site ? [["Permitir sempre", "always"], ["Só desta vez", "once"], ["Não permitir", false]] : [["Pode fazer", true], ["Não", false]];
  for (const [label, value] of options) {
    const b = document.createElement("button");
    b.textContent = label;
    if (value !== false) b.className = "pri";
    b.onclick = () => chrome.runtime.sendMessage({ type: "decision", token, value }, () => window.close());
    document.getElementById("btns").appendChild(b);
  }
})();
