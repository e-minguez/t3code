// Stand-in for a project's own worktree commands on Windows. argv: create|remove <config.json>
import CP from "node:child_process"; import fs from "node:fs"; import P from "node:path";
const [, , kind, file] = process.argv; const c = JSON.parse(fs.readFileSync(file, "utf8")); const { R, o } = c; const W = process.env.T3_WORKTREE_ROOT, PP = process.env.T3_WORKTREE_PROJECT_PATH, B = process.env.T3_WORKTREE_BRANCH, proj = process.env.T3_PROJECT_ROOT, ctl = P.join(R, "ctl");
const git = (cwd, ...a) => { const r = CP.spawnSync("git", a, { cwd, encoding: "utf8" }); if (r.status) { console.error(r.stderr); process.exit(3); } };
const dir = (d) => fs.mkdirSync(d, { recursive: true }), link = (to, at) => fs.symlinkSync(to, at, process.platform === "win32" ? "junction" : "dir"), rm = (d) => fs.rmSync(d, { recursive: true, force: true, maxRetries: 40, retryDelay: 250 });
const hold = async (mark) => { fs.writeFileSync(P.join(ctl, mark), ""); for (let i = 0; i < 2400 && !fs.existsSync(P.join(ctl, "go")); i++) await new Promise((r) => setTimeout(r, 100)); };
if (kind === "create") {
  if (o.linkedProject) { dir(P.join(W, "pk")); dir(P.join(R, "managed")); git(proj, "worktree", "add", "-q", "-b", B, P.join(R, "managed", "app")); link(P.join(R, "managed", "app"), PP); }
  else if (o.linkedPk) { dir(P.join(P.dirname(P.dirname(W)), "ext", B.replaceAll("/", "-"), "pk")); git(proj, "worktree", "add", "-q", "-b", B, P.join(P.dirname(P.dirname(W)), "ext", B.replaceAll("/", "-"), "pk", "app")); link(P.join(P.dirname(P.dirname(W)), "ext", B.replaceAll("/", "-"), "pk"), P.join(W, "pk")); }
  else if (o.linkedParent) link(P.join(R, "outside"), P.join(W, "pk"));
  else if (o.plain) { dir(PP); fs.symlinkSync(P.join(proj, "notes.txt"), P.join(PP, "notes.txt"), "file"); }
  else { dir(P.join(W, "pk")); git(proj, "worktree", "add", "-q", "-b", B, PP); }
  if (o.race) { await hold("created"); process.exit(7); }
  if (o.linkedDocs) { dir(P.join(R, "managed")); git(P.join(R, "docs"), "worktree", "add", "-q", "-b", B, P.join(R, "managed", "docs")); link(P.join(R, "managed", "docs"), P.join(W, "docs")); }
  else git(P.join(R, "docs"), "worktree", "add", "-q", "-b", B, P.join(W, "docs"));
  if (o.commit) await hold("created");
  if (o.fail && !fs.existsSync(P.join(ctl, "nofail"))) process.exit(7);
} else {
  fs.writeFileSync(P.join(ctl, "teardown"), "");
  if (o.gated) await hold("teardown");
  if (o.swap === "docs") { rm(P.join(W, "docs")); link(P.join(R, "mine", "docs"), P.join(W, "docs")); }
  if (o.swap === "pk") { rm(P.join(W, "pk")); link(P.join(R, "outside"), P.join(W, "pk")); }
  if (o.swap === "root") { rm(W); link(P.join(R, "outside"), W); }
  if (o.swap === "R") { rm(W); link(R, W); }
  if (o.swap) fs.writeFileSync(P.join(ctl, "swapped"), "");
}
