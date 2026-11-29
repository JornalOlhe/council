// node test-control.js — testa a conversão de ações em comandos de mouse/teclado
const assert = require("assert");
const c = require("./control.js");
assert.deepStrictEqual(c.plan({ type: "click", point: [500, 250] }, 1920, 1080), [{ cmd: "move 480 540" }, { sleep: 90 }, { cmd: "click left 1" }]);
assert.deepStrictEqual(c.plan({ type: "click", point: [1000, 1000] }, 1920, 1080)[0], { cmd: "move 1919 1079" });
assert.deepStrictEqual(c.plan({ type: "click", point: [-50, 5000] }, 1920, 1080)[0], { cmd: "move 1919 0" });
assert.deepStrictEqual(c.plan({ type: "hotkey", keys: ["alt", "tab"] }, 1, 1), [{ cmd: "key 18+9" }]);
assert.deepStrictEqual(c.plan({ type: "key", key: "win" }, 1, 1), [{ cmd: "key 91" }]);
assert.deepStrictEqual(c.plan({ type: "type", text: "olá, mundo", enter: true }, 1, 1), [{ paste: "olá, mundo" }, { sleep: 120 }, { cmd: "key 13" }]);
assert.deepStrictEqual(c.plan({ type: "scroll", amount: -3 }, 1, 1), [{ cmd: "wheel -360" }]);
assert.strictEqual(c.plan({ type: "drag", point: [0, 0], to: [1000, 1000] }, 101, 101).filter((s) => s.cmd && s.cmd.startsWith("move")).pop().cmd, "move 100 100");
assert.throws(() => c.plan({ type: "key", key: "rm -rf" }, 1, 1), /tecla desconhecida/);
assert.throws(() => c.plan({ type: "shell", cmd: "del" }, 1, 1), /ação desconhecida/);
assert.throws(() => c.plan({ type: "click" }, 1, 1), /ponto inválido/);
assert.strictEqual(c.vk("F5"), 0x74);
const { keyCode } = (() => { const m = require("module"); const orig = m._load; m._load = function (r, ...x) { return r === "electron" ? {} : orig.call(this, r, ...x); }; const w = require("./web.js"); m._load = orig; return w; })();
assert.strictEqual(keyCode("Enter"), "Enter");
assert.strictEqual(keyCode("arrowdown"), "Down");
assert.throws(() => keyCode("ctrl+alt+del"), /não permitida/);
console.log("15 testes do controle do PC e do navegador passaram");

// lista de elementos reais: posição normalizada, fora da tela descartado, alvo nunca cortado
{
  const items = [["Button", "Tocar", 900, 500, 120, 80], ["Button", "Fora", 5000, 5000, 10, 10], ["Pane", "x", 0, 0, 10, 10]];
  for (let i = 0; i < 100; i++) items.push(["ListItem", "música " + i, 10, i * 8, 100, 8]);
  items.push(["ListItem", "Echo Dot de Ana", 1500, 900, 200, 40]);
  const u = c.uiList({ window: "Spotify", process: "Spotify", rect: [0, 0, 1920, 1080], items, taskbar: [] }, 1920, 1080);
  assert.deepStrictEqual(u.elements[0], { id: 1, kind: "botão", name: "Tocar", point: [500, 500] });
  assert(!u.elements.some((e) => e.name === "Fora" || e.name === "x"));
  assert.strictEqual(u.elements.filter((e) => e.name.startsWith("música")).length, 45);
  assert(u.elements.some((e) => e.name === "Echo Dot de Ana"));
  assert.strictEqual(u.outside, false);
  assert.strictEqual(c.uiList({ rect: [2000, 0, 800, 600], items: [] }, 1920, 1080).outside, true);
}
