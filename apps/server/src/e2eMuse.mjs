// node e2eMuse.mjs <label> [old]: real server, real muse, stand-in API; a thread at xhigh, then at low, each launching a background workflow
import CP from "node:child_process"; import FS from "node:fs"; import P from "node:path"; import OS from "node:os"; import C from "node:crypto"; import { Readable } from "node:stream"; import { pipeline } from "node:stream/promises";
const [, , rev, also] = process.argv, WIN = process.platform === "win32", here = import.meta.dirname, bin = P.join(here, "bin.ts"), sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const T0 = Date.now(), out = (l, s) => console.log(`E2E ${l} | ${Math.round((Date.now() - T0) / 1000)}s ${s}`); const V = "1.5.5-R11585.1", U = `https://lookaside.facebook.com/lookaside/muse/download/?channel=muse&version=${V}`;
const root = FS.realpathSync.native(FS.mkdtempSync(P.join(OS.tmpdir(), "muse-"))), exe = P.join(root, WIN ? "muse-bin.exe" : "muse-bin");
const art = (await (await fetch(`${U}&file=manifest.json`)).json()).artifacts[WIN ? "x86_windows" : process.arch === "arm64" ? "aarch64_macos" : "x86_macos"];
const h = C.createHash("sha256"), r = await fetch(art.url); await pipeline(Readable.fromWeb(r.body), async function* (s) { for await (const c of s) { h.update(c); yield c; } }, FS.createWriteStream(exe, { mode: 0o755 })); if (h.digest("hex") !== art.checksum) throw new Error("checksum");
out(rev, `os ${OS.version()} ${OS.release()} ${process.arch} node ${process.version}, ${CP.spawnSync(exe, ["--version"], { encoding: "utf8" }).stdout?.trim()} checksum ok`);
const lines = (f) => FS.existsSync(f) ? FS.readFileSync(f, "utf8").split("\n").filter(Boolean) : [];
async function one(L, port, old) {
  const R = P.join(root, L), H = P.join(R, "home"), D = P.join(R, "t3"), proj = P.join(R, "proj"); for (const d of [H, proj, P.join(D, "userdata")]) FS.mkdirSync(d, { recursive: true });
  const env = { ...process.env, T3CODE_TELEMETRY_ENABLED: "0", DO_NOT_TRACK: "1", HOME: H, USERPROFILE: H, XDG_CONFIG_HOME: P.join(H, ".config"), XDG_DATA_HOME: P.join(H, ".data"), XDG_STATE_HOME: P.join(H, ".state") };
  const g = (...a) => CP.execFileSync("git", ["-c", "user.name=x", "-c", "user.email=x@example.invalid", ...a], { cwd: proj }); FS.writeFileSync(P.join(proj, "a.txt"), "hi\n"); g("init", "-q", "-b", "main"); g("add", "-A"); g("commit", "-qm", "a");
  const args = [P.join(here, "e2eWrap.mjs"), exe, String(port + 1), R, old ? "old" : "new"], f = P.join(R, WIN ? "muse.cmd" : "muse");
  FS.writeFileSync(f, WIN ? `@"${process.execPath}" ${args.map((a) => `"${a}"`).join(" ")} %*\r\n` : `#!/bin/sh\nexec "${process.execPath}" ${args.map((a) => `"${a}"`).join(" ")} "$@"\n`, { mode: 0o755 });
  FS.writeFileSync(P.join(D, "userdata/settings.json"), JSON.stringify({ providerInstances: { muse_x: { driver: "muse", displayName: "Muse", enabled: true, environment: [{ name: "META_API_KEY", value: "placeholder", sensitive: false }], config: { enabled: true, binaryPath: f } } } }));
  const api = CP.spawn(process.execPath, [P.join(here, "e2eApi.mjs"), String(port + 1), P.join(R, "api.log")], { stdio: "ignore" });
  const cli = (...a) => new Promise((res) => { const c = CP.spawn(process.execPath, ["--no-warnings", bin, ...a], { env, cwd: proj, stdio: ["ignore", "pipe", "pipe"] }); let o = ""; c.stdout.on("data", (d) => (o += d)); c.stderr.on("data", (d) => (o += d)); const t = setTimeout(() => c.kill(), 150000); c.on("exit", (code) => { clearTimeout(t); res({ code, o }); }); });
  out(L, "project add " + (await cli("project", "add", "--base-dir", D, proj)).code);
  let text = ""; const srv = CP.spawn(process.execPath, ["--no-warnings", bin, "serve", "--base-dir", D, "--port", String(port), "--host", "127.0.0.1", "--no-browser", proj], { env, cwd: R, stdio: ["ignore", "pipe", "pipe"] }); srv.stdout.on("data", (d) => (text += d)); srv.stderr.on("data", (d) => (text += d));
  const calls = () => lines(P.join(R, "api.log")).map((l) => JSON.parse(l)).filter((c) => c.kind === "user turn" || c.kind === "follow-up"), follow = async (n) => { for (let i = 0; i < 240 && calls().filter((c) => c.kind === "follow-up").length < n; i++) await sleep(500); await sleep(2500); };
  try {
    for (let i = 0; i < 240; i++) { try { await fetch(`http://127.0.0.1:${port}/`); break; } catch { await sleep(500); } }
    let s; for (let i = 0; i < 40; i++) { s = await cli("thread", "start", "--base-dir", D, "--provider", "muse_x", "--model", "muse-spark-1.2", "--option", "reasoningEffort=xhigh", "--local", "--wait", "--json", proj, "LAUNCH-NOW one"); if (!/No running|is disabled/.test(s.o)) break; await sleep(1000); }
    out(L, `first turn at xhigh: exit ${s.code}`); if (s.code) throw new Error(s.o.slice(0, 1500)); await follow(1);
    const id = /"(?:threadId|id)": ?"([^"]+)"/.exec(s.o)[1]; const c = await cli("thread", "configure", "--base-dir", D, "--provider", "muse_x", "--model", "muse-spark-1.2", "--option", "reasoningEffort=low", id); out(L, `thread set to low: exit ${c.code}`);
    s = await cli("thread", "send", "--base-dir", D, "--wait", "--json", id, "LAUNCH-NOW two"); out(L, `second turn at low: exit ${s.code}`); if (s.code) out(L, s.o.slice(0, 900)); await follow(2);
    s = await cli("thread", "send", "--base-dir", D, "--wait", "--json", id, "LAUNCH-NOW three"); out(L, `third turn, still low: exit ${s.code}`); await follow(3);
  } catch (e) { out(L, "STOPPED " + String(e.stack ?? e).slice(0, 1800) + " SERVER " + text.slice(-1200)); }
  out(L, "RESULT efforts seen by the model API: " + calls().map((c) => `${c.kind} ${c.effort}`).join(" | "));
  const sent = lines(P.join(R, "in.log")).map((l) => { try { return JSON.parse(l); } catch { return {}; } }).filter((m) => m.method === "session/setReasoningEffort"), back = lines(P.join(R, "wire.log")).map((l) => { try { return JSON.parse(l); } catch { return {}; } });
  out(L, "RESULT setter calls: " + (sent.map((m) => { const a = back.find((b) => b.id === m.id && !b.method); return `${m.params.reasoningEffort ?? JSON.stringify(m.params)} -> ${a?.error ? `error ${a.error.code}` : a ? "ok" : "no answer"}`; }).join(", ") || "none"));
  const gone = new Promise((r) => srv.once("exit", r)); if (WIN) CP.spawnSync("taskkill", ["/pid", String(srv.pid), "/T", "/F"]); else srv.kill(); await Promise.race([gone, sleep(8000)]); api.kill();
}
await Promise.all([one(rev, 21000, false), ...(also ? [one(rev + "-older-host", 21100, true)] : [])]); process.exit(0);
