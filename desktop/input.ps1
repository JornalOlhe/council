# Jarvis — controle de mouse e teclado no Windows (lê um comando por linha, responde OK/ERR)
$ErrorActionPreference = "Stop"
Add-Type -TypeDefinition @"
using System;
using System.Runtime.InteropServices;
public static class IACIn {
  [DllImport("user32.dll")] public static extern bool SetProcessDPIAware();
  [DllImport("user32.dll")] public static extern bool SetCursorPos(int x, int y);
  [DllImport("user32.dll")] public static extern void mouse_event(uint f, int dx, int dy, int d, UIntPtr e);
  [DllImport("user32.dll")] public static extern void keybd_event(byte vk, byte sc, uint f, UIntPtr e);
  [DllImport("user32.dll")] public static extern int GetSystemMetrics(int i);
  [StructLayout(LayoutKind.Sequential)] public struct RECT { public int L, T, R, B; }
  [DllImport("user32.dll")] static extern IntPtr GetForegroundWindow();
  [DllImport("user32.dll")] static extern IntPtr GetTopWindow(IntPtr h);
  [DllImport("user32.dll")] static extern IntPtr GetWindow(IntPtr h, uint cmd);
  [DllImport("user32.dll")] static extern bool IsWindowVisible(IntPtr h);
  [DllImport("user32.dll")] static extern bool IsIconic(IntPtr h);
  [DllImport("user32.dll")] static extern int GetWindowTextLength(IntPtr h);
  [DllImport("user32.dll")] static extern bool GetWindowRect(IntPtr h, out RECT r);
  [DllImport("user32.dll")] public static extern uint GetWindowThreadProcessId(IntPtr h, out uint pid);
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern IntPtr FindWindow(string cls, string title);
  static bool Usable(IntPtr h, uint skip) { if (h == IntPtr.Zero || !IsWindowVisible(h) || IsIconic(h)) return false; uint pid; GetWindowThreadProcessId(h, out pid); return pid != skip; }
  // janela em foco; se for a do próprio Jarvis, a próxima janela de verdade atrás dela
  public static IntPtr TargetWindow(uint skip) {
    IntPtr f = GetForegroundWindow(); if (Usable(f, skip)) return f;
    for (IntPtr h = GetTopWindow(IntPtr.Zero); h != IntPtr.Zero; h = GetWindow(h, 2)) {
      RECT r; if (Usable(h, skip) && GetWindowTextLength(h) > 0 && GetWindowRect(h, out r) && r.R - r.L > 300 && r.B - r.T > 200) return h;
    }
    return IntPtr.Zero;
  }
  public static IntPtr Taskbar() { return FindWindow("Shell_TrayWnd", null); }
  public static void Click(string b, int n) {
    uint dn = 2, up = 4;
    if (b == "right") { dn = 8; up = 16; }
    for (int i = 0; i < n; i++) { mouse_event(dn, 0, 0, 0, UIntPtr.Zero); System.Threading.Thread.Sleep(30); mouse_event(up, 0, 0, 0, UIntPtr.Zero); System.Threading.Thread.Sleep(70); }
  }
  public static void Down() { mouse_event(2, 0, 0, 0, UIntPtr.Zero); }
  public static void Up() { mouse_event(4, 0, 0, 0, UIntPtr.Zero); }
  public static void Wheel(int d) { mouse_event(0x0800, 0, 0, d, UIntPtr.Zero); }
  static bool Ext(byte vk) { return vk == 0x25 || vk == 0x26 || vk == 0x27 || vk == 0x28 || vk == 0x2D || vk == 0x2E || vk == 0x21 || vk == 0x22 || vk == 0x23 || vk == 0x24 || vk == 0x5B; }
  public static void Key(byte vk, bool down) { uint f = down ? 0u : 2u; if (Ext(vk)) f |= 1u; keybd_event(vk, 0, f, UIntPtr.Zero); }
}
"@
[IACIn]::SetProcessDPIAware() | Out-Null

# ---------- elementos reais da tela (UI Automation nativa): nome, tipo e posição de botões, campos, itens ----------
# a API nativa (COM) enxerga janelas clássicas e apps feitos em Chromium; a biblioteca .NET antiga não vê os botões
$script:uiaReady = $false
$uiaCode = @"
using System;
using System.Collections.Generic;
using System.Runtime.InteropServices;
// só os métodos usados têm assinatura; os m* guardam a posição na tabela da interface
[ComImport, Guid("30cbe57d-d9d0-452a-ab13-7ac5ac4825ee"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
public interface IUia {
  void m1(); void m2(); void m3();
  IUiaElement ElementFromHandle(IntPtr hwnd);
  void m5(); void m6(); void m7(); void m8(); void m9(); void m10(); void m11(); void m12(); void m13(); void m14(); void m15(); void m16(); void m17();
  IUiaCache CreateCacheRequest();
  IntPtr CreateTrueCondition();
}
[ComImport, Guid("d22108aa-8ac5-49a5-837b-37bbb3d7591e"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
public interface IUiaElement {
  void m1(); void m2(); void m3(); void m4(); void m5();
  IUiaArray FindAllBuildCache(int scope, IntPtr condition, IUiaCache cache);
  void m7();
  [return: MarshalAs(UnmanagedType.Struct)] object Current(int property);
  void m9();
  [return: MarshalAs(UnmanagedType.Struct)] object Cached(int property);
}
[ComImport, Guid("14314595-b4bc-4055-95f2-58f2e42c9855"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
public interface IUiaArray { int Length(); IUiaElement Get(int index); }
[ComImport, Guid("b32a92b5-bc25-4078-9c08-d7ee95c48e03"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
public interface IUiaCache { void Add(int property); }
public static class IACUi {
  const int RECT = 30001, TYPE = 30003, NAME = 30005, OFFSCREEN = 30022, DESCENDANTS = 4;
  static IUia uia;
  static IUia Api() { if (uia == null) uia = (IUia)Activator.CreateInstance(Type.GetTypeFromCLSID(new Guid("ff48dba4-60ef-4201-aa87-54103eef594e"))); return uia; }
  static string Kind(int t) {
    switch (t) {
      case 50000: return "Button"; case 50002: return "CheckBox"; case 50003: return "ComboBox"; case 50004: return "Edit";
      case 50005: return "Hyperlink"; case 50007: return "ListItem"; case 50011: return "MenuItem"; case 50013: return "RadioButton";
      case 50015: return "Slider"; case 50019: return "TabItem"; case 50020: return "Text"; case 50024: return "TreeItem";
      case 50029: return "DataItem"; case 50031: return "SplitButton"; default: return null;
    }
  }
  static int[] Box(object value) {
    double[] r = value as double[];
    if (r == null || r.Length < 4 || double.IsInfinity(r[0]) || double.IsInfinity(r[2])) return null;
    return new int[] { (int)r[0], (int)r[1], (int)r[2], (int)r[3] };
  }
  public static string Title(IntPtr h) { return Api().ElementFromHandle(h).Current(NAME) as string; }
  public static int[] Rect(IntPtr h) { return Box(Api().ElementFromHandle(h).Current(RECT)); }
  public static object[] Items(IntPtr h, int max) {
    IUia api = Api();
    IUiaCache cache = api.CreateCacheRequest();
    cache.Add(RECT); cache.Add(TYPE); cache.Add(NAME); cache.Add(OFFSCREEN);
    IntPtr all = api.CreateTrueCondition();
    List<object> list = new List<object>();
    try {
      IUiaArray found = api.ElementFromHandle(h).FindAllBuildCache(DESCENDANTS, all, cache);
      int n = found == null ? 0 : found.Length();
      for (int i = 0; i < n && list.Count < max; i++) {
        try {
          IUiaElement e = found.Get(i);
          string kind = Kind((int)e.Cached(TYPE));
          string name = e.Cached(NAME) as string;
          if (kind == null || name == null || name.Trim().Length == 0 || (bool)e.Cached(OFFSCREEN)) continue;
          int[] b = Box(e.Cached(RECT));
          if (b == null || b[2] < 2 || b[3] < 2) continue;
          if (name.Length > 120) name = name.Substring(0, 120);
          list.Add(new object[] { kind, name, b[0], b[1], b[2], b[3] });
        } catch { }
      }
    } finally { Marshal.Release(all); }
    return list.ToArray();
  }
}
"@
function Get-Ui([uint32]$skip) {
  if (-not $script:uiaReady) { Add-Type -TypeDefinition $uiaCode; $script:uiaReady = $true }
  $h = [IACIn]::TargetWindow($skip)
  $o = @{ window = ""; process = ""; rect = @(); items = @(); taskbar = @() }
  if ($h -ne [IntPtr]::Zero) {
    $o.window = [IACUi]::Title($h)
    $procId = [uint32]0; [void][IACIn]::GetWindowThreadProcessId($h, [ref]$procId)
    try { $o.process = (Get-Process -Id $procId).ProcessName } catch {}
    $r = [IACUi]::Rect($h)
    if ($r) { $o.rect = $r }
    $items = [IACUi]::Items($h, 900)
    # apps feitos em Chromium (Spotify, navegadores) só montam a árvore depois da primeira consulta
    if ($items.Count -lt 8) { Start-Sleep -Milliseconds 800; $items = [IACUi]::Items($h, 900) }
    $o.items = $items
  }
  try { $tb = [IACIn]::Taskbar(); if ($tb -ne [IntPtr]::Zero) { $o.taskbar = [IACUi]::Items($tb, 30) } } catch {}
  return [Convert]::ToBase64String([Text.Encoding]::UTF8.GetBytes((ConvertTo-Json $o -Depth 4 -Compress)))
}
[Console]::Out.WriteLine("READY " + [IACIn]::GetSystemMetrics(0) + " " + [IACIn]::GetSystemMetrics(1))
while ($true) {
  $line = [Console]::In.ReadLine()
  if ($line -eq $null) { break }
  $out = "OK"
  try {
    $p = $line.Trim().Split(" ")
    switch ($p[0]) {
      "size"  { $out = "OK " + [IACIn]::GetSystemMetrics(0) + " " + [IACIn]::GetSystemMetrics(1) }
      "ui"    { $out = "OK " + (Get-Ui ([uint32]$p[1])) }
      "move"  { [IACIn]::SetCursorPos([int]$p[1], [int]$p[2]) | Out-Null }
      "click" { [IACIn]::Click($p[1], [int]$p[2]) }
      "down"  { [IACIn]::Down() }
      "up"    { [IACIn]::Up() }
      "wheel" { [IACIn]::Wheel([int]$p[1]) }
      "key"   {
        $ks = $p[1].Split("+")
        foreach ($k in $ks) { [IACIn]::Key([byte][int]$k, $true); Start-Sleep -Milliseconds 20 }
        [array]::Reverse($ks)
        foreach ($k in $ks) { [IACIn]::Key([byte][int]$k, $false); Start-Sleep -Milliseconds 20 }
      }
      default { throw "comando desconhecido: " + $p[0] }
    }
  } catch { $out = "ERR " + $_.Exception.Message.Replace("`r", " ").Replace("`n", " ") }
  [Console]::Out.WriteLine($out)
}
