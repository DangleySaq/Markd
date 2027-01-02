# Markd

**One canvas. Infinite possibilities.**

Markd is one persistent collaborative pixel world, designed to be experienced across web, Android and Roblox. Every client shares the same worlds, coordinates, pixel history and reward system.

## Platforms

- **Web:** full infinite canvas and primary beta experience.
- **Android:** planned native, touch-first client.
- **Roblox:** planned 3D social hub connected to the same shared canvas.
- **Future:** platform-neutral API designed to support additional clients.

## Architecture

- Next.js App Router + TypeScript for the web client.
- HTML Canvas renderer for the web.
- Supabase provides the dedicated persistence and identity foundation; the first authenticated pixel-placement Edge Function is deployed.
- Vercel hosting.
- Shared, versioned world contracts and coordinate utilities in `lib/world`.
- Infinite world divided into 256 x 256 chunks, including negative coordinates.
- Platform clients communicate through a server-authoritative API. Privileged database credentials never belong in client apps.

See [docs/multiplatform-architecture.md](docs/multiplatform-architecture.md) for the cross-platform plan.

## Current milestone

The web beta includes:

- Infinite pan/zoom canvas with aligned pixel coordinates, mouse drawing, touch drawing, one-finger navigation, and two-finger pinch zoom.
- Controlled and Anarchy worlds backed by Supabase chunk loading, realtime inserts, authenticated placement and server-side validation.
- Six private autonomous pixel artists. Each artist has an independent palette, drawing zone and learning memory. Artists evaluate completed studies, adapt which motifs they revisit, compose layered story scenes, add light and texture as their skill rises, and remove duplicate or stray marks through deterministic stroke refinement.
- Artist Studio controls for pause/resume, reset and 1×/2×/4× drawing speed. Artist progress is saved locally and continues when the studio panel is hidden.
- Blueprint Studio with starter heart, smiley and rocket guides. Guides are visual overlays; users place the pixels themselves.
- A local-only Bot Lab for testing canvas rendering without writing simulated pixels to the shared database.

The artist simulation and blueprint guides are local to the browser. They do not write to the shared Supabase world. The artists use adaptive rule-based feedback and deterministic stroke refinement, not a trained neural network. Shared erasing, Lucky Pixel rewards, and cross-device artist persistence are not enabled yet.

Run `npm test` for the world, artist-learning and blueprint checks. Run `npm run build` for the production build.

## Security principles

- Lucky Pixel coordinates remain server-side secrets.
- Reward claims are validated and committed atomically on the server.
- Clients are never authoritative for reward ownership or placement validation.
- Both worlds share one global reward inventory.
- Rate limits, bot detection and auditable claim events are required before rewards go live.
- Platform identity linking must be verified server-side.

## Environment

Copy `.env.example` to `.env.local` and fill in the public URL and publishable key from the dedicated Markd Supabase project. Never place a Supabase secret/service-role key in a `NEXT_PUBLIC_` variable or browser code.

The initial database migrations have been applied to the dedicated Markd project. The `place-pixel` Edge Function requires an authenticated user and uses a server-only RPC for atomic chunk updates. Client apps must never receive a service-role/secret key.

## Development

```bash
npm install
npm run dev
npm test
npm run build
```
