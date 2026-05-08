# MeowLab Web

Next.js App Router frontend for MeowLab.

## Routes

- `/` renders the room experience.
- `/auth` renders the login and registration flow.
- `/login` is intentionally not kept as a compatibility route.

## Project Structure

Application code lives under `src`, while Next.js config, package metadata, environment examples, and `public` assets stay in the app root.

```text
src/
  app/
    (auth)/auth/        Auth route and route-private UI
    (room)/             Room route and route-private UI
    globals.css
    layout.tsx
  config/               Runtime configuration helpers
  shared/
    api/                HTTP client, API methods, and wire types
    storage/            Browser storage helpers
    styles/             Shared CSS modules
    utils/              Shared utilities
```

Route-specific components, hooks, and CSS modules are colocated inside their App Router segment using private folders such as `_components` and `_hooks`. Cross-route code should go in `src/shared`, and imports should use the `@/*` alias, which resolves to `src/*`.

## Development

```bash
bun --filter web dev
```

### Local Room Debug

The room route supports a development-only `roomStatus` override for checking UI states without changing backend data.
It is enabled in `next dev` by default. To disable it while still running the dev server, set `NEXT_PUBLIC_MEOWLAB_ROOM_STATUS_DEBUG=false` and restart the web app.

```js
window.meowlabDebug.setRoomStatus("loading");
window.meowlabDebug.clearRoomStatus();
```

You can also use `?roomStatus=loading` or set `localStorage["meowlab:roomStatus"]`. Supported values are `live`, `loading`, `room-loading`, `login`, `empty-room`, `canvas-error`, `socket-error`, `friends-loading`, `joining`, and `leaving`.

## Verification

```bash
bun --filter web lint
bun --filter web build
```
