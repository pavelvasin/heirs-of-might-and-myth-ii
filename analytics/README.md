# Web game statistics

Only the deployed GitHub Pages game sends metrics. The title screen and Settings have an opt-out that stops collection and clears the random browser ID across tabs. The client also respects Do Not Track and Global Privacy Control. Local builds do not submit events.

## What the report measures

- A visit is one page load. Distinct visitors are browser profiles with a random local ID lasting up to 30 days. Clearing storage or changing browsers can count the same person again.
- A player starts or resumes an adventure or enters battle. Party totals count new and resumed games. The map ranking includes only known scenario IDs.
- Gameplay time excludes menus, hidden or unfocused tabs and inactivity beyond two minutes. The client sends cumulative counts and seconds. It never sends names, saved games, coordinates, keystrokes or arbitrary text.
- Visits are grouped by the time of the first received snapshot in UTC. Returning visitors have an earlier visit on a previous UTC day within the records retained. The recent count covers distinct browsers reporting in the last 30 minutes, even across midnight. It includes recently closed games.
- D1 stores one row per visit, with salted hashes for IDs. A daily job removes visits older than 30 days. IP addresses are used by the Cloudflare rate limiter and are not stored in D1. The public collector accepts only the defined data shape. Browser reports are estimates and may be blocked or spoofed.

## Update frequency

The game batches the first 30 seconds of a visit, then sends cumulative snapshots at 15-minute intervals while active. The first hide can send the initial snapshot early. Hidden tabs stop the timer, and switching tabs does not reset the deadline. On page exit the game uses a keepalive request for remaining changes. If the browser is terminated without a page exit, the last changes can be lost. No queue is persisted on the device.

The dashboard loads on opening and then every 30 minutes while visible. It refreshes on returning only if due. Manual refresh and filter changes request a fresh report. The page does not poll while locked.

## Test locally

From the repository root, use Node 24 or newer. The browser checks also need playwright-core and Chromium. Requests in these checks are intercepted locally.

```sh
node --test tests/analytics/client.test.cjs tests/analytics/service.test.mjs
out=$(mktemp -d)
node analytics/prepare.mjs "$out"
node tests/analytics/dashboard.cjs "$out"
node tests/analytics/game.cjs
LANG_GAME=ru node tests/analytics/game.cjs
```

## Deploy a Worker

Prepare a fresh output directory using the command above. Copy `analytics/wrangler.example.toml` into it as `wrangler.toml`. Create a D1 database, set its ID in that copy and choose a unique rate limiter namespace. Run the following in the output directory using Wrangler with the correct Cloudflare account.

```sh
wrangler d1 execute heirs-ii-stats --remote --file=schema.sql
wrangler deploy --secrets-file /absolute/private/path/to/secrets.json
```

The private JSON file contains two string fields. Set `SALT` to an independent random secret and `VIEW_HASH` to the lowercase hex SHA-256 of the read key. Generate the read key from 32 random bytes encoded as unpadded base64url. Store secrets and the key outside the repository and reuse them on redeploy.

Open the Worker root followed by `/#<read-key>`. Anyone with the full link can read aggregate reports and export CSV. The page removes the fragment and keeps the key in session storage until logout or tab close. Replace the hash to revoke all old links. Keep the actual link private. If deploying at another origin, update the collector URL in `docs/analytics.js` and the allowed game origin and path in both client and service.
