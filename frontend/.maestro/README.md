# Mobile e2e tests (Maestro)

Maestro flows that drive the Android app on an emulator, against a separate e2e stack. Android only, there's no iOS run. You can run them locally, and GitHub runs all of them for every release (see [On GitHub](#on-github)).

Everything up to that section is about running them locally.

## What you need

- An Android emulator running a Google Play image (the push flows need a real Expo push token). The debug build is installed with `npm run android`.
- The emulator has to draw with the computer's graphics card (see [Graphics](#graphics)).
- Docker.
- Maestro 2.12.1 from `shell.nix` (`nix-shell`). Set `MAESTRO_CLI_NO_ANALYTICS=1` to turn off its analytics.

### Graphics

With the emulator's software renderer (SwiftShader), the map shows no pins and no street names. It's a known MapLibre bug on SwiftShader ([issue](https://github.com/maplibre/maplibre-native/issues/3648), [open fix](https://github.com/maplibre/maplibre-native/pull/4625)), not a bug in the app.

To see which renderer is used:

```sh
adb shell dumpsys SurfaceFlinger | grep GLES:
```

If the line says `SwiftShader`, close the emulator, set `hw.gpu.mode=host` in `~/.android/avd/<device>.avd/config.ini` and start it again. The default, `auto`, may pick SwiftShader even when the graphics card works. For a single start, use `emulator -avd <device> -gpu host`.

## Running

| Command                                                   | What it does                                                                                                                                                                               |
| --------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `npm run e2e:start`                                       | Adds the `adb reverse` ports and starts Metro in e2e mode (`EXPO_PUBLIC_API_URL=http://localhost:8091`, `EXPO_PUBLIC_E2E=1`). Keep it running; `npm start` switches back to the dev stack. |
| `npm run e2e`                                             | Full run from an empty database: stack down with volumes, stack up with a fresh backend build, `adb reverse`, every flow, JUnit report in `.maestro/report.xml` (gitignored).              |
| `npm run e2e:stack`                                       | Starts the stack without wiping it, to run single flows.                                                                                                                                   |
| `npm run e2e:flow -- .maestro/flows/chats/chat-send.yaml` | One flow or one folder against the running stack.                                                                                                                                          |
| `npm run e2e:ci -- 3/12`                                  | One of the 12 parts GitHub runs, against the running stack, with a second try for failed flows. Add `--list` to only print the flows of that part.                                         |
| `npm run e2e:coverage`                                    | The coverage check (see below). Exits 1 on any gap.                                                                                                                                        |
| `npm run e2e:reverse`                                     | Adds the port forwards again (8081 Metro, 8091 API, 9010 S3). They're lost when the emulator restarts.                                                                                     |

Every flow starts with `clearState`, so after a run the dev session on the emulator is signed out.

`routes/route-open-in-maps.yaml` saves a real file through Android's save screen, so each run leaves one `shmap_export_*.gpx` in the emulator's Downloads.

A run passed if Maestro exits 0, or for a folder, if its summary shows `N/N Flows Passed`. Screenshots and logs of a failed flow are in `~/.maestro/tests/<date>/`.

## On GitHub

`.github/workflows/e2e-tests.yml` runs the whole suite on every pull request into `release`, after the merge into `release`, and by hand (Actions → E2E Tests → Run workflow). If a flow fails after the merge, nothing is built or deployed. Nothing runs for `develop`.

What differs from a local run:

- The app is a release build with the JavaScript inside, so there's no Metro. It's built once and shared by all jobs.
- 12 jobs run at the same time, each with its own emulator and stack. `scripts/e2e-ci.mjs` deals the flows out, so a new flow is included automatically. To change the number of jobs, edit the `part` list in the workflow.
- The emulator is a Pixel 4 with Android 15 and uses SwiftShader, so the map has no pins and no street names (see [Graphics](#graphics)). Tap the map by point, and don't check for anything drawn on it.
- System animations are off and the timing is different, so a flow that passes locally can still fail there.

A flow that fails runs a second time. If it passes, the job stays green and the run shows a "Flaky flow" warning. Fix a flow that keeps showing up there.

To find out why a run failed:

1. Open the run's page. The summary lists every flow that failed or needed a second try, with the reason.
2. Download `e2e-report-<part>` from the same page (kept for 7 days). It has the results (`report.xml` and `report-retry.xml`), Maestro's screenshots and logs (`maestro/<date>/`) and the logs of the stack (`stack.log`).
3. If the cause was GitHub and not the app, choose "Re-run failed jobs". The app isn't built again.

## The e2e stack

`stack/compose.yaml` runs next to the dev stack and uses other ports:

| Service     | Port                  | Role                                                                                                                          |
| ----------- | --------------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| Postgres 18 | 5433                  | `shmap_e2e` database (user `shmap`)                                                                                           |
| Redis 8     | 6380                  | Rate limits and real-time pub/sub                                                                                             |
| Backend     | 8090                  | Built from `backend/` with the `e2e` profile and dummy secrets                                                                |
| Toxiproxy   | 8091 → 8090, API 8474 | The app's API URL. Flows cut it to simulate an outage                                                                         |
| WireMock    | 8095                  | Openrouteservice (`/ors`), ChibiGeo (`/photon`), the AI provider (`/ai`), Expo push (`/expo`), and `/e2e/pause` (a 1 s delay) |
| S3Mock      | 9010                  | Avatars                                                                                                                       |

The `e2e` profile adds test hooks under `/api/e2e` that are never active in production: reading and expiring password reset codes, and marking a user verified. It also raises the AI and reset limits.

## Layout

- `config.yaml`: runs `flows/**`, skips the `known-bug` tag, turns off animations.
- `flows/<area>/*.yaml`: one journey per flow. The folder name is also the flow's tag (`auth`, `chats`, `friends`, `links`, `map`, `outage`, `places`, `profile`, `push`, `routes`, `settings`, `smoke`).
- `subflows/`: shared steps (see below).
- `scripts/api.js`: `output.api` helpers for seeding data and switching faults.
- `fixtures/`: files the flows upload (`avatar.png`).
- `coverage.json`: input for the coverage check.

## Writing a flow

- `name` says what the user can do, as a sentence. `tags` holds the area.
- `onFlowStart: - runFlow: ../../subflows/setup.yaml` loads `api.js` and resets faults. A flow that switches faults also resets them in `onFlowComplete`.
- Each flow registers its own users with `output.api.register("prefix")`, so flows don't share data and can run in any order.
- Seed the signed-in user's data with their `register` token before the UI login: the login revokes that token. After the login, seed only as the other users, with their own tokens.
- Tap by `id`, and assert what the user sees by text. Text and ids are matched as full regular expressions, so escape `?`, `(`, `.` and other special characters.
- Wait with `extendedWaitUntil` and an explicit timeout. Don't count on the second try on GitHub.
- Right after a screen or panel appears, a tap or swipe can get lost. If that happens, put it in `retry` together with a check of the result, like `tap-map-place` does.
- `hideKeyboard` presses Back. If the keyboard is already gone, the app goes back a screen, so on screens with a Back action tap a neutral spot instead.
- To check what was copied, paste it with `paste-into`. The "copied" message can disappear before Maestro sees it.
- Quote any `evalScript` line that contains `: `, or YAML can't parse it.
- `openLink: shmap://…` jumps straight to a screen, the same way a notification or a shared link does.

### testIDs

- Use kebab-case `<screen>-<element>`, for example `route-menu-rename`.
- Put `screen-<name>` on the root view of every route file. Shared screens re-exported under two routes use `screen-<name>-${scope}`.
- A reusable component takes a `testID` prop and builds its inner ids from it (`${testID}-more`, `${testID}-retry`), so the screen that uses it chooses the id.

## Helpers (`scripts/api.js`)

| Group   | Helpers                                                                                                                                               |
| ------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- |
| Users   | `register`, `verify`, `otp`, `expireOtp`, `rename`, `updateMe`                                                                                        |
| Friends | `befriend`, `request`, `favorite`, `unfriend`, `block`                                                                                                |
| Chats   | `direct`, `group`, `message`, `placeMessage`, `routeMessage`                                                                                          |
| Routes  | `route`, `stop`, `finish`, `finishedRoute`, `interests`, `suggest`                                                                                    |
| Faults  | `offline()` cuts the API proxy; `slow(ms)` adds latency to it; `fail(urlPath, status)` makes a WireMock stub fail; `resetFaults()` undoes all of them |
| Push    | `pushes(text)` returns the Expo push messages with that body from WireMock's journal; `pause()` waits 1 s, for polling loops                          |
| Raw     | `call` (throws on non-2xx), `status`, `BACKEND`, `uid`                                                                                                |

## Subflows

- `login`, `launch-signed-out`, `fill-register`: sign in, start signed out, or fill in the sign-up form.
- `open-*`: get to a screen by tapping through the app, for example `open-chat-row` (env `CHAT_ID`), `open-route` and `open-route-card` (env `CHAT_ID`, `MESSAGE_ID`).
- `retry-while-down` (env `ID`): taps a Retry button while the API is still down, then brings it back. When the API comes back, the live-events stream reconnects and reloads chats and routes by itself. A Retry tap made after that point can land on whatever replaced the button.
- `pull-to-refresh` (env `ID`): pulls a list down from its refresh control's id. The swipe takes 1.5 s, because Maestro's default 400 ms swipe sometimes ends before Android's refresh threshold and nothing refreshes.
- `back-from-google` (env `SCREEN`): leaves Google's sign-in page and waits for the given screen.
- `back-from-map-app`: waits until a map app or Android's "Open with" list covers the route, then goes back to the route.
- `tap-map-place`: taps the map until a place panel opens.
- `expand-place-sheet`: swipes the open place panel up until its buttons are visible.
- `paste-into` (env `FIELD`, `TEXT`): pastes the clipboard into a text field and checks the text.
- `relaunch-offline`: restarts the app with the API down, to reach the errors shown on a cold start.
- `upload-avatar`, `clear-field`, `deny-camera-dialog`, `enter-reset-code`, `request-reset-code`, `fill-change-password`: shared steps for single screens.

## Coverage

`scripts/e2e-coverage.mjs` reads the app source and the flows and fails when:

- a route file has no `screen-*` id, or no flow opens it;
- an element with `onPress`, `onLongPress`, `onChangeText`, `onValueChange` or `onRefresh` has no `testID` (or `{...props}` spread) at its call site;
- a `testID` (or a template prefix such as `friend-row-`) appears in no flow that runs;
- an entry in `coverage.json` points at a flow that doesn't exist or matches nothing.

`coverage.json` holds the exceptions, each with a reason and the flow that covers it:

- `redirects`: routes that only redirect.
- `noId`: elements that can't take a `testID`, such as MapLibre sources and annotations, or the iOS-only date picker. The flow taps them by their point on the map or uses the Android equivalent.
- `knownBugIds`: ids that only a `known-bug` flow can reach until the bug is fixed. An entry stops counting once a regular flow uses the id, so delete it then.
- `exclusions`: the only three journeys left out: Google sign-in success, decoding a QR code with the camera, and tapping a delivered push.

## Known bugs

A flow that fails because of an app bug gets a Jira bug (type "Błąd w programie", labels `fix` and `mobile`), the `known-bug` tag, and the key in its name, for example `[BUG SCRUM-<n>] …`. `config.yaml` skips these flows, so the suite stays green. When the bug is fixed, remove the tag and run the flow.

There are no known bugs right now.
