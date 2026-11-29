# Handover — Bring My Plants

For a fresh session. Read **`SESSION-LOG.md`** first (where the last session
stopped), then **`context.md`** (product, architecture, invariants), then
**`Bugs.md`**. This file covers what those do not: how the owner wants you to
work, and the traps in this machine's environment. Each rule was earned by
something going wrong.

---

## 1. How the owner wants you to work

**Commit only when asked.** The owner has said "commit in both repos — just this
time", which means the default is *do not commit*. Leave finished work in the
tree, say what changed and where, and stop. When asked: Conventional Commits
(`feat:`, `fix:`, `docs:` ...), a short body, one commit per repo, never push.

**Verify against a running system.** Build it, boot it, open it, click it. A green
typecheck proves nothing ran. The auth work was verified by driving the real
sign-in in the browser pane, and every real bug in it was found that way, not by
reading.

**Say plainly what you did not verify.** "The SQL has never run" is useful;
finding out later is not. Report failures with the actual output.

**White-label is a hard product rule.** Buyers never see a nursery, partner or
vendor name anywhere on the storefront. New copy says "we" and "from stock near
you". `/nurseries/*` is admin-only. If a request would reintroduce a nursery
mention on a buyer page, flag it.

**Money is integer paise.** No floats, ever, for prices, balances or tax.

**Design bans** are in `~/.claude/rules/design-taste.md` and `nursery-web/DESIGN.md`:
no purple gradients, no lonely cards, no low-contrast grey text, every
interactive element has hover, active and focus-visible states, skeletons not
spinners.

**Comments explain why, never what.** Never write a comment asserting behaviour
you have not checked.

**Update the documents in the same change.** `context.md`, `Bugs.md`,
`docs/state-of-the-system.md` and `SESSION-LOG.md` are not afterthoughts; see §3.

## 2. Environment traps (Windows)

| Trap | What to do |
|---|---|
| **Python is installed but only as `py`** (`python` is a Microsoft Store stub). | Run `py script.py`, never `python`. Repo tooling is Node by choice (`tools/continue-forward.js`); either is fine for new scripts. |
| **PowerShell `curl` is `Invoke-WebRequest`**; `-H` fails with a Headers binding error. | Use `npm run otp -- <phone>` (in `nursery-api`) for dev sign-in codes, or `curl.exe`, or `Invoke-RestMethod`. |
| **Git Bash with apostrophes or `$` in a heredoc** can break parsing. | Write the file with the Write tool, then run it. |
| **Git Bash rewrites a leading `//` and `/path` arguments.** | Quote carefully; prefer Node scripts for anything path-heavy. |
| **Docker Desktop stale `dockerInference` socket** crashes the engine. | The user starts Docker Desktop. If it will not start, rename `Docker\run` and relaunch. Never launch it for them. |
| **Stale processes on dev ports** (3000, 4000, 4101-4104, 5434, 4222). | Find the PID from `netstat -ano`, then `taskkill //PID <pid> //F`. |
| **Auto-mode refuses unpinned `npx --yes pkg@latest`.** | Pin the version and install it locally. |

## 3. How this documentation works

Same system as the MioRyde project, adapted. The goal: a new session, or a second
account, picks up exactly where the last one stopped without being told.

| Document | Lives in | What goes in it | When to update |
|---|---|---|---|
| `SESSION-LOG.md` | `nursery-api/` | One entry per session that stops with work in flight: what was being done, where it stopped, what is uncommitted, what is blocked on the owner, and a **NEXT** section | When a phase completes and before stopping. Newest first |
| `context.md` | `nursery-api/` | Product, architecture, invariants, status. Describes both repos | Same change as any architecture, invariant, status or blocker change |
| `Bugs.md` | `nursery-api/` | Every defect: symptom, cause, fix, how found, how verified, files, class, status | The moment a defect is found or fixed. Recount with the commands in its comment |
| `docs/state-of-the-system.md` | `nursery-api/` | What is left, by category, with how much was verified | After any phase that adds or finishes work |
| `ACTIONS.md` | `nursery-api/` | Short commands and the standing rules | When a workflow repeats |
| `docs/DEPLOYMENT.md` | `nursery-api/` | Hosting, accounts, launch checklist | When infrastructure choices change |
| `docs/ARCHITECTURE.md`, `AUTH.md`, `events.md`, `adr/` | `nursery-api/` | Backend design and why | When the design changes; new decisions get an ADR |
| `DESIGN.md` | `nursery-web/` | The visual system | When tokens or rules change |

`nursery-api` is the hub because every other piece talks to it and it is the repo
the shared documents already lived beside. `nursery-web` holds a short stub for
each moved file so nobody reads a stale copy.

**"continue forward".** When the owner says that, or anything meaning *pick up
where we left off*, run `node tools/continue-forward.js` in `nursery-api`. It
prints the last handoff, the NEXT item, uncommitted files in both repos, and
which services are up. Then read the top `SESSION-LOG.md` entry in full and start
on NEXT without asking which item. Ask only if genuinely blocked, and say which
decision you are waiting on.

**Before you stop** (limit hit, or work parked) append a `SESSION-LOG.md` entry.
Limits give no warning, so write it when a phase completes.

## 4. Where the owner's decisions stand

| Decision | Status |
|---|---|
| Buyers never see nursery names | Decided. White-label everywhere |
| Test sign-in numbers | Seeded: `9000000001` admin, `9000000002` buyer, `9000000003` nursery owner. `npm run otp -- <phone>` prints the code |
| Six hero plants (Monstera, ZZ, Banjo Fig, Agave, Echeveria, Orchid) | Decided; more models will be added later (`apps/web/public/models/README.md`) |
| Nav label "Customer Category", Collections removed from the nav | Decided |
| Payment provider and cash on delivery | **Open**, see `docs/state-of-the-system.md` |
| Seller-disclosure on GST invoices | **Open**, needs an accountant or lawyer |
| Where to host | Recommended in `docs/DEPLOYMENT.md`, not chosen |
