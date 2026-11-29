#!/usr/bin/env node
/**
 * Where the work stands, for whichever session is picking it up.
 *
 *   node tools/continue-forward.js
 *
 * Run at the start of a session, or when the owner says "continue forward".
 * Node by choice (Python exists on this machine only as `py`).
 */
const fs = require("node:fs");
const path = require("node:path");
const { execFileSync } = require("node:child_process");

const API = path.resolve(__dirname, "..");
const WORKSPACE = path.resolve(API, "..");
const REPOS = ["nursery-api", "nursery-web"];

// Only services whose absence changes what you can do.
const SERVICES = [
  ["gateway", "http://localhost:4000/health"],
  ["identity", "http://localhost:4104/health"],
  ["catalogue", "http://localhost:4103/health"],
  ["partner", "http://localhost:4101/health"],
  ["inventory", "http://localhost:4102/health"],
  ["web", "http://localhost:3000/"],
];

const rule = (title) => console.log(`\n---- ${title} ${"-".repeat(Math.max(0, 66 - title.length))}`);

function git(repo, ...args) {
  try {
    return execFileSync("git", ["-C", path.join(WORKSPACE, repo), ...args], {
      encoding: "utf8",
      timeout: 20000,
      stdio: ["ignore", "pipe", "ignore"],
    }).trim();
  } catch {
    return "";
  }
}

/** The newest SESSION-LOG.md entry, and its NEXT section if it has one. */
function latestEntry() {
  const file = path.join(API, "SESSION-LOG.md");
  if (!fs.existsSync(file)) return null;
  const text = fs.readFileSync(file, "utf8").replace(/\r\n/g, "\n");
  const entries = text.split(/^## /m).slice(1);
  if (entries.length === 0) return null;
  const first = entries[0];
  const heading = first.split("\n")[0].trim();
  // What to do next lives under a NEXT heading. Falling back to the whole entry
  // would bury it, so say plainly when there is none.
  const m = /^#{2,3}\s*NEXT\b([\s\S]*?)(?=^#{2,3} |$(?![\s\S]))/im.exec(first);
  const next = m ? m[1].replace(/\n+-{3,}\s*$/, "").trim() : null;
  return { heading, next, count: entries.length };
}

async function up(url) {
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(2500) });
    return res.status < 500;
  } catch {
    return false;
  }
}

async function main() {
  console.log("BRING MY PLANTS - where the work stands");

  rule("Last handoff");
  const entry = latestEntry();
  if (!entry) {
    console.log("  No SESSION-LOG.md entries found.");
  } else {
    console.log(`  ${entry.heading}`);
    console.log(`  (${entry.count} entries in SESSION-LOG.md - read the top one in full)`);
    if (entry.next) {
      console.log("\n  NEXT, as the last session left it:");
      for (const line of entry.next.split("\n")) console.log(`    ${line}`);
    } else {
      console.log("\n  That entry has no NEXT section - read it in full.");
    }
  }

  rule("Working tree");
  let total = 0;
  for (const repo of REPOS) {
    const dirty = git(repo, "status", "--porcelain=v1").split("\n").filter((l) => l.trim()).length;
    total += dirty;
    const branch = git(repo, "rev-parse", "--abbrev-ref", "HEAD");
    const head = git(repo, "log", "--oneline", "-1");
    console.log(`  ${repo.padEnd(14)} ${String(dirty).padStart(3)} uncommitted  [${branch}]  ${head.slice(0, 56)}`);
  }
  console.log(`\n  ${total} uncommitted files in total. Commit only when the owner asks.`);

  rule("Running now");
  const results = await Promise.all(SERVICES.map(async ([name, url]) => [name, await up(url)]));
  for (const [name, ok] of results) console.log(`  ${ok ? "up  " : "DOWN"}  ${name}`);
  if (results.every(([, ok]) => !ok)) {
    console.log("\n  Nothing is running. Start Docker Desktop yourself, then see README.md.");
  }

  rule("Read next");
  console.log("  SESSION-LOG.md (top entry, in full) -> context.md -> Bugs.md");
  console.log("  docs/state-of-the-system.md for everything that is left\n");
}

main();
