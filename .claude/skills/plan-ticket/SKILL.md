---
name: plan-ticket
description: Plan a Shmap Jira ticket as small reviewable steps (facts → grilling → plan file), then implement one step per "next".
disable-model-invocation: true
argument-hint: <jira-ticket-link-or-key>
---

# Plan a Jira ticket

Ticket: $ARGUMENTS (the key is the `SCRUM-<n>` part of the link).

The user learns by reviewing. After planning, each step goes: you implement it → the user reviews it → the user commits → "next". So every step is a **lesson**: one concept, small enough to review in a few minutes, with its own manual check.

Fixed inputs:

- **Figma**: file key `EHXXPQtb4Yl6Yk4nxi2RGe` (https://www.figma.com/design/EHXXPQtb4Yl6Yk4nxi2RGe/Shmap?node-id=0-1), everything on page `0:1`. Read it through the Figma MCP connector only; if the connector is unauthorized, stop and ask the user to fix it.
- **Backend contract**: http://localhost:8080/v3/api-docs. The dev backend runs from the user's VS Code; if it doesn't answer, ask them to start it.
- **Jira**: project SCRUM through the Atlassian MCP. Read-only while planning.
- **Docs**: Context7 for every library, framework or CLI API a step touches, even well-known ones. Match the versions in `frontend/package.json` and `backend/pom.xml` (the Expo v54 link in `frontend/AGENTS.md` is outdated).

## 1. Facts

Collect everything that is a fact rather than a decision. Done when each item has an answer in your notes, with its source:

- **Ticket**: title, description, comments, labels, status. GitHub mirror issue: `gh issue list --repo mikita672/shmap --state all --search '"SCRUM-<n>" in:body'` (the PR body will start with `Closes #N`).
- **API**: save the api-docs JSON to the scratchpad and find every endpoint, field and error code the feature needs. "The backend is ready" has been half true before (a missing endpoint, a missing field), so each gap becomes a grilling question.
- **Design**: the page metadata is too big to read whole, so save it to a file and grep the top-level `<section>` lines. Screenshot every frame of the feature in light and dark, and list the states drawn (empty, loading, error, popups). Each missing screen or state becomes a grilling question.
- **Code**: the screens, hooks, API clients, components, entities and services the feature touches or can reuse, by path.
- **Libraries**: the Context7 library ID and section for each API you plan to use.

## 2. Grill

Run the `mattpocock-skills:grilling` skill with the Skill tool, on top of these facts. In each recommendation, pick the professional option over the easiest one, and for anything that costs money give the free-tier limits, what happens past them, and a free path.

Branches that come up on this project: scope vs a follow-up ticket, backend gaps (backend steps in the same branch?), missing design (you draw it first as a Figma step?), loading/empty/error states, data freshness (query invalidation, SSE events), the branch name, and Jira edits (you show drafts first).

Done when the grilling frontier is empty and the user confirms you share the same understanding.

## 3. Write the plan

Write `~/.claude/plans/scrum-<n>-<slug>.md`:

```markdown
# SCRUM-<n> — <ticket title>

Branch: `<feat|fix|chore>/<slug>`: `git switch -c <branch> --no-track origin/develop`, first push `git push -u origin HEAD`.
GitHub mirror issue: **#N**, so the PR body starts with `Closes #N`.
Planned <date> (<rounds> grilling rounds; <recommendations the user changed>).
Progress: none yet.

## Workflow

One step per "next": the agent implements it, runs its check, explains it in chat (no comments or TODOs in the code) and gives a commit message. You review and commit. No automated tests.

## Facts

## Decisions

## Steps

### Step <k> — <title>

<what changes, with file paths>

Explain: <concepts to teach in chat, with doc links>
Check: <manual check and the expected result: curl/Swagger + psql, Bruno, or the emulator>
Commit: `<conventional commit message>`
```

Step rules:

- One concept, one commit. Split anything bigger, e.g. API type → query hook → component → screen wiring.
- Each step compiles and runs on its own: backend before app, Figma before the screens that use it.
- Every step has a manual Check. Leave out automated tests and test infrastructure.
- Steps the user does themselves (creating the branch, restarting the backend, Jira) are marked "(you)".
- A Figma step: load `figma:figma-use` first. New sections go below the lowest one, light at x 141 and dark at x 1577. Reuse the look of the nearest existing component, make each frame fit 892 px without scrolling, and close popups with a full-width "Close" button. The user approves the drawing before any screen code.

Then save a project memory `scrum-<n>-<slug>-decisions.md` (the decisions, the plan path, "one step per next") and add its line to `MEMORY.md`.

Show the user the plan path and the step list, then stop. Done when the plan file exists, the memory points at it, and the user has the step list.

## 4. Each "next"

1. Implement exactly the next step and nothing from later steps.
2. Run its Check where you can and report the result:
   - backend: system `java` is 17, so compile with `JAVA_HOME=<a /nix/store/*-openjdk-25* dir that has bin/javac> ./mvnw -q -o compile -DskipTests`. With `-q`, a "release version 25 not supported" error is easy to miss.
   - app: `npm`/`npx` aren't on the PATH, so run `node node_modules/.bin/tsc --noEmit` and `node node_modules/.bin/eslint <files>` in `frontend/`.
3. Explain it in chat: what changed and why, the concepts, and the docs you used. Keep the code free of explanatory comments and TODOs, and mention pending work in chat.
4. Suggest the commit message. The user commits.
5. Update the plan's Progress line, then wait for the next "next".
