using System; using System.IO; using System.Text; using System.Diagnostics; using System.Runtime.InteropServices; using System.Windows.Forms; using System.Drawing; using System.Threading;
class W {
 delegate void D(IntPtr k, uint e, IntPtr h, int o, int c, uint t, uint ms);
 [DllImport("user32.dll")] static extern IntPtr SetWinEventHook(uint a, uint b, IntPtr m, D d, uint p, uint t, uint f);
 [DllImport("user32.dll", CharSet=CharSet.Unicode)] static extern int GetClassName(IntPtr h, StringBuilder s, int n);
 [DllImport("user32.dll", CharSet=CharSet.Unicode)] static extern int GetWindowText(IntPtr h, StringBuilder s, int n);
 [DllImport("user32.dll")] static extern bool IsWindowVisible(IntPtr h);
 [DllImport("user32.dll")] static extern uint GetWindowThreadProcessId(IntPtr h, out uint p);
 static D keep;
 static void Snap(string dir, long at) { new Thread(() => { foreach (var w in new[]{0,80,250}) { Thread.Sleep(w); try { var b = Screen.PrimaryScreen.Bounds; using (var m = new Bitmap(b.Width, b.Height)) { using (var g = Graphics.FromImage(m)) g.CopyFromScreen(0, 0, 0, 0, b.Size); m.Save(Path.Combine(dir, "screen-" + at + "-" + w + ".png")); } } catch {} } }).Start(); }
 [STAThread] static void Main(string[] a) {
  var o = new StreamWriter(new FileStream(a[0], FileMode.Create, FileAccess.Write, FileShare.ReadWrite)); o.AutoFlush = true;
  keep = (k, e, h, ob, c, t, ms) => { if (ob != 0 || c != 0 || (e != 0x8000 && e != 0x8002)) return;
   var s = new StringBuilder(200); GetClassName(h, s, 200); var cl = s.ToString();
   if (cl != "ConsoleWindowClass" && cl != "CASCADIA_HOSTING_WINDOW_CLASS" && cl != "PseudoConsoleWindow") return;
   var x = new StringBuilder(400); GetWindowText(h, x, 400); uint p; GetWindowThreadProcessId(h, out p); string n = "?"; try { n = Process.GetProcessById((int)p).ProcessName; } catch {}
   if (e == 0x8002 && IsWindowVisible(h)) Snap(a[1], DateTimeOffset.UtcNow.ToUnixTimeMilliseconds());
   o.WriteLine(DateTimeOffset.UtcNow.ToUnixTimeMilliseconds() + "|" + (e == 0x8000 ? "create" : "SHOW") + "|" + cl + "|visible=" + IsWindowVisible(h) + "|" + n + "|" + x); };
  SetWinEventHook(0x8000, 0x8002, IntPtr.Zero, keep, 0, 0, 0); o.WriteLine("ready"); Application.Run(); } }
