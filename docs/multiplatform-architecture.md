# Markd multi-platform architecture

## Product direction

Markd is one persistent collaborative pixel world, available through multiple clients. The web, Android and Roblox experiences must not become separate canvases or separate reward economies.

### Clients
- **Web:** the primary full-featured canvas and the first shared-world beta.
- **Android:** a native, touch-first game/app with pinch zoom, pan, pixel placement, palette, account sync and notifications.
- **Roblox:** a 3D social hub built around a giant shared canvas. Players can explore together and place pixels onto the same Markd world through a controlled server integration.
- **Future clients:** keep the API platform-neutral so iOS, desktop and other clients can be added without changing world rules.

## Shared-world invariants

Every client uses the same account identity, world and mode identifiers, global integer pixel coordinates (including negative coordinates), chunk format and colour representation, pixel placement rules, cooldowns, moderation rules, Lucky Pixel inventory, claim history and rewards.

A pixel placed from Android or Roblox must appear on web and every other connected client. There are no platform-specific copies of the world.

## World storage and transport

- Model the canvas as an unbounded integer coordinate plane.
- Divide it into 256 x 256 pixel chunks.
- Address a pixel by world, x and y; derive chunk coordinates and local coordinates deterministically, including for negative values.
- Fetch only visible chunks plus a small prefetch margin.
- Persist only changed data; do not create one unbounded image or load the entire world into a client.
- Use a compact, versioned chunk representation so web, Android and Roblox can decode the same data.
- Keep the rendering engine platform-specific. Keep coordinate math, colour rules and API semantics platform-neutral.

## Backend boundary

Clients call a versioned Markd API. The API is the authority for reading chunk snapshots and updates, validating and recording pixel placements, enforcing mode rules/cooldowns/rate limits/moderation, returning canonical placement results, account linking, platform identity mapping and Lucky Pixel discovery/atomic claims.

Never give clients privileged database credentials. Never trust a client to decide a reward winner, bypass cooldowns, or authoritatively report its own placement result. Roblox requests must be authenticated and rate-limited by the server; do not expose a privileged Supabase key in a Roblox experience.

## Initial API shape (provisional)

All endpoints are versioned under /v1.

- GET /worlds - list available worlds and modes.
- GET /worlds/{worldId}/chunks?x={chunkX}&y={chunkY} - fetch chunk data.
- GET /worlds/{worldId}/changes - obtain updates after a cursor, with a transport-specific realtime channel layered on top where supported.
- POST /worlds/{worldId}/pixels - request a pixel placement; server validates identity, coordinates, colour, cooldown and mode.
- GET /me - retrieve the authenticated Markd profile and linked platform identities.
- POST /platform-links - begin a secure account-link flow for an external platform.
- Lucky Pixel claim routes remain private/server-controlled and are not exposed as coordinate-discovery endpoints.

The exact request/response schemas, auth mechanism and realtime transport must be finalized before multiple clients are implemented. Every write should carry an idempotency key to make retries safe.

## Client-specific product experience

### Web
- Full infinite canvas, desktop and mobile responsive controls.
- Primary creator tools, account experience, world discovery and moderation/reporting UI.

### Android
- Native Android UI and touch-first canvas interaction, not merely a WebView wrapper.
- Pinch-to-zoom, one-finger/mode-aware pan and placement, accessible palette, haptics where useful, low-bandwidth chunk caching and account sync.
- Use the same API and world data as web.

### Roblox
- Recommended direction: a 3D social hub with a large shared canvas surface.
- The Roblox client is a social/immersive way to participate, not a separate game economy.
- Bridge Roblox player identity to a Markd account through a one-time secure linking flow.
- Server-side Roblox scripts mediate requests; clients never hold backend secrets.
- Validate current Roblox HTTP, platform-policy and rate-limit constraints before selecting the final integration design.

## Simultaneous launch strategy

Aim for a coordinated public launch, but do not let three client builds delay the first playable shared-world beta.

1. Stabilise the world model and API contract.
2. Ship a web beta with two or more users placing pixels into the same persisted world.
3. Build Android and Roblox clients against the same contract while the web beta is tested.
4. Run closed cross-platform tests: web ↔ Android, web ↔ Roblox, Android ↔ Roblox.
5. Launch all public clients together once each passes its own quality and security gates.

A coordinated launch means shared identity, same worlds, consistent pixel behaviour and a single reward system. It does not require every advanced feature to ship on every platform on day one.

## Release gates

- Shared pixel placement is persisted and visible across clients.
- Negative coordinates and chunk boundaries work consistently.
- Concurrent writes resolve deterministically.
- Authentication, account linking, rate limits and moderation are enforced server-side.
- Lucky Pixel coordinates remain secret and claims are atomic.
- Mobile performance, Roblox server validation and reconnect/retry behaviour are tested.
- Privacy policy, community rules, reporting and platform-specific compliance are ready.

## Immediate build order

1. Restore a reliable web build and keep the canvas playable.
2. Define and test shared coordinate/chunk utilities.
3. Provision a dedicated Markd backend and implement secure chunk read/write endpoints.
4. Connect web canvas to persisted shared data and realtime updates.
5. Freeze the v1 API contract; then build Android and Roblox clients against it.