---
name: manual-test
description: Manually test the feature on the current branch end to end (Bruno + psql on the local backend, adb on the emulator) and report verdicts with evidence.
disable-model-invocation: true
argument-hint: [SCRUM-<n> or the area to focus on]
---

# Manual test of the new feature

Focus: $ARGUMENTS (when empty, test the whole feature on the current branch).

The project has no automated tests, so this run is the verification. You test and report; fixes go back to the user as small steps they review. Every verdict carries **evidence**: a request name with its assertions, a psql result, or a screenshot path.

Environment, all local:

- **Backend**: http://localhost:8080, API under `/api/v1`. The user runs it from VS Code; when it needs a restart, ask them.
- **DB**: `docker exec -i shmap_postgresql sh -c 'psql -U "$POSTGRES_USER" -d "$POSTGRES_DB"'`. The credentials stay inside the container, so `.env` stays unread.
- **Bruno**: `bru` and the user's collection `~/Documents/bruno/shmap`. Read [BRUNO.md](BRUNO.md) before the backend pass.
- **Emulator**: `adb`, with Metro on 8081 started by the user. Read [EMULATOR.md](EMULATOR.md) before the app pass.
- **Shell**: zsh doesn't word-split unquoted variables, so run loops and `$CMD`-style helpers under `bash -c`.
- **Test data**: act through **throwaway users** (email `qa<suffix>@qa.test`, username `qa<suffix>`, one suffix per run). Read the emulator user's state with psql: `POST /api/v1/auth/authenticate` revokes all of that user's tokens and signs the app out.

Keep screenshots, scripts and results in `<scratchpad>/manual-test/`, and give their full absolute paths in the report.

## 1. Checklist

Find what is new: the branch name, `git log --oneline origin/develop..HEAD`, `git diff --stat origin/develop...HEAD`, the plan (`grep -l '<branch>' ~/.claude/plans/*.md`: its Decisions and each step's Check), and the Jira ticket.

Write a numbered checklist to the scratchpad: each decision, each step's Check, and each Figma frame or state in light and dark. Add the edge cases the code invites: permissions (non-friend, blocked, muted, private), empty/loading/error, paging limits, a second user seeing the change live (SSE), input bounds.

Done when every decision and every plan step maps to at least one checklist item. Show the checklist in chat, then carry on.

## 2. Preflight

- `curl -sf http://localhost:8080/v3/api-docs` answers and lists the branch's new endpoints and fields. If they're missing, the backend runs old code: ask the user to restart it.
- `adb devices` lists the emulator, and the app runs the branch's code. Metro reloads JS; native changes need a rebuild by the user.
- Note which user the emulator is signed in as.

When something is down, tell the user and test what you can.

## 3. Backend pass

Follow BRUNO.md. Re-run each failing request by hand with curl before you call it a bug; a wrong test is not a backend bug. Done when every backend checklist item has a request with assertions, and the folder runs green or each failure is explained.

## 4. App pass

Follow EMULATOR.md. For each UI checklist item: do it, take a screenshot, compare it with the Figma frame (file key `EHXXPQtb4Yl6Yk4nxi2RGe`, through the Figma MCP connector), and confirm the data behind it with psql. Cover dark mode with `adb shell cmd uimode night yes`. Done when every app item has a screenshot path and a verdict.

## 5. Clean up

Delete the throwaway users and every row they created (`token`, `push_token`, `user_achievement`, friendships, chats and members, routes…). Restore night mode (`adb shell cmd uimode night no`) and the proxy setting, and `kill -CONT` a frozen backend. Done when psql finds no rows with this run's suffix; list anything you left on purpose.

## 6. Report

In chat:

1. A table: checklist item, verdict (pass / fail / not checked and why), evidence.
2. Each bug: steps, expected vs actual, the likely place in the code, and a proposed fix as one small step.

Append a short "Manual test <date>" section with the same verdicts to the plan file. Leave the repo code and Jira as they are: the user picks which fixes to make, and you file tickets only when they ask (type Zadanie, labels `fix` + `backend`/`mobile`).
