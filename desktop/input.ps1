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

# ---------- elementos reais da tela (UI Automation): nome, tipo e posição de botões, campos, itens ----------
$script:uiaReady = $false
function Get-UiItems($root, [int]$max) {
  $A = [System.Windows.Automation.AutomationElement]
  $conds = @()
  foreach ($t in "Button","SplitButton","CheckBox","ComboBox","Edit","Hyperlink","ListItem","MenuItem","RadioButton","TabItem","TreeItem","DataItem","Slider","Text") {
    $conds += New-Object System.Windows.Automation.PropertyCondition($A::ControlTypeProperty, [System.Windows.Automation.ControlType]::$t)
  }
  $or = New-Object System.Windows.Automation.OrCondition -ArgumentList (,[System.Windows.Automation.Condition[]]$conds)
  $on = New-Object System.Windows.Automation.PropertyCondition($A::IsOffscreenProperty, $false)
  $cond = New-Object System.Windows.Automation.AndCondition -ArgumentList (,[System.Windows.Automation.Condition[]]@($or, $on))
  $cr = New-Object System.Windows.Automation.CacheRequest
  $cr.Add($A::NameProperty); $cr.Add($A::ControlTypeProperty); $cr.Add($A::BoundingRectangleProperty)
  $scope = $cr.Activate()
  try { $found = $root.FindAll([System.Windows.Automation.TreeScope]::Descendants, $cond) } finally { $scope.Dispose() }
  $list = New-Object System.Collections.ArrayList
  foreach ($e in $found) {
    if ($list.Count -ge $max) { break }
    $n = $e.Cached.Name
    if ([string]::IsNullOrWhiteSpace($n)) { continue }
    $b = $e.Cached.BoundingRectangle
    if ($b.IsEmpty -or $b.Width -lt 2 -or $b.Height -lt 2) { continue }
    if ($n.Length -gt 120) { $n = $n.Substring(0, 120) }
    [void]$list.Add(@($e.Cached.ControlType.ProgrammaticName.Replace("ControlType.", ""), $n, [int]$b.X, [int]$b.Y, [int]$b.Width, [int]$b.Height))
  }
  return ,$list
}
function Get-Ui([uint32]$skip) {
  if (-not $script:uiaReady) { Add-Type -AssemblyName UIAutomationClient; Add-Type -AssemblyName UIAutomationTypes; $script:uiaReady = $true }
  $h = [IACIn]::TargetWindow($skip)
  $o = @{ window = ""; process = ""; rect = @(); items = @(); taskbar = @() }
  if ($h -ne [IntPtr]::Zero) {
    $root = [System.Windows.Automation.AutomationElement]::FromHandle($h)
    $o.window = $root.Current.Name
    $procId = [uint32]0; [void][IACIn]::GetWindowThreadProcessId($h, [ref]$procId)
    try { $o.process = (Get-Process -Id $procId).ProcessName } catch {}
    $r = $root.Current.BoundingRectangle
    if (-not $r.IsEmpty) { $o.rect = @([int]$r.X, [int]$r.Y, [int]$r.Width, [int]$r.Height) }
    $items = Get-UiItems $root 900
    # apps feitos em Chromium (Spotify, navegadores) só montam a árvore depois da primeira consulta
    if ($items.Count -lt 8) { Start-Sleep -Milliseconds 800; $items = Get-UiItems $root 900 }
    $o.items = $items
  }
  try { $tb = [IACIn]::Taskbar(); if ($tb -ne [IntPtr]::Zero) { $o.taskbar = Get-UiItems ([System.Windows.Automation.AutomationElement]::FromHandle($tb)) 30 } } catch {}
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
