# Agent notes

Static Telegram-style chat archive, no build step, no dependencies.

## Layout

- `data/conversation.js` — the only file with message text. `window.CONVERSATION = { title, participants, messages }`.
- `app.js` — renders messages, grouping, search, lightbox, themes. Opens scrolled to the first message; hash `#m-<id>` deep-links to a message.
- `import.html` + `import.js` — browser-only converter that turns a Telegram JSON export into `conversation.js`.
- `photos/`, `stickers/` — media referenced by relative paths.

## Deploy

- Repo: `normanrus/tg-romix-tira`. Pages source: `gh-pages` (legacy branch build). Working branch: `main`.
- `.github/workflows/sync-pages.yml` mirrors every push to `main` into `gh-pages`; Pages rebuilds automatically.
- Live: https://normanrus.github.io/tg-romix-tira/
- Do not enable Pages or change its source via the API: the connected GitHub App token gets `403 Resource not accessible by integration` for `POST/PUT /repos/{owner}/{repo}/pages`. Pushing a `gh-pages` branch is what enabled Pages here.

## Preview locally

```bash
python3 -m http.server 8000
```
