// throwaway: the server's fs.stat fails or answers one inode for every folder while the switch file is there
import fs from "node:fs"; import { syncBuiltinESMExports } from "node:module";
const real = fs.stat, f = process.env.FAULT; let calls = 0;
fs.stat = (p, o, cb) => { calls++; if (typeof o === "function") return real(p, o); let m = ""; try { m = fs.readFileSync(f, "utf8"); } catch {}
  if (m.startsWith("eio ") && String(p) === m.slice(4)) return process.nextTick(cb, Object.assign(new Error("EIO: i/o error, stat"), { code: "EIO", syscall: "stat", path: p }));
  real(p, o, (e, s) => { if (!e && m.startsWith("ino ") && s.isDirectory()) s.ino = BigInt(m.slice(4)); cb(e, s); }); };
syncBuiltinESMExports();
process.on("SIGUSR2", () => { console.log(`STATCALLS ${calls}`); });
