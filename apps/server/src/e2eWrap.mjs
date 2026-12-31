// stands where the muse binary would: stand-in API options after `serve`, both directions logged; `old` hides the new method from the host
import { spawn } from "node:child_process"; import fs from "node:fs"; import readline from "node:readline";
const [exe, port, dir, old, ...a] = process.argv.slice(2); const serve = a[0] === "serve";
const x = serve ? ["serve", "--model", "muse-spark-1.2", "-c", `endpoint_transport.base_url="http://127.0.0.1:${port}/v1"`, "-c", 'endpoint_transport.auth="bearer"', ...a.slice(1)] : a;
if (!serve) { const c = spawn(exe, x, { stdio: "inherit" }); c.on("exit", (k) => process.exit(k ?? 1)); } else {
  const c = spawn(exe, x, { stdio: ["pipe", "pipe", "inherit"] }); const log = (f, l) => fs.appendFileSync(`${dir}/${f}`, l + "\n");
  readline.createInterface({ input: process.stdin }).on("line", (l) => { log("in.log", l); c.stdin.write((old === "old" ? l.replace("session/setReasoningEffort", "session/setReasoningEffortGone") : l) + "\n"); }).on("close", () => c.stdin.end());
  readline.createInterface({ input: c.stdout }).on("line", (l) => { log("wire.log", l); process.stdout.write(l + "\n"); }); c.on("exit", (k) => process.exit(k ?? 1)); for (const s of ["SIGTERM", "SIGINT"]) process.on(s, () => c.kill(s)); }
