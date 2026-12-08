# Quest Forge

16-bit SNES-style action RPG creator studio & static game runtime with Gemini-assisted sprite/autotile generation, dungeon graph validation, story/quest rules, music/SFX synthesis, and one-click web bundle export.

## Studio Modules

- **Map Builder:** 4-layer room editor (`Ground`, `Walls & Ledges`, `Props & Entities`, `Overhead Canopy`) with `Tab` key instant room playtesting.
- **Sprite & 4-Bit Autotile Designer:** AI-generated & quantized 16-bit sprites (`rembg` + `sharp`), in-browser Pixel Touch-Up canvas tools, 1-click companion pose stitching, directional hand anchors, named animation clips, and 4-bit cardinal autotile + animated terrain tilesets.
- **Quest & Dungeon Designer:** Room/door lock-and-key graph with BFS soft-lock validator and `WHEN -> IF -> DO` quest/room trigger cards.
- **Sound & Music Studio:** Gemini music tracks + procedural Web Audio retro SFX synthesizer.
- **World Bible & Gemini Co-Designer:** Shared world lore, palette rules, quest flags, and context-aware build assistant.
- **Publish & Export Web `.zip`:** Exports curated static PNGs, audio, and `manifest.json` into `public/game-data/` for zero-latency offline playback.

## Quickstart with Docker Compose

1. Copy `.env.example` to `.env` and add your Gemini API key (optional — offline/procedural fallbacks work without a key):

   ```bash
   cp .env.example .env
   # Edit .env and set GEMINI_API_KEY=...
   ```

2. Build and start both containers (`rembg` background-removal microservice + `studio` Express/Vite server):

   ```bash
   docker compose up --build
   ```

   *(Use `docker compose up -d --build` to run in the background and `docker compose logs -f` to follow logs.)*

   On the first build, `rembg/Dockerfile` bakes the `u2net` model weights into the image layer and `studio` waits for `rembg` health before starting.

### Ports & Persisted Volumes

- `http://localhost:5173` — Quest Forge Studio UI & Play Game view
- `http://localhost:3001` — Express + SQLite Studio API (`/api/health`)
- `http://localhost:5001` — `rembg` background-removal service (`/health`)
- `./data` → `/app/data` — SQLite project databases, `raw-cache/`, `draft-previews/`, and `draft-audio/`
- `./public/game-data` → `/app/public/game-data` — Published static manifests, sprites, tilesets, maps, and audio

To stop containers while preserving `./data` and `./public/game-data`:

```bash
docker compose down
```

## Local Node.js Development (without Docker)

Requires Node.js 22+:

```bash
npm install
npm run dev          # Starts Express API (:3001) + Vite dev server (:5173)
npm run typecheck    # TypeScript check (tsc --noEmit)
npm run build        # Build full Studio + Game bundle
npm run build:play   # Build standalone playable game bundle
```
