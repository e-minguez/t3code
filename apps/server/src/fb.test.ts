// @ts-nocheck -- throwaway e2e proof, #69683: approval feedback with an image while the request closes elsewhere
import "./e2eEnv.ts";
import { it } from "vite-plus/test"; import { D, FS, P, W, app, claudeApi, claudeInst, out, part, setup, sleep, until, uid } from "./e2eFive.ts";
const CASES = process.env.E2E_CASES.split(",");
it("approval feedback with an image, macOS desktop app", async () => {
  const [exe] = await setup("claude"), root = D.tmp("fb"), proj = D.gitRepo(P.join(root, "recipes")), M = "claude-sonnet-5-6"; let a, x2; FS.mkdirSync(P.join(root, "claude"), { recursive: true });
  const api = await claudeApi(async ({ fresh, all, tools }) => { const ag = tools.find((t) => /^(Agent|Task)$/.test(t)), done = /\[result\]/.test(fresh);
    if (/SUB-CLEAN/.test(all) && !/TWO CLEANS/.test(all)) return done ? { text: "Cleaned." } : { calls: [["Bash", { command: "rm -rf build; sleep 25", description: "Clear the old build" }]] };
    if (done) return { text: "Done." }; if (/TWO CLEANS/.test(fresh)) return { calls: ["one", "two"].map((k) => [ag, { description: "Clean " + k, prompt: "SUB-CLEAN part " + k, subagent_type: "general-purpose", run_in_background: false }]) };
    if (/CLEAN BUILD/.test(fresh)) return { calls: [["Bash", { command: /SLOW/.test(fresh) ? "rm -rf build; sleep 25" : "rm -rf build", description: "Clear the old build" }]] }; return { text: "Hello." }; });
  try {
    a = await app(root, proj, { defaultRuntimeMode: "approval-required", providerInstances: { claudeAgent: claudeInst(exe, api.url, root) }, defaultModelSelection: { instanceId: "claudeAgent", model: M } }); const p = a.p; x2 = await W.connect(a.home, a.origin);
    /* the second client is its own signed-in socket; the image worker or the check before the upload is held inside the window */
    await p.addInitScript(() => { window.__q = []; const s = WebSocket.prototype.send; WebSocket.prototype.send = function (d) { if (window.__ws && typeof d === "string" && /"tag":"(assets|attachments)\./.test(d)) { window.__q.push(() => s.call(this, d)); return; } return s.call(this, d); }; const o = Worker.prototype.postMessage; Worker.prototype.postMessage = function (m, ...r) { if (window.__hold && m && m.task) { window.__q.push(() => o.call(this, m, ...r)); return; } return o.call(this, m, ...r); }; }); await p.reload(); await sleep(3000);
    const png = P.join(root, "shot.png"); FS.writeFileSync(png, await p.screenshot({ clip: { x: 0, y: 0, width: 900, height: 600 } }));
    const cmd = (type, threadId, o) => x2.call("orchestration.dispatchCommand", { type, commandId: uid(), threadId, ...o }), pend = (t) => a.recs("runtime_requests", t).filter((r) => r.status === "pending"), users = (t) => a.recs("messages", t).filter((m) => m.role === "user").map((m) => m.text.slice(0, 24) + ((m.attachments ?? []).length ? " +image" : ""));
    const said = async () => { const t = await a.text(); return /This request is no longer open, so your message wasn't sent/.test(t) ? "NO LONGER OPEN" : /Send approval feedback without attachments or added context/.test(t) ? "GENERAL" : "none"; };
    const state = async () => `draft ${JSON.stringify((await a.box().innerText()).trim())}, images ${await p.locator("form img").filter({ visible: true }).count()}`;
    const start = (title, text) => W.launch(a.ws, a.pid, { title, provider: "claudeAgent", model: M, text, root: true, mode: "approval-required" });
    const park = await start("Parking", "hello"); await until(() => a.over(park, 0), 40_000, "parking thread");
    for (const k of CASES) await part(a, k, async () => { const [where, what, wait] = k.split("."), t = await start(`Case ${where} ${what} ${wait}`, `${what === "two" ? "TWO CLEANS" : "CLEAN BUILD" + (what === "ended" ? "" : " SLOW")} please`); await a.show(t); await until(() => pend(t).length >= (what === "two" ? 2 : 1), 45_000, "approval"); await sleep(1200);
      const r = pend(t).sort((l, m) => String(l.createdAt).localeCompare(String(m.createdAt)))[0]; await a.box().click(); await p.keyboard.insertText("Keep the cache folder"); if (wait === "prep") await p.evaluate(() => { window.__hold = true; });
      await p.locator("input[type=file]").first().setInputFiles(png); await sleep(2500); if (wait === "check") await p.evaluate(() => { window.__ws = true; }); await p.keyboard.press("Enter"); await sleep(1000); const held = await p.evaluate(() => window.__q.length);
      if (where !== "stay") await a.show(park); if (what === "stopped") await cmd("run.interrupt", t, { runId: a.runs(t).at(-1).id }); else if (what !== "open") await cmd("runtime-request.respond", t, { requestId: r.id, decision: "accept" });
      if (what !== "open") await until(() => !pend(t).some((y) => y.id === r.id), 15_000, "closed"); if (what === "ended") await until(() => a.over(t, 0), 20_000, "turn end"); await sleep(2500); if (where === "back") await a.show(t);
      const at = `${pend(t).length} pending, run ${a.runs(t).at(-1).status}`; await p.evaluate(() => { window.__ws = window.__hold = false; for (const f of window.__q.splice(0)) f(); }); await sleep(where === "left" ? 2500 : 4000); if (where === "left") await a.show(t);
      out(`RESULT ${k}: held ${held}, at release ${at} | notice ${await said()} | ${await state()} | messages ${JSON.stringify(users(t))}`); await a.shot(k.replaceAll(".", "-")); const n = users(t).length;
      await a.box().click(); await p.keyboard.press("Enter"); await sleep(4500); out(`RESULT ${k}, Enter again: notice ${await said()} | ${await state()} | new messages ${JSON.stringify(users(t).slice(n))}`); await cmd("run.interrupt", t, { runId: a.runs(t).at(-1).id }).catch(() => {}); await sleep(800); });
  } catch (e) { out("STOPPED " + String(e.stack).slice(0, 1200)); } finally { x2?.close(); await a?.quit().catch(() => {}); api.close(); out("done"); }
}, 1_200_000);
