// Ponte segura entre o site do Jarvis e o controle do PC (só funciona dentro do app).
"use strict";
const { contextBridge, ipcRenderer } = require("electron");
const clean = (e) => { throw new Error(String((e && e.message) || e).replace(/^Error invoking remote method '[^']+': (Error: )?/, "")); };
contextBridge.exposeInMainWorld("iaDesktop", {
  app: "jarvis-desktop",
  nativeConsent: true, // a permissão de controle é pedida numa janela do Windows
  info: () => ipcRenderer.invoke("pc:info").catch(clean),
  screenshot: () => ipcRenderer.invoke("pc:shot").catch(clean),
  act: (a) => ipcRenderer.invoke("pc:act", a).catch(clean),
  mini: (on) => ipcRenderer.invoke("pc:mini", !!on).catch(clean),
  onStop: (cb) => { ipcRenderer.on("pc:stop", () => cb()); },
  updateState: () => ipcRenderer.invoke("app:update-state").catch(clean),
  checkUpdate: () => ipcRenderer.invoke("app:check-update").catch(clean),
  installUpdate: () => ipcRenderer.invoke("app:install-update").catch(clean),
  web: {
    open: (url) => ipcRenderer.invoke("web:open", url).catch(clean),
    snapshot: () => ipcRenderer.invoke("web:snapshot").catch(clean),
    act: (a) => ipcRenderer.invoke("web:act", a).catch(clean),
    working: (on, status) => ipcRenderer.invoke("web:working", !!on, status || "").catch(clean),
    show: (focus) => ipcRenderer.invoke("web:show", !!focus).catch(clean),
    onStop: (cb) => { ipcRenderer.on("web:stop", () => cb()); },
    close: () => ipcRenderer.invoke("web:close").catch(clean),
    nav: (d) => ipcRenderer.invoke("web:nav", d).catch(clean),
    openExternal: () => ipcRenderer.invoke("web:openExternal").catch(clean),
    onPanel: (cb) => { ipcRenderer.on("web:panel", (_e, st) => cb(st)); },
  },
  ext: {
    info: () => ipcRenderer.invoke("ext:info").catch(clean),
    sync: () => ipcRenderer.invoke("ext:sync").catch(clean),
    open: () => ipcRenderer.invoke("ext:open").catch(clean),
  },
  wake: {
    active: (on) => ipcRenderer.invoke("wake:active", !!on).catch(() => {}),
    show: () => ipcRenderer.invoke("wake:show").catch(() => {}),
    onSet: (cb) => { ipcRenderer.on("wake:set", (_e, on) => cb(!!on)); },
  },
  voiceActive: (on) => ipcRenderer.invoke("voice:active", !!on).catch(() => {}),
  onVoiceToggle: (cb) => { ipcRenderer.on("voice:toggle", () => cb()); },
  onUpdate: (cb) => { ipcRenderer.on("app:update", (_e, st) => cb(st)); },
});
