# Markd

**One canvas. Infinite possibilities.**

Markd is a persistent, infinite collaborative pixel canvas with two shared worlds: Controlled and Anarchy. Both worlds share coordinates and a global pool of Lucky Pixel discoveries.

## Stack
- Next.js App Router + TypeScript
- HTML Canvas renderer
- Supabase for authentication, persistence, realtime and server-side reward validation
- Vercel hosting

## Current milestone
The initial playable interface includes a pan/zoom canvas, pixel placement, erasing, colour palette, world switching and the Anarchy warning. At this stage, drawing is local to the browser and is not yet shared or persisted. The next milestone connects the canvas to Supabase so multiple people can draw together.

## Security principles
- Lucky Pixel coordinates remain server-side secrets.
- Reward claims are validated and committed atomically on the server.
- The browser is never authoritative for reward ownership.
- Both worlds share one global reward inventory.
- Rate limits, bot detection and auditable claim events are required before rewards go live.

## Development
```bash
npm install
npm run dev
``
