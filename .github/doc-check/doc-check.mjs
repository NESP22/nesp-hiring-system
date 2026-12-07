#!/usr/bin/env node
// Doc check (NESP cleanup plan steps 5 and 6). Same file in every NESP22 repo.
// 1. SPEC.md has the required headings.
// 2. Local links in SPEC.md, README.md, RUNBOOK.md, CLAUDE.md and AGENTS.md point at files that exist.
// 3. Every docs/*.mmd parses as Mermaid (needs mermaid + jsdom; CI installs them, see doc-check.yml).
// 4. On a pull request: a change to a workflow, dependency list, deploy target or scheduled-task
//    script must update SPEC.md or docs/system.mmd in the same PR, or say why not in the PR body
//    with a line "Spec: no change needed - <reason>".
// Reads only files in this checkout. Prints file paths, never file contents.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

export const REQUIRED_HEADINGS = [
  "What it does", "Who relies on it", "Who maintains it", "What starts it",
  "What it reads", "What it produces", "What depends on it", "How to know the main job worked"
];
const DOC_FILES = ["SPEC.md", "README.md", "RUNBOOK.md", "CLAUDE.md", "AGENTS.md"];
const SPEC_TRIGGERS = [
  /^\.github\/workflows\//u, /(^|\/)package\.json$/u, /(^|\/)requirements[^/]*\.txt$/u, /(^|\/)pyproject\.toml$/u,
  /(^|\/)wrangler\.(toml|json|jsonc)$/u, /(^|\/)render\.ya?ml$/u, /(^|\/)netlify\.toml$/u, /(^|\/)vercel\.json$/u,
  /(^|\/)Dockerfile$/u, /(^|\/)docker-compose[^/]*\.ya?ml$/u, /(^|\/)supabase\/config\.toml$/u,
  /(^|\/)register[^/]*\.ps1$/iu,
  // Scheduled-task and startup entry scripts on THEBOSS (see SPEC.md "What starts it").
  /^today\/(run_live|install_[^/]+)\.ps1$/u, /^phone\/publish\.cmd$/u, /^reload_[^/]+\.ps1$/u, /^app\.py$/u
];

export function checkHeadings(spec) {
  const have = new Set([...spec.matchAll(/^##\s+(.+?)\s*$/gmu)].map((m) => m[1].trim()));
  return REQUIRED_HEADINGS.filter((h) => !have.has(h));
}

export function checkLinks(markdown, root, label) {
  const text = markdown.replace(/```[\s\S]*?```/gu, "").replace(/`[^`\n]*`/gu, "");
  const bad = [];
  // A link target is either plain (no spaces) or wrapped in <angle brackets> (may hold spaces).
  for (const m of text.matchAll(/\]\((?:<([^<>\n]*)>|([^)\s]+))(?:\s+"[^"]*")?\)/gu)) {
    const target = m[1] ?? m[2];
    if (/^[a-z][a-z0-9+.-]*:/iu.test(target) || target.startsWith("#")) continue;
    if (!localLinkOk(target, root)) bad.push(`${label} -> ${target}`);
  }
  return bad;
}

// The file part of a link (before any ?query or #anchor), decoded; null when it cannot be a file name
// (bad % escape, NUL byte, absolute path).
function linkFile(target) {
  let file;
  try { file = decodeURIComponent(target.split(/[?#]/u)[0]); } catch { return null; }
  return file.includes("\0") || path.isAbsolute(file) ? null : file;
}

// "..foo.md" is a file name inside the checkout; only a whole ".." path segment leaves it.
function insideRoot(base, full) {
  const rel = path.relative(base, full);
  return !(rel === ".." || rel.startsWith(`..${path.sep}`) || path.isAbsolute(rel));
}

// A symlink inside the checkout can still point outside it, so compare the real paths too.
function realInside(base, full) {
  try { return insideRoot(fs.realpathSync(base), fs.realpathSync(full)); } catch { return false; }
}

// Only files inside this checkout count; a link that leaves it is reported, never looked up.
function localLinkOk(target, root) {
  const file = linkFile(target);
  if (file === null) return false;
  if (!file) return true;
  const base = path.resolve(root);
  const full = path.resolve(base, file);
  if (!insideRoot(base, full) || !fs.existsSync(full)) return false;
  return realInside(base, full);
}

// A Mermaid error message can quote the diagram; keep only the file and the line number.
export function mermaidProblem(file, e) {
  const line = /line (\d+)/iu.exec(String(e?.message || e))?.[1];
  return `docs/${file} does not parse${line ? ` (line ${line})` : ""}`;
}

export function specRuleViolations(changedFiles, prBody) {
  if (changedFiles.some((f) => f === "SPEC.md" || f === "docs/system.mmd")) return [];
  // Any reason on the same line counts ("- CI" is enough); an empty reason does not.
  if (/^Spec: no change needed[ \t]*[-:][ \t]*\S/imu.test(prBody || "")) return [];
  return changedFiles.filter((f) => SPEC_TRIGGERS.some((re) => re.test(f)));
}

async function parseMermaidFiles(root) {
  const dir = path.join(root, "docs");
  const files = fs.existsSync(dir) ? fs.readdirSync(dir).filter((f) => f.endsWith(".mmd")) : [];
  if (!files.length) return ["docs/system.mmd is missing"];
  let mermaid;
  try {
    const { JSDOM } = await import("jsdom");
    const dom = new JSDOM("<!doctype html><html><body></body></html>", { pretendToBeVisual: true });
    globalThis.window = dom.window; globalThis.document = dom.window.document;
    globalThis.DOMParser = dom.window.DOMParser; globalThis.Element = dom.window.Element;
    globalThis.HTMLElement = dom.window.HTMLElement;
    try { Object.defineProperty(globalThis, "navigator", { value: dom.window.navigator, configurable: true }); } catch { /* read-only */ }
    mermaid = (await import("mermaid")).default;
    mermaid.initialize({ startOnLoad: false });
  } catch {
    return ["mermaid/jsdom not installed: run npm i --no-save mermaid@11.17.2 jsdom@25.0.1"];
  }
  const bad = [];
  for (const f of files) {
    try { await mermaid.parse(fs.readFileSync(path.join(dir, f), "utf8")); }
    catch (e) { bad.push(mermaidProblem(f, e)); }
  }
  return bad;
}

async function main() {
  const root = process.cwd();
  const problems = [];
  if (!fs.existsSync(path.join(root, "SPEC.md"))) problems.push("SPEC.md is missing");
  else for (const h of checkHeadings(fs.readFileSync(path.join(root, "SPEC.md"), "utf8"))) problems.push(`SPEC.md needs heading: ## ${h}`);
  for (const f of DOC_FILES) {
    const p = path.join(root, f);
    if (fs.existsSync(p)) problems.push(...checkLinks(fs.readFileSync(p, "utf8"), root, f).map((b) => `broken link ${b}`));
  }
  problems.push(...await parseMermaidFiles(root));
  const changedList = process.env.DOC_CHECK_CHANGED_FILES;
  if (changedList && fs.existsSync(changedList)) {
    const changed = fs.readFileSync(changedList, "utf8").split(/\r?\n/u).filter(Boolean);
    const body = process.env.DOC_CHECK_PR_BODY_FILE && fs.existsSync(process.env.DOC_CHECK_PR_BODY_FILE)
      ? fs.readFileSync(process.env.DOC_CHECK_PR_BODY_FILE, "utf8") : "";
    for (const f of specRuleViolations(changed, body)) {
      problems.push(`${f} changed but SPEC.md / docs/system.mmd did not (or add "Spec: no change needed - <reason>" to the PR body)`);
    }
  }
  if (problems.length) {
    console.error(`doc-check found ${problems.length} problem(s):`);
    for (const p of problems) console.error(`  - ${p}`);
    process.exit(1);
  }
  console.log("doc-check ok: SPEC.md headings, local links and Mermaid diagrams");
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) await main();
