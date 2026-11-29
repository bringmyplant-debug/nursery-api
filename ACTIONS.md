# Actions

Short commands, so a request does not need explaining from scratch each time.
Write the short form and, if it helps, a target: `/harden auth`, `/verify checkout`,
`/trim catalogue`. With no target I pick one, say what I picked, and say why.
Everything below is a default; an override in the same message wins.

---

## Standing rules

| Rule | Why |
|---|---|
| **Do not commit unless asked.** | The owner decides when. Ask `/commit` for a message |
| **Verify against something running**, and say what was *not* verified. | A green test suite is not a working site |
| **Never print `.env` values or generated secrets.** Names, "set/empty" and match/no-match only. | They reach logs and chat history |
| **The owner starts Docker Desktop.** I never launch it. | It dies when I do |
| **Python is `py`, not `python`.** | `python` is a Store stub on this machine; `py` runs 3.12 |
| **Money is integer paise.** | Float money is a bug class, not a style choice |
| **White-label.** No nursery or partner name on a buyer-facing page. | Product decision |
| **Update the documents in the same change** (context, Bugs, state, SESSION-LOG). | A stale handoff is believed |
| Report failures with the actual output. Report what is done as done. | |

---

## The actions

### `/continue-forward`
Run `node tools/continue-forward.js` in `nursery-api`, read the top
`SESSION-LOG.md` entry in full, then start on NEXT.

### `/harden [area]`
Security pass, ordered by what is reachable: ownership and role checks first,
then input crossing a trust boundary, then secrets and config, then dependencies.
Where a property holds, convert the audit into a test. Say plainly whether a
control is missing or merely unverified.

### `/trim [area]`
Reduce running cost and resource use: API calls, payload size, query count, bundle
size. Measure before and after. Never trade correctness for cost silently.

### `/polish [page]`
UI and copy against `DESIGN.md`. Contrast measured, not eyeballed. States that are
not blank. Verify in the browser pane and look at the result at desktop and 375px.

### `/verify [thing]`
Build it, boot it, drive it, look at it. Report exactly what was exercised and
what was not. Never enter real credentials or take a real payment.

### `/ship`
Launch readiness against `docs/DEPLOYMENT.md`. Separate **blocked on code** from
**blocked on the owner or a third party**: the second list usually holds the date.

### `/audit`
Record what was found or changed in `Bugs.md`, with reasoning and evidence. Not a
changelog: the point is why, and what is still wrong.

### `/commit`
A commit message for the work so far, per repo. Conventional Commits, short body,
no trailers unless the harness requires them.

### `/wtf [thing]`
Explain something in the codebase: how it works, why, and what breaks if it
changes. No edits.

### `/check`
Fast health pass: typecheck, lint and tests in both repos, which services are up,
`npm run verify:*` against a running stack. Report only what is wrong.

### `/updater`
A progress message for the owner's stakeholders, ready to paste. Plain language, no
file names. Four parts: what works now, what changed, what is coming, what we need
from you.

---

Say "add an action for X" and it lands here.
