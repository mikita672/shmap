# Backend pass with Bruno

`~/Documents/bruno/shmap` is the user's own collection and not a git repo, so you only add new files; their files stay as they are.

## Format

OpenCollection YAML: `opencollection.yml` at the root, a `folder.yml` per folder (ordered by `seq`), one `.yml` per request. Copy the shape of an existing test folder (e.g. `chats/manual-test`) before you write new files.

## Test folder

- A new subfolder in the feature's folder: `manual-test/`, or `<topic>-test/` when that name is taken.
- A first `seed` request registers fresh throwaway users with a unique suffix through `bru.sendRequest` in a before-request script and stores their tokens with `bru.setVar` (store arrays as `JSON.stringify`).
- Each request has request-level auth `auth: {type: bearer, token: "{{aliceToken}}"}`, a `runtime.assertions` status check, a `tests` script for the body, and a `docs:` block saying what it checks. The collection-level bearer is a stale literal JWT, so `auth: inherit` fails.
- Hardcode `http://localhost:8080`. The collection has no `environments/` folder, so run without `--env`.
- For many requests, write a bash generator script in the scratchpad that refuses to overwrite an existing folder.

## Run

```bash
cd ~/Documents/bruno/shmap && bru run <folder>/manual-test --reporter-json <scratchpad>/manual-test/bruno.json
```

- `toBrunoAuth failed: Unsupported auth type` on a request without auth is harmless; no header is sent.
- `bru` 1.16 works. With 3.x, `bru.sendRequest` in pre-request scripts got 401s, so check `bru --version` first and fall back to curl if it's 3.x.

## DB checks

Use psql for what the API doesn't show (row counts, timestamps, deleted rows, locks), and for data that has no endpoint. Hibernate ids come from `<table>_seq` sequences; `chat_message.id` is an identity column.
