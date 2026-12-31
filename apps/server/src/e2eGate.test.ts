// @ts-nocheck -- throwaway e2e proof
import * as CP from "node:child_process"; import * as FS from "node:fs"; import * as P from "node:path"; import { it } from "vite-plus/test";
it("task folders, one server per case", async () => {
  const [rev, cases] = FS.readFileSync(P.join(import.meta.dirname, "e2eLabel.txt"), "utf8").trim().split("_"); const env = { ...process.env }; for (const k of Object.keys(env)) if (/^(GIT_|VITEST|NODE_ENV$|NODE_OPTIONS$|T3CODE_)/i.test(k)) delete env[k];
  const put = (d) => { for (let i = 0, b = Buffer.from(d); b.length; i++) { try { b = b.subarray(FS.writeSync(1, b)); } catch (e) { if (e.code !== "EAGAIN" || i > 4000) throw e; Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 10); } } };
  const queue = cases.split(","), codes = []; const worker = async () => { for (let k; (k = queue.shift()); ) { const c = CP.spawn(process.execPath, ["--no-warnings", P.join(import.meta.dirname, "e2eTf.mjs"), rev, k], { env, stdio: ["ignore", "pipe", "pipe"] }); let o = ""; c.stdout.on("data", (d) => (o += d)); c.stderr.on("data", (d) => (o += d)); codes.push(await new Promise((r) => c.on("exit", r))); put(o.split("\n").map((l) => l.replace(`E2E ${rev} |`, `E2E ${rev} | [${k}]`)).join("\n") + "\n"); } };
  await Promise.all([worker(), worker(), worker(), worker()]); if (codes.some(Boolean)) throw new Error("driver exits " + codes);
}, 1_500_000);
