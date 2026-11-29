// Só no Windows (CI): abre uma janela real, lê os elementos com input.ps1 e clica no botão pelo ponto calculado.
"use strict";
const { spawn } = require("child_process");
const assert = require("assert");
const fs = require("fs"), os = require("os"), path = require("path"), readline = require("readline");
const control = require("./control.js");
const flag = path.join(os.tmpdir(), "jarvis-ui-clicked.txt");
try { fs.unlinkSync(flag); } catch {}
const form = `Add-Type -AssemblyName System.Windows.Forms
$f = New-Object Windows.Forms.Form; $f.Text = "Teste Jarvis"; $f.Width = 520; $f.Height = 360; $f.TopMost = $true; $f.StartPosition = "CenterScreen"
$b = New-Object Windows.Forms.Button; $b.Text = "Conectar a um dispositivo"; $b.SetBounds(120, 120, 260, 60)
$b.Add_Click({ Set-Content -Path '${flag}' -Value ok })
$f.Controls.Add($b); $f.Add_Shown({ $f.Activate() }); [void]$f.ShowDialog()`;
const win = spawn("powershell.exe", ["-NoProfile", "-STA", "-EncodedCommand", Buffer.from(form, "utf16le").toString("base64")], { stdio: "inherit" });
const ps = spawn("powershell.exe", ["-NoProfile", "-ExecutionPolicy", "Bypass", "-File", path.join(__dirname, "input.ps1")]);
ps.stderr.pipe(process.stderr);
const lines = readline.createInterface({ input: ps.stdout })[Symbol.asyncIterator]();
const next = async () => (await lines.next()).value;
const cmd = async (c) => { ps.stdin.write(c + "\n"); const r = await next(); assert(r && r.startsWith("OK"), c + " -> " + r); return r; };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const limit = setTimeout(() => { console.error("tempo esgotado"); win.kill(); ps.kill(); process.exit(1); }, 90000);
(async () => {
  const [, w, h] = (await next()).split(" ").map(Number);
  let ui, button;
  for (let i = 0; i < 8 && !button; i++) {
    await sleep(1000);
    const r = await cmd("ui " + process.pid);
    ui = control.uiList(JSON.parse(Buffer.from(r.slice(3), "base64").toString("utf8")), w, h);
    button = ui.elements.find((e) => e.name === "Conectar a um dispositivo" && !e.bar);
    if (!button) console.log("tentativa", i, ui.window, ui.process, ui.elements.length);
  }
  if (!button) { // diagnóstico: o que o Windows devolve de verdade
    const r = await cmd("ui " + process.pid);
    console.log("BRUTO:", Buffer.from(r.slice(3), "base64").toString("utf8").slice(0, 3000));
    const dump = `Add-Type -AssemblyName UIAutomationClient, UIAutomationTypes
$A = [System.Windows.Automation.AutomationElement]
$w = $A::RootElement.FindFirst([System.Windows.Automation.TreeScope]::Children, (New-Object System.Windows.Automation.PropertyCondition($A::NameProperty, "Teste Jarvis")))
"janela: " + $w.Current.ControlType.ProgrammaticName + " " + $w.Current.ClassName + " " + $w.Current.BoundingRectangle
foreach ($e in $w.FindAll([System.Windows.Automation.TreeScope]::Descendants, [System.Windows.Automation.Condition]::TrueCondition)) { $e.Current.ControlType.ProgrammaticName + " | " + $e.Current.ClassName + " | " + $e.Current.Name + " | off=" + $e.Current.IsOffscreen + " | " + $e.Current.BoundingRectangle }`;
    console.log(require("child_process").execFileSync("powershell.exe", ["-NoProfile", "-EncodedCommand", Buffer.from(dump, "utf16le").toString("base64")], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"], timeout: 30000 }));
  }
  assert(button, "o botão não apareceu na lista de elementos");
  console.log("achou:", ui.window, ui.process, JSON.stringify(button));
  for (const s of control.plan({ type: "click", point: button.point }, w, h)) { if (s.sleep) await sleep(s.sleep); else await cmd(s.cmd); }
  for (let i = 0; i < 20 && !fs.existsSync(flag); i++) await sleep(250);
  assert(fs.existsSync(flag), "o clique não acertou o botão");
  console.log("leitura de elementos e clique no Windows: OK");
  clearTimeout(limit); win.kill(); ps.kill(); process.exit(0);
})().catch((e) => { console.error(e.message); win.kill(); ps.kill(); process.exit(1); });
