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

MARKD is now an AI-art observation experiment. The web experience opens directly into a private, local simulation featuring four autonomous pixel artists: Mira, Orrin, Tavi and Nox.

- Full-screen observation room with responsive desktop and mobile controls.
- Four distinct artistic identities and palettes, with independent learning memories and evolving studies.
- Artists can independently create, collaborate on another artist's work, or sabotage it. These are emergent rule-based behaviours, not yet trained AI reasoning.
- Individual and global pause, 1×/2×/4× simulation speed, focus mode, hide-interface viewing and PNG export.
- The simulation is local to the browser and does not write to Supabase or the shared canvas. Progress is saved locally on the device.
- The previous public pixel canvas, worlds, accounts, blueprints, rewards and test Bot Lab are no longer part of the user-facing experience.

Run `npm test` for the simulation checks. Run `npm run build` for the production build.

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
