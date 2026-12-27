# Shmap

Shmap is a mobile app for planning routes with friends. You find places on a map, add friends, chat in groups, and build a shared route with them by picking points of interest together.

The project is in early development. Accounts, profiles, friends, chats and the map work today. Shared routes are next.

[![Lint & Typecheck](https://github.com/mikita672/shmap/actions/workflows/lint-and-typecheck.yml/badge.svg)](https://github.com/mikita672/shmap/actions/workflows/lint-and-typecheck.yml)
[![Latest release](https://img.shields.io/github/v/release/mikita672/shmap)](https://github.com/mikita672/shmap/releases/latest)

## Contents

- [What works today](#what-works-today)
- [Tech stack](#tech-stack)
- [Repository layout](#repository-layout)
- [Getting started](#getting-started)
- [Profile links](#profile-links)
- [API documentation](#api-documentation)
- [Live updates](#live-updates)
- [Push receipts](#push-receipts)
- [Database migrations](#database-migrations)
- [CI and releases](#ci-and-releases)
- [Tasks: Jira and GitHub](#tasks-jira-and-github)
- [License](#license)

## What works today

- Sign up with email and password or with Google. Sessions use JWT access and refresh tokens.
- Reset a forgotten password with a one-time code sent by email.
- Edit your profile: username, email and avatar. Avatars are uploaded straight to object storage through a presigned URL.
- Share your profile as a `shmap.dev` link or a QR code, and scan a friend's code from Add friends. On Android, profile links open straight in the app. Without the app, the link shows a web page with the person's name and avatar, and messaging apps show a preview.
- Search for other users, send and answer friend requests, mark friends as favorites, and see mutual friends on public profiles. Private accounts can hide their friends list.
- Get "People you may know" suggestions: friends of your friends, ranked by mutual friends. You can dismiss any suggestion.
- See your recent friend activity: who accepted your requests and whose requests you accepted.
- Mute friends and block users. Blocking removes the friendship, its activity and any pending requests, and the two users stop seeing each other in search and on profiles.
- Chat one-on-one or in groups with your friends: browse your 1:1 and group chats with their last message, scroll through history with smooth keyboard handling, and send text messages. Live updates arrive via Server-Sent Events without polling. Unread messages show as count badges on each chat and as a total on the Chats tab. Opening a chat marks it read and starts at an "Unread messages" divider when the first unread message is loaded. After an unfriend or a block, the 1:1 chat stays readable with an Add friend shortcut but takes no new messages. Create group chats with a searchable friend picker, view group info with member lists, add friends, and leave groups. From the friends screens, message a friend straight from the list or their profile, add a friend to one of your groups, or select several friends (tap Select or long-press a row) and start a group with them.
- Browse an OpenStreetMap-based map, search for places, and open details for any point you tap.
- Use the Settings screen to pick a light, dark or system theme, change your password, and log out.

## Tech stack

The backend is a Spring Boot 4 application on Java 25. It uses Spring Security with JWT, Spring Data JPA on PostgreSQL, Redis pub/sub for live updates, and springdoc-openapi for the API docs. Emails go out through [Resend](https://resend.com), and avatars are stored in an S3-compatible bucket (Cloudflare R2 in production). Production runs on Google Cloud Run with a [Neon](https://neon.tech) Postgres database and an [Upstash](https://upstash.com) Redis database.

The mobile app is built with Expo and React Native in TypeScript, with Expo Router for navigation, TanStack Query for server state, NativeWind for styling, and `react-native-keyboard-controller` for smooth keyboard handling. Live updates stream using `eventsource-parser` over `expo/fetch`. The map uses MapLibre with [OpenFreeMap](https://openfreemap.org) tiles, place search uses the [Photon](https://github.com/komoot/photon) geocoder hosted by [ChibiGeo](https://chibigeo.com), and the QR scanner uses `expo-camera`. The app searches through the backend, which also builds route paths with [openrouteservice](https://openrouteservice.org), so neither service's key leaves the server.

The website at [shmap.dev](https://shmap.dev) is a Cloudflare Worker with static assets. Plain HTML and CSS pages are served as files, and a small TypeScript Worker renders profile pages at `/u/<username>`.

## Repository layout

```
.
├── backend/              Spring Boot REST API
│   ├── src/main/java/com/mdzvtt/shmap/
│   │   ├── auth/         registration, login, Google sign-in, password reset
│   │   ├── user/         account and profile endpoints, avatars
│   │   ├── friend/       friends, friend requests, user search, public profiles
│   │   ├── block/        blocking and unblocking users
│   │   ├── chat/         1:1 and group chats, messages
│   │   ├── realtime/     live event stream and Redis pub/sub
│   │   ├── storage/      S3-compatible object storage
│   │   └── configuration/ security, JWT, OpenAPI
│   ├── src/main/resources/db/migration/  Flyway migrations: the database schema
│   ├── docker-compose.yml  local PostgreSQL and Redis
│   └── Dockerfile
├── frontend/             Expo / React Native app
│   ├── app/              screens (file-based routing)
│   ├── components/
│   ├── hooks/
│   └── lib/              API client, validation, helpers
├── website/              shmap.dev on Cloudflare Workers
│   ├── public/           static pages, styles and .well-known/assetlinks.json
│   ├── src/              Worker and the profile page template
│   └── wrangler.jsonc    Worker config: domain, routing, backend URL
└── .github/
    ├── workflows/        CI, release and Jira sync pipelines
    └── scripts/jira-sync/ Jira ↔ GitHub issues sync
```

## Getting started

### Prerequisites

- JDK 25 (the Maven wrapper is included, so you don't need Maven installed)
- Docker with Docker Compose, for the local database
- Node.js 24 and npm
- Android Studio or Xcode to run the app on an emulator or simulator
- A [Resend](https://resend.com) API key, an S3-compatible bucket and a Google OAuth client if you want email, avatars and Google sign-in to work locally

### Backend

```bash
cd backend
cp .env.example .env        # then fill in the values
docker compose up -d        # starts PostgreSQL on localhost:5432 and Redis on localhost:6379
```

Spring Boot doesn't read `.env` on its own, so export the variables before you start the app, and run it with the `dev` profile so it connects to the local database:

```bash
set -a; source .env; set +a
./mvnw spring-boot:run -Dspring-boot.run.profiles=dev
```

The API listens on `http://localhost:8080`. On startup, [Flyway](https://documentation.red-gate.com/flyway) brings the database up to date with the migrations in `src/main/resources/db/migration/`, and Hibernate then checks that the schema matches the entities. On an empty database the first start creates everything, including the `unaccent` extension, so the database user needs the `CREATE` privilege on the database; the Docker Compose user has it. See [Database migrations](#database-migrations) for how to change the schema, and [A local database from before Flyway](#a-local-database-from-before-flyway) if the backend stops with "Found non-empty schema(s)".

The backend reads these environment variables:

| Variable                                                                                                              | Purpose                                                                                                                                                                                                                                                        |
| --------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `POSTGRES_USER`, `POSTGRES_PASSWORD`, `POSTGRES_DB`                                                                   | Local database, used by Docker Compose and the `dev` profile                                                                                                                                                                                                   |
| `DB_URL`, `DB_USER`, `DB_PASSWORD`                                                                                    | Database connection outside the `dev` profile                                                                                                                                                                                                                  |
| `JWT_SECRET`                                                                                                          | Key for signing tokens, at least 256 bits                                                                                                                                                                                                                      |
| `REDIS_URL`                                                                                                           | Redis connection, `redis://localhost:6379` locally                                                                                                                                                                                                             |
| `RESEND_API_KEY`                                                                                                      | Sends password reset emails                                                                                                                                                                                                                                    |
| `GOOGLE_CLIENT_ID`                                                                                                    | Google OAuth client ID that ID tokens are checked against                                                                                                                                                                                                      |
| `STORAGE_ENDPOINT`, `STORAGE_BUCKET`, `STORAGE_ACCESS_KEY_ID`, `STORAGE_SECRET_ACCESS_KEY`, `STORAGE_PUBLIC_BASE_URL` | S3-compatible bucket for avatars                                                                                                                                                                                                                               |
| `STORAGE_REGION`                                                                                                      | Optional, defaults to `auto`                                                                                                                                                                                                                                   |
| `ORS_API_KEY`                                                                                                         | openrouteservice key for route paths. The backend won't start without it. A free key comes from [account.heigit.org](https://account.heigit.org)                                                                                                               |
| `CHIBIGEO_API_KEY`                                                                                                    | Place search and AI route suggestions. The backend won't start without it. A free key comes from [app.chibigeo.com](https://app.chibigeo.com)                                                                                                                  |
| `PHOTON_BASE_URL`                                                                                                     | Optional, defaults to ChibiGeo's Photon API. The backend sends `CHIBIGEO_API_KEY` to this server too, so point it only at one you trust                                                                                                                        |
| `SPRING_FLYWAY_URL`, `SPRING_FLYWAY_USER`, `SPRING_FLYWAY_PASSWORD`                                                   | Optional. A separate database connection for migrations only; production uses Neon's direct (non-pooled) URL here. Without the URL, migrations use `DB_URL`. With it, set the user and password too: Flyway doesn't take them from `DB_USER` and `DB_PASSWORD` |
| `INTERNAL_AUDIENCE`, `INTERNAL_INVOKER`                                                                               | Optional. Who may call `/internal/**`, see [Push receipts](#push-receipts). Without them nobody can                                                                                                                                                            |

Before you push, run the same tests CI runs. They start their own PostgreSQL and Redis containers, so Docker has to be running, but they need no `.env`. Stop a locally running backend first, because `clean` deletes the `target` folder it runs from:

```bash
./mvnw clean verify
```

This runs the unit tests, the Spring Boot integration tests (`*IT`) and the coverage check. `./mvnw test` runs only the unit tests. A single integration test class can't reach the coverage limit, so turn the limit off for it:

```bash
./mvnw verify -Dtest=None -Dsurefire.failIfNoSpecifiedTests=false -Dit.test=RouteIT -Djacoco.haltOnFailure=false
```

When all tests pass, the coverage report is in `target/site/jacoco/index.html`.

### Mobile app

```bash
cd frontend
cp .env.example .env        # then fill in the values
npm install
npm run android             # or: npm run ios
```

The app uses native modules (MapLibre and Google Sign-In), so it won't run in Expo Go. `npm run android` and `npm run ios` build a development build and install it on the emulator or simulator.

Set these in `frontend/.env`:

| Variable                           | Purpose                                                                               |
| ---------------------------------- | ------------------------------------------------------------------------------------- |
| `EXPO_PUBLIC_API_URL`              | Backend base URL. An Android emulator reaches your machine at `http://10.0.2.2:8080`. |
| `EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID` | Google OAuth web client ID                                                            |
| `EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID` | Google OAuth iOS client ID                                                            |
| `EXPO_PUBLIC_IOS_URL_SCHEME`       | Reversed iOS client ID, used as the Google Sign-In URL scheme                         |

Before you push, run the same checks CI runs:

```bash
npm run lint
npm run typecheck
npm run test:coverage
```

### Website

```bash
cd website
npm install
echo "API_BASE_URL=http://localhost:8080" > .dev.vars
npm run dev                 # http://localhost:8787
```

`.dev.vars` points the Worker at your local backend. Without it, the Worker calls production. Open `/u/<username>` to see a profile page. If the backend can't be reached, the page falls back to showing only the username.

`npm run typecheck` generates the Worker types (`wrangler types`) and runs `tsc`. Don't deploy by hand: the release workflow deploys the website.

## Profile links

A profile link looks like `https://shmap.dev/u/<username>`, and the app's own scheme is `shmap://u/<username>`. Both open the route `app/u/[username].tsx`, which sends signed-in users to the profile and keeps the link through login for everyone else.

- **Android App Links.** The intent filter in `frontend/app.json` claims `https://shmap.dev/u/*`, and `website/public/.well-known/assetlinks.json` lists the signing keys allowed to open those links. It has two SHA-256 fingerprints: the debug key used by `npx expo run:android`, and the EAS release key. A build signed with any other key, for example a Google Play build, needs its fingerprint added there.
- **Checking verification.** After installing a build, run `adb shell pm get-app-links com.mdzvtt.shmap`. `shmap.dev` should say `verified`. To check again after a change, run `adb shell pm verify-app-links --re-verify com.mdzvtt.shmap`.
- **Web page.** Without the app, `shmap.dev/u/<username>` shows a card with the name and avatar from `GET /api/v1/public/profiles/{username}`. It also has link preview tags and, on wide screens, a QR code. Profile pages are marked `noindex`, so search engines don't list them.
- **iOS** Universal Links aren't set up yet. They need a paid Apple Developer account.

## API documentation

With the backend running, Swagger UI is at [http://localhost:8080/swagger-ui.html](http://localhost:8080/swagger-ui.html) and the OpenAPI spec is at `/v3/api-docs`. Most endpoints need a bearer token. Get one from `POST /api/v1/auth/authenticate` and paste it into the Authorize dialog.

All endpoints live under `/api/v1`:

| Path                          | What it covers                                                                                                 |
| ----------------------------- | -------------------------------------------------------------------------------------------------------------- |
| `/auth`                       | Register, log in, refresh tokens, Google sign-in, password reset                                               |
| `/users`                      | The current user's profile, email, password, avatar and username checks                                        |
| `/users/search`               | Find users by username                                                                                         |
| `/profiles/{username}`        | Public profiles, their friends and mutual friends                                                              |
| `/public/profiles/{username}` | Name and avatar for the shmap.dev page. No token needed                                                        |
| `/friends`                    | Friends list, removing friends, favorites, muting                                                              |
| `/friend-requests`            | Sending, accepting, declining and cancelling requests                                                          |
| `/friend-suggestions`         | "People you may know" and dismissing suggestions                                                               |
| `/friend-activity`            | Your recent friend activity, newest first                                                                      |
| `/blocks`                     | Blocking and unblocking users, and the list of users you blocked                                               |
| `/chats`                      | 1:1 and group chats, members, text and place messages, unread counts                                           |
| `/chats/{chatId}/routes`      | A chat's shared routes: list and create                                                                        |
| `/routes`                     | Open, rename and delete a route, change its travel mode, add, remove and reorder its stops, and retry its path |
| `/places`                     | Place search by text and the place at a point, through ChibiGeo                                                |
| `/events`                     | The live event stream. See Live updates                                                                        |

Sending a message (`POST /chats/{chatId}/messages`) takes an optional `clientId`, a UUID the app makes for each new message. If the same sender sends the same `clientId` to the same chat again, for example after a lost response, the server returns the message it already saved instead of a new one. Messages carry their `clientId` (or `null`), so the app can match a pending bubble to the saved message.

Shared routes belong to a chat. Any member can create, rename and delete them, and add, remove and reorder their stops, up to 25 per route. A stop holds a copy of a place in the same `place` shape as place messages. In a 1:1 chat that no longer takes messages, routes stay readable but changes get 403 `NOT_FRIENDS`, and routes carry `canEdit` for that. To reorder, send every stop id in the new order to `PUT /routes/{routeId}/stops/order`. If the stops changed in the meantime, the server answers 409 `ROUTE_STOPS_CHANGED`, and the app reloads the route.

Each route has one travel mode for everyone in the chat: `WALKING` (the default) or `DRIVING`. Set it when creating the route, or change it with `PATCH /routes/{routeId}`, which takes `name`, `travelMode` or both. The server builds the path through the stops with [openrouteservice](https://openrouteservice.org) and returns it on the route:

```json
"travelMode": "WALKING",
"path": { "status": "READY", "distanceMeters": 4213, "durationSeconds": 3034, "polyline": "o~uqHc}a{BfAnB..." }
```

| `path.status` | Meaning                                                                                                   |
| ------------- | --------------------------------------------------------------------------------------------------------- |
| `NONE`        | Fewer than two stops                                                                                      |
| `PENDING`     | The stops or the mode just changed, and the path is being built                                           |
| `READY`       | `polyline`, `distanceMeters` and `durationSeconds` are set                                                |
| `NO_ROUTE`    | No path exists, for example a stop is more than 350 m from any road, or the route is over 6,000 km        |
| `UNAVAILABLE` | openrouteservice didn't answer (timeout, outage or daily quota). `PUT /routes/{routeId}/path` tries again |

- The other values are null unless the status is `READY`.
- `polyline` is an [encoded polyline](https://developers.google.com/maps/documentation/utilities/polylinealgorithm) with precision 5, the format openrouteservice returns.
- The path is rebuilt in the same request as each stop or mode change, so the response usually has the new path already. If two members change a route at the same moment, one response can still say `PENDING`, and the path arrives through `route.changed`.
- Any member, also in a read-only 1:1, can call `PUT /routes/{routeId}/path` for a route that is `PENDING` or `UNAVAILABLE`.
- The app calls it from a "Try again" button, and when a route stays `PENDING` for 30 seconds after its `updatedAt`.
- The chat's route list includes `travelMode`, `distanceMeters` and `durationSeconds`.
- Screens that show a path credit "© openrouteservice.org | © OpenStreetMap contributors".

## Live updates

The app keeps one stream open to `GET /api/v1/events` and gets chat and route changes as they happen. Sending a message or changing a route is still a normal REST call, and the stream only delivers. Send the access token as `Authorization: Bearer <token>`. The response is `text/event-stream` and stays open:

```
event:ready
data:{}

event:chat.message
data:{"chatId":12,"message":{"id":345,"sender":{...},"type":"TEXT","text":"Hi","place":null,"createdAt":"2026-10-24T10:00:00Z","clientId":"6f1c2a3e-…"}}

event:chat.changed
data:{"chatId":12}

event:chat.read
data:{"chatId":12,"lastReadMessageId":345,"unreadCount":0,"totalUnreadCount":4}

event:route.changed
data:{"chatId":12,"routeId":41}

event:route.deleted
data:{"chatId":12,"routeId":41}

:
```

| Event           | When                                                                                                                                                                                           | What the app does                                                                              |
| --------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------- |
| `ready`         | The stream is registered                                                                                                                                                                       | Reloads the chats list and the open chat's newest page over REST                               |
| `chat.message`  | Someone sent a message, to every member including the sender                                                                                                                                   | Appends the message, skipping ids it already has, and moves the chat to the top                |
| `chat.changed`  | A group was created, people were added, someone left, the two people in a 1:1 became or stopped being friends, or a route was created or deleted in a 1:1                                      | Reloads the chats list and the open chat, and the open route, whose `canEdit` may have changed |
| `chat.read`     | You marked a chat read and your read position moved, to all of your own devices                                                                                                                | Sets that chat's unread badge and the total badge from the event                               |
| `route.changed` | Someone created, renamed or changed the travel mode of a route, or added, removed or reordered its stops, or the server saved its path. Goes to every member of its chat including that person | Reloads that route and the chat's route list                                                   |
| `route.deleted` | Someone deleted a route, to every member of its chat                                                                                                                                           | Drops the route from the chat's route list and closes it if it's open                          |
| `:` (comment)   | Every 20 seconds                                                                                                                                                                               | Nothing. It keeps quiet connections open and detects dead clients                              |

The stream ends when any of these happens, and the app reconnects with a backoff, refreshes its token on a 401 and reloads after `ready`:

- 55 minutes have passed (Cloud Run cuts requests at 60).
- The access token expires or is revoked: a new login, a token refresh, a password or email change, or a logout.
- The same user opens a sixth stream. The oldest one closes.
- The server restarts, or loses and regains its Redis connection.

Close the stream when the app goes to the background. Cloud Run bills an instance for as long as any stream is open on it.

Instances share events through Redis pub/sub on one channel, so it doesn't matter which instance serves a stream or a send. Production uses an [Upstash](https://upstash.com) free database, and local development uses the `redis` container from Docker Compose. If Redis is down, REST keeps working and live updates pause until it returns. The timeouts and limits are under `app.realtime` in `application.yml`, and the Cloud Run request timeout (60 minutes) and concurrency (250) are set in the release workflow.

## Push receipts

Pushes go out through the [Expo push service](https://docs.expo.dev/push-notifications/sending-notifications/). Expo answers each send with a ticket, which only means it accepted the push. Whether Google or Apple took it is in a separate receipt, which is ready about 15 minutes later and has to be asked for.

1. When Expo accepts a push, the backend saves its ticket ID, the push token and the send time in the Redis sorted set `push:receipts:pending`.
2. Every 15 minutes [Cloud Scheduler](https://cloud.google.com/scheduler/docs) calls `POST /internal/push-receipts/check`. The backend asks Expo for the receipts of all pushes sent at least 15 minutes ago.
3. If a receipt says `DeviceNotRegistered`, the push token is deleted, unless the phone registered again after that push. Other errors are only logged: rejected credentials as `ERROR`, because they need fixing before pushes arrive again, the rest as `WARN`. Nothing is sent again.
4. A push without a receipt is asked about on every run until it's 24 hours old, when Expo deletes receipts.

Each run logs one summary line, such as `Push receipts: 12 delivered, 1 dead token(s) removed, 0 failed, 2 not ready, 0 expired`. The two time limits are under `push.receipts` in `application.yml`.

The check runs inside a request and not in a `@Scheduled` method because Cloud Run gives an instance almost no CPU between requests, so network calls from a timer often time out there.

### Who may call `/internal`

Everything under `/internal/**` accepts only an ID token signed by Google. Its audience has to be `INTERNAL_AUDIENCE` (the backend's URL) and its email `INTERNAL_INVOKER` (the scheduler's service account). The release workflow sets both. If they're empty, as in local development, every call gets a 401.

### Setting up the scheduler

This is done once per Google Cloud project, after a release that contains the endpoint:

```bash
gcloud services enable cloudscheduler.googleapis.com --project shmap-505120

gcloud iam service-accounts create shmap-scheduler \
  --display-name "Cloud Scheduler jobs" --project shmap-505120

gcloud scheduler jobs create http check-push-receipts \
  --project shmap-505120 --location europe-central2 \
  --schedule "*/15 * * * *" --time-zone Etc/UTC \
  --uri "https://shmap-backend-761707913997.europe-central2.run.app/internal/push-receipts/check" \
  --http-method POST --attempt-deadline 60s \
  --oidc-service-account-email shmap-scheduler@shmap-505120.iam.gserviceaccount.com \
  --oidc-token-audience "https://shmap-backend-761707913997.europe-central2.run.app"
```

To run the check right away, or to stop and restart it:

```bash
gcloud scheduler jobs run check-push-receipts --project shmap-505120 --location europe-central2
gcloud scheduler jobs pause check-push-receipts --project shmap-505120 --location europe-central2
gcloud scheduler jobs resume check-push-receipts --project shmap-505120 --location europe-central2
```

If a run fails, its status code tells you why:

- **401**: the token was rejected. Compare the job's service account and audience with `INTERNAL_INVOKER` and `INTERNAL_AUDIENCE`.
- **503**: Redis or Expo didn't answer. The waiting tickets stay in Redis, and the next run tries again.

## Database migrations

The schema lives in `backend/src/main/resources/db/migration/` as [Flyway](https://documentation.red-gate.com/flyway) migrations. On startup Flyway applies the ones the database hasn't seen yet, in version order, and records each in the `flyway_schema_history` table. Hibernate never changes the schema: it runs with `ddl-auto: validate` and stops the startup if a table, column or sequence is missing, or a named index or unique key from an `@Index` / `@UniqueConstraint` isn't there.

To change the schema:

1. Change the entity.
2. Add `V<n>__<what_it_does>.sql` with the next free number, one concern per file. A misnamed file stops the startup instead of being skipped.
3. Run the backend tests (`./mvnw verify`): they start from an empty database, so every migration runs and is checked against the entities.

Rules:

- Never edit a migration that has run anywhere. Flyway checks each file's checksum and refuses to start if one changed. Fix things in a new migration.
- Each migration runs in its own transaction. If it fails, it's rolled back, the backend doesn't start, and the next start tries it again.
- In production the new Cloud Run revision runs the migrations while the old revision still serves traffic, so a migration must work with the old code too. Add first (a nullable column, a new table) and remove or tighten (`NOT NULL`, dropping a column) in a later release, once no running code needs the old shape.
- A data migration that can fail on existing rows checks them first and stops with a clear message, like `V5`.

Production runs migrations through Neon's direct connection (`SPRING_FLYWAY_URL` from the `db-url-direct` secret, with `SPRING_FLYWAY_USER` and `SPRING_FLYWAY_PASSWORD` from `db-user` and `db-password`), because the pooled one (PgBouncer in transaction mode) doesn't support all the session-level features migration tools rely on. `V1__baseline.sql` is the production schema as it was on 2026-12-17, when the project switched from Hibernate's `ddl-auto: update` to Flyway; the production database was marked as already at version 1 with `flyway baseline` instead of running it. To see what has run on a database, use the Flyway CLI from `backend/`:

```bash
docker run --rm -e FLYWAY_URL -e FLYWAY_USER -e FLYWAY_PASSWORD \
  -v "$PWD/src/main/resources/db/migration:/flyway/migrations:ro" \
  flyway/flyway:12.4.0 -locations=filesystem:/flyway/migrations info
```

`FLYWAY_URL` is a JDBC URL such as `jdbc:postgresql://localhost:5432/shmapdb`; add `--network host` for a database on your machine.

### A local database from before Flyway

A database that Hibernate built (any backend older than the Flyway switch) has tables but no `flyway_schema_history`, so the backend stops with "Found non-empty schema(s) … but no schema history table". Don't run `flyway baseline` on it. Hibernate's schema doesn't match `V1` (other constraint names and column order), and it may already have tables from later migrations, such as `route_request_key` from `V2`, so Flyway would either skip changes the database is missing or fail on objects it already has. Rebuild it from the migrations instead. Stop the backend first.

If the data is disposable, delete the Compose volumes in `backend/` and start over:

```bash
docker compose down -v
docker compose up -d
```

To keep the data, dump only the rows, let Flyway build the schema on an empty database, and load the rows back. In `backend/`:

```bash
eval "$(grep -E '^POSTGRES_(USER|PASSWORD|DB)=' .env)"
docker exec -e PGPASSWORD="$POSTGRES_PASSWORD" shmap_postgresql pg_dump -U "$POSTGRES_USER" -d "$POSTGRES_DB" --data-only --disable-triggers --no-owner > ~/shmap-dev-data.sql
docker exec shmap_postgresql psql -U "$POSTGRES_USER" -d postgres -c "drop database $POSTGRES_DB with (force)" -c "create database $POSTGRES_DB"
```

Start the backend once, so Flyway applies every migration, and stop it. Then load the rows:

```bash
docker exec -i shmap_postgresql psql -v ON_ERROR_STOP=1 --single-transaction -U "$POSTGRES_USER" -d "$POSTGRES_DB" < ~/shmap-dev-data.sql
```

The load runs in one transaction, so if a row breaks a newer constraint (an uppercase email, for example), nothing is loaded: fix that row in the dump and run it again. Restart the backend afterwards.

## CI and releases

Feature branches are merged into `develop`. A pull request from `develop` into `release` starts a release.

Every push and pull request runs ESLint and the TypeScript type check on the app, checks that the end-to-end (e2e) flows cover every screen and button, and type-checks the Jira sync script.

The app's Jest suite runs on every pull request into `develop` or `release`: when it's opened, and again on each new push. It also runs after every merge into `develop`. The run fails if a test fails, or if total statement, branch, function or line coverage is below 90%.

The backend tests run at the same times. They cover the unit tests and the Spring Boot integration tests, which use real PostgreSQL and Redis containers. The run fails if a test fails, or if total coverage is below 90% of lines or 80% of branches. After a failed run, you can download the test reports (`backend-test-reports`) from the run's page for 7 days.

The Maestro e2e suite takes about half an hour, so it runs only for releases: on every pull request into `release`, and again after the merge. It never runs for `develop`. To start it by hand, open Actions → E2E Tests → Run workflow. The suite installs a release build of the app on 12 Android emulators and splits the flows between them. A flow that fails gets one more try. If it passes then, the run stays green and shows a warning with the flow's name. When a flow fails or needs the second try, you can download the reports, screenshots and logs (`e2e-report-<part>`) from the run's page for 7 days. See the [e2e README](frontend/.maestro/README.md#on-github) for details.

A pull request can be merged only when the "Spring Boot", "Jest" and "Lint & Typecheck" checks pass. A pull request into `release` also needs "Maestro". The `develop` and `release` rulesets look for these exact names, so if you rename one of the jobs, update the rulesets too. Otherwise every pull request stays blocked.

You don't have to wait for the checks: choose "Enable auto-merge" on the pull request, and GitHub merges it once they all pass.

When a pull request into `release` is merged, the release workflow:

1. runs lint, the type check, the Jest suite, the backend tests and the e2e suite, and stops before building or deploying anything if one of them fails,
2. picks the next `v0.0.x` version,
3. builds an Android APK and an iOS simulator build with EAS, plus an unsigned iOS IPA on a macOS runner,
4. builds the backend image and deploys it to Cloud Run,
5. type-checks the website and deploys it to Cloudflare. This needs the `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID` repository secrets,
6. publishes a GitHub release with the three app builds attached.

Schema changes ship with the backend: the new revision applies its migrations on startup (see [Database migrations](#database-migrations)). If a migration fails, the revision never receives traffic and the previous one keeps serving.

You can download the app from the [releases page](https://github.com/mikita672/shmap/releases). The APK installs directly on Android. The IPA has to be signed with your own certificate before you can install it on an iPhone.

## Tasks: Jira and GitHub

Work is planned in [Jira](https://mdzvtt.atlassian.net/jira/software/projects/SCRUM/boards/1) (project `SCRUM`). Every ticket that isn't done gets a GitHub issue, and the two stay in sync through the [Jira Sync](.github/workflows/jira-sync.yml) workflow:

| What        | Direction                                                                                                                  |
| ----------- | -------------------------------------------------------------------------------------------------------------------------- |
| Title       | both ways                                                                                                                  |
| Labels      | both ways, same names: `feat`, `fix`, `chore`, `refactor`, `mobile`, `backend`, `ops`, `database`                          |
| Status      | both ways: Do zrobienia = open, W toku = open + `in-progress`, W trakcie weryfikacji = open + `in-review`, Gotowe = closed |
| Description | Jira → GitHub only. Edit it in Jira; edits on GitHub get replaced                                                          |

Changes made in Jira reach GitHub within about 5 minutes (a scheduled check; GitHub can delay it at busy times). Changes made on GitHub reach Jira right away. If the same field changes on both sides before a sync, Jira wins. Labels merge, so a label added on one side and another removed on the other both survive. Comments, sprints and assignees aren't synced, and a new GitHub issue doesn't create a ticket. `eas-build`, `in-progress` and `in-review` exist only on GitHub.

Pull requests move tickets too. Opening one (or marking it ready) moves its tickets to W trakcie weryfikacji, a draft moves them to W toku, and merging moves them to Gotowe and closes their GitHub issues. A pull request belongs to the tickets named in its title or branch (`SCRUM-123`), and to the tickets of the issues it closes (`Closes #45`). If only `Closes #45` links it, the workflow adds the key to the title.

To see branches, commits and pull requests on a ticket, put the key in the branch name, for example `feature/SCRUM-123-chat-search`. The ticket's "Create branch" button does this for you. Jira shows them through the free [GitHub for Atlassian](https://marketplace.atlassian.com/apps/1219592/github-for-atlassian) app, and `SCRUM-123` in GitHub text links to the ticket.

How it works: each ticket keeps a hidden property `shmap-github-sync` with its GitHub issue number and the state at the last sync. The script compares both sides with that state to see which side changed. Writes to GitHub use the workflow's `GITHUB_TOKEN`, which never starts another workflow run, so the sync doesn't loop. All runs wait in one queue. A full check of every ticket runs nightly, and you can start one from the Actions tab (Run workflow → "Check every ticket").

Setup: the repository secrets `JIRA_EMAIL` and `JIRA_API_TOKEN` hold an Atlassian API token with the scopes `read:jira-work`, `write:jira-work` and `read:jira-user`. The token expires after at most a year; when the workflow starts failing with 401, create a new one and update the secret. To run the script locally, use Node 24, copy `.github/scripts/jira-sync/.env.example` to `.env` (with a fine-grained GitHub token that can write issues and pull requests), then:

```sh
cd .github/scripts/jira-sync
npm ci
npm run sync -- check
npm run sync -- sync SCRUM-110          # prints what would change
npm run sync -- sync SCRUM-110 --apply  # changes it
```

## License

This project doesn't have a license yet, so all rights are reserved by the author.
