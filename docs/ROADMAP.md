# Quest Forge v1.0 — Full-Version Requirements & Engineering Task Plan

**Scope:** Transition Quest Forge from the playable *Chronicles of Mosslight* prototype into a full-featured, kid-friendly 16-bit *A Link to the Past* (ALTTP) authoring studio and shareable web game engine.

> [!IMPORTANT]
> **v1.0 Scope Boundaries (Explicit Non-Goals):** To keep v1.0 crisp, reliable, and shippable without engine bloat, **Light/Dark dual-world parallel maps**, **3-slot SNES title screen save UI** (replaced in v1.0 by clean `localStorage` auto-save/Continue), and **networked multiplayer** are deferred to v1.5+. All v1.0 milestones preserve the zero-runtime-API static bundle boundary (`public/game-data/` + `VITE_BUILD_MODE=play`).

---

## 1. Prototype Baseline vs. Full v1.0 Gap Matrix

| Module / Area | Prototype Baseline (Today) | Full v1.0 Target |
| :--- | :--- | :--- |
| **Projects & Sharing** | Single SQLite DB (`server/db/connection.ts`) + static folder export (`server/pipeline/exporter.ts`) | Multi-cartridge project switcher, `.questforge.zip` project backups, 1-click self-contained playable web `.zip` export, and player `localStorage` auto-save |
| **Editing Ergonomics** | Direct live state without undo stack | 50-step Undo/Redo (`Ctrl+Z` / `Ctrl+Shift+Z`) + dirty-save indicators across Map, Sprite, and Dungeon editors |
| **Sprites & Tilesets** | AI generation + non-destructive quantizer + hitbox calibration (`PixelHitboxCanvas.tsx`); procedural canvas colors in `tileRenderer.ts` | Built-in 1px pixel touch-up tools, named animation states (`idle`/`walk`/`attack`/`hurt`/`open`), weapon hand anchor, AI 4-bit (16-tile) autotile sheets, and animated water/torch strips |
| **World & Dungeon Authoring** | Fixed `20×15` rooms (`shared/types/maps.ts`); manual portal matching between Map Builder & Dungeon Designer | Variable `1×1` to `2×2` scrolling rooms, SNES room-edge camera pan, in-game & studio minimaps, visual stair/cave portal linker, and two-way Dungeon-to-Map door lock sync |
| **Hero Combat & Items** | Wooden/Tempered sword slash & Gale Boomerang (`combatSystem.ts`) | Chargeable 360° **Spin Attack**, directional **Shield** deflection, **Bow & Arrows**, **Bombs** (+ destructible cracked walls), **Lantern** (+ dark rooms/braziers), **Hookshot** (+ chasm grapple), and SNES **Pause Inventory** |
| **Enemies, Bosses & Story** | 4 hardcoded AI enums (`enemyAiSystem.ts`); linear NPC dialog lines (`NpcDialogModal.tsx`) | Visual **Boss & Enemy Phase Composer** (HP thresholds, weaknesses, projectile fans) + **Branching NPC Dialog & Rupee Shop Trees** |
| **Audio Studio** | Full-file track loop (`musicDirector.ts`); single-voice ZzFX + 1-track 8-step chime (`SfxSynthBench.tsx`) | Waveform loop-point trimmer (`loopStartSec`/`loopEndSec`) with gapless Web Audio looping, 3-lane 16/32-step chiptune piano roll, and Audio Event Matrix |
| **AI Co-Designer** | 4 starter tools (`assistantAi.ts`) | Expanded tools for boss phases, branching dialog, tileset prompts, room visual critique, and comprehensive pre-export playability auditing |

---

## 2. Milestone Dependency Architecture

Every milestone keeps the existing *Chronicles of Mosslight* game playable and backward-compatible while layering new capabilities cleanly onto `shared/`, `server/`, `src/game/`, and `src/studio/`.

```mermaid
flowchart LR
    M1["M1: Multi-Project Workspaces, Undo/Redo & Web Zip Export"] --> M2["M2: Pixel Paint Tools, Anim Clips & AI Autotile Sheets"]
    M1 --> M3["M3: Multi-Screen Scrolling Rooms, Minimap & Two-Way Sync"]
    M2 --> M4["M4: Full ALTTP Item Toolkit & Pause Inventory"]
    M3 --> M4
    M3 --> M5["M5: Visual Boss Composer & Branching NPC/Shop Trees"]
    M4 --> M5
    M5 --> M6["M6: Loop Trimmer, Multi-Track Chiptune Roll & Co-Designer v2"]
```

> [!TIP]
> **Parallelization Opportunity:** After **Milestone 1** establishes per-project storage and undo history, **Milestone 2** (Art & Tilesets) and **Milestone 3** (Scrolling Maps & Two-Way Sync) have no strict code conflict and can be implemented sequentially or in parallel without blocking playability.

---

## 3. Phased Milestones, Requirements & Engineering Tasks

---

### Milestone 1: Multi-Project Cartridge Switcher, Undo/Redo History & 1-Click Shareable Export

**Goal:** Make Quest Forge safe and shareable for multiple kids or game ideas—allowing separate cartridges, painless undo when painting tiles or editing dungeons, automatic player progress saves, and a 1-click downloadable web game `.zip`.

#### Functional Requirements & Acceptance Criteria

- **REQ-M1.1 (Multi-Project Cartridge Isolation):** Users can create a blank cartridge, clone the *Chronicles of Mosslight* starter world, rename/duplicate/switch cartridges, and import/export `.questforge.zip` project backups. Each project stores its own `studio.db`, `raw-cache/`, `draft-previews/`, `draft-audio/`, and `game-data/` without overwriting sibling projects.
  - *Acceptance:* Creating Project B and painting its starting room leaves Project A's rooms, sprites, and World Bible untouched upon switching back.
- **REQ-M1.2 (50-Step Studio Undo/Redo & Unsaved Guard):** Map Builder tile/entity edits, Sprite pixel/hitbox edits, and Dungeon Graph node/edge edits push snapshots onto a 50-step history stack bound to `Ctrl+Z` / `Cmd+Z` and `Ctrl+Shift+Z` / `Ctrl+Y`, plus visible Undo/Redo toolbar buttons and an unsaved-dot indicator.
  - *Acceptance:* Painting a tile, flood-filling water, or deleting a trigger rule can be undone and redone cleanly; switching rooms or closing the browser tab warns if unsaved edits exist.
- **REQ-M1.3 (1-Click Shareable Static Web Build & Player Auto-Save):** Clicking **Download Playable Web `.zip`** runs the pre-export audit, packages the `VITE_BUILD_MODE=play` static bundle alongside the active project's compiled `game-data/`, and streams a downloadable `.zip` runnable on any static host (Itch.io, GitHub Pages, Netlify). In play mode, player inventory, hearts, opened chests, unlocked doors, and quest flags persist per-cartridge in `localStorage` with **Continue** and **New Adventure** actions.
  - *Acceptance:* Unzipping the exported archive and serving it with a plain static HTTP server boots straight into the playable game with all sprites, maps, audio, and `localStorage` progress intact and zero Studio code or API keys present.

#### Engineering Tasks

- [x] **M1-T1 — Project Registry & Isolated SQLite Connections:** Refactor `server/paths.ts`, `server/db/connection.ts`, and `server/db/schema.ts` to support `data/projects.json` + `data/projects/<projectId>/` directories with cached `Database` connection switching.
- [x] **M1-T2 — Projects API & `.questforge.zip` Backup:** Add `server/routes/projects.ts` (`GET /api/projects`, `POST /api/projects`, `POST /api/projects/:id/activate`, `POST /api/projects/:id/duplicate`, `DELETE /api/projects/:id`, `GET /api/projects/:id/backup.zip`, `POST /api/projects/import`) and wire the **Cartridge Switcher Modal** into `src/studio/StudioShell.tsx`.
- [x] **M1-T3 — Generic 50-Step Undo/Redo Hook:** Create `src/studio/hooks/useUndoHistory.ts` (`push`, `undo`, `redo`, `canUndo`, `canRedo`, `isDirty`, `markSaved`) and integrate keyboard shortcuts + header controls into `MapBuilderView.tsx`, `SpriteDesignerView.tsx`, and `DungeonDesignerView.tsx`.
- [x] **M1-T4 — Player `localStorage` Auto-Save Manager:** Add `src/game/quests/saveManager.ts` keyed by `quest_forge_save_<worldTitleSlug>` (storing current `roomId`, `hp`, `maxHp`, `rupees`, `smallKeys`, `bigKeys`, `inventory[]`, `flags`, `openedChests[]`, `unlockedDoors[]`) and wire **Continue / New Run** into `GameInstance.ts` and `StandaloneGameView.tsx`.
- [x] **M1-T5 — Shareable Playable `.zip` Exporter:** Add ZIP stream helper in `server/pipeline/exporter.ts` + `POST /api/export/shareable-zip` bundling the prebuilt `dist-play/` static client + active `public/game-data/` assets, exposed as **Download Playable Web `.zip`** in `StudioShell.tsx`.

---

### Milestone 2: In-Browser Pixel Touch-Up Editor, Named Animation States & AI Autotile Sheets

**Goal:** Eliminate AI pixel-art quirks without leaving the app by letting creators touch up individual pixels, bind real directional walk/attack frames and weapon hand anchors, and paint with real 16-bit PNG autotile sheets instead of procedural flat colors.

#### Functional Requirements & Acceptance Criteria

- **REQ-M2.1 (In-Browser Pixel Touch-Up Tools):** `PixelHitboxCanvas.tsx` adds a **Pixel Paint Mode** alongside **Hitbox Mode**, offering `1px Pencil`, `Eraser`, `Eyedropper`, `Bucket Fill`, `Mirror-X Brush`, `1px Nudge (↑↓←→)`, and a palette tray seeded from the World Bible's 32 colors. Saving writes edited RGBA pixels via `PUT /api/sprites/:id/pixels` without overwriting `data/raw-cache/`.
  - *Acceptance:* Fixing a stray eye pixel on *Fire Octorok* persists across page reloads, appears in live playtest, and can still be reset by re-running **Re-Quantize from Raw Cache**.
- **REQ-M2.2 (Named Animation Clips & Hand Anchors):** Extend `shared/types/sprites.ts` with named animation clips (`idle`, `walk`, `attack`, `hurt`, `open`, `broken`) mapped to frame ranges + FPS and an optional `handAnchor: { x, y }` per direction. Provide a 1-click **"Generate Action / Open Frame"** button in `PromptWorkbench.tsx` that calls Nano Banana 2.1 with the approved base sprite as reference to append the companion pose.
  - *Acceptance:* Chests display their `open` frame after being opened, pots/bushes briefly flash/use `broken`, and Hero/enemies animate smooth 2-frame walk & attack poses in `renderSystem.ts`.
- **REQ-M2.3 (AI Tileset & 4-Bit Autotile Sheets):** Introduce `TilesetAssetRecord` (`shared/types/tilesets.ts`) and `server/pipeline/autotilePacker.ts` capable of generating or importing `16×16` terrain/wall/canopy sheets—including 4-bit cardinal-bitmask (16-tile) auto-connecting paths/water/walls and 3-frame animated tiles (water shimmer, lava bubble, wall torch). `tileRenderer.ts` renders bitmap tiles from exported `public/game-data/tilesets/` PNGs with graceful fallback to existing procedural colors when a custom sheet is unassigned.
  - *Acceptance:* Generating a *"Frost Cavern Ice Tileset"* renders real quantized 16×16 pixel-art stone borders, auto-connecting path corners, and animated water inside both `RoomTileCanvas.tsx` and live gameplay.

#### Engineering Tasks

- [x] **M2-T1 — Extended Sprite Clip & Hand Anchor Schema:** Update `shared/types/sprites.ts` with `AnimationClip` (`name`, `directions`, `frameIndices`, `fps`) and `handAnchors`, preserving backward compatibility for existing 1/2/3-frame starter sprites.
- [x] **M2-T2 — Direct Pixel Touch-Up Endpoint & Canvas Paint Tools:** Add `PUT /api/sprites/:id/pixels` (validating PNG/RGBA dimensions and writing to `data/draft-previews/` cleanly) in `server/routes/sprites.ts`, and build the Pencil/Eraser/Eyedropper/Fill/Mirror/Nudge mode inside `PixelHitboxCanvas.tsx`.
- [x] **M2-T3 — 1-Click Pose Variant Append (`Nano Banana 2.1`):** Add `POST /api/sprites/:id/append-variant` using `gemini-nano-banana-2.1` with the existing frame as reference and `sharp` horizontal strip stitching in `pixelQuantizer.ts` (e.g., *"show this chest open"* or *"add stepping walk leg frame"*).
- [x] **M2-T4 — Tileset Schema, `autotilePacker.ts` & Tileset Tab:** Create `shared/types/tilesets.ts`, `server/pipeline/autotilePacker.ts` (4-bit N/E/S/W bitmask slice packer + 3-frame animated tile strip support), SQLite `tilesets` table + `/api/tilesets` routes, and a Tileset Studio sub-view inside `SpriteDesignerView`.
- [x] **M2-T5 — Bitmap Autotile Rendering Upgrade:** Update `tileRenderer.ts`, `RoomTileCanvas.tsx`, and `exporter.ts` so rooms select a `tilesetId`, export PNG sheets into `public/game-data/tilesets/`, and render 4-bit cardinal-connected edges/corners.

---

### Milestone 3: Multi-Screen Scrolling Rooms, Overworld Minimap & Two-Way Dungeon-to-Map Sync

**Goal:** Scale worlds beyond rigid single-screen `20×15` boxes into sweeping multi-screen overworlds and multi-quadrant dungeon halls while eliminating manual portal/door mismatches between the Map Builder and Dungeon Graph.

#### Functional Requirements & Acceptance Criteria

- **REQ-M3.1 (Multi-Screen Rooms & Smooth Camera):** Rooms support variable screen dimensions (`screensW × screensH`, e.g., `1×1` = `20×15`, `2×1` = `40×15`, `1×2` = `20×30`, `2×2` = `40×30` tiles). Create `src/game/core/camera.ts` for sub-pixel camera tracking clamped to room bounds, plus a 24-frame smooth ALTTP-style screen-scroll pan when transitioning across adjacent room doorways.
  - *Acceptance:* Expanding *Emerald Glade* to `2×1` (`40×15` tiles) keeps existing tiles intact, scrolls smoothly as the hero walks east, and slides cleanly into *Blacksmith's Crossing* at the room boundary.
- **REQ-M3.2 (Studio World Atlas & In-Game Minimap):** Map Builder gains a collapsible **World Atlas Grid** showing connected rooms at their `(gridX, gridY)` coordinates (drag to reposition, click to open, red badge if a door portal points to nothing). In-game, pressing `M` (or opening Pause) displays the **Overworld / Dungeon Minimap** highlighting discovered rooms, the current room dot, and Boss skull / Big Chest markers.
  - *Acceptance:* Walking between rooms reveals them on the in-game minimap and updates the blinking player location indicator in real time.
- **REQ-M3.3 (Visual Cave / Stair / Door Portal Linker):** Selecting any doorway, cave entrance, house door, or stair tile opens a visual **Link Destination Picker** displaying a thumbnail of the target room where the creator clicks the exact landing tile `(targetTx, targetTy)` and optionally auto-creates a two-way return portal.
  - *Acceptance:* Linking a cave entrance in *Emerald Glade* to a cellar room automatically places the return stairs in the cellar without typing raw tile numbers.
- **REQ-M3.4 (Two-Way Dungeon Graph ↔ Map Sync):** Changing a door's lock type (`small_key`, `shutter_enemies`, `shutter_switch`, `big_key`, `item_*`) or adding/removing an edge in `RoomNodeGraph.tsx` automatically creates/updates the corresponding `door_*` wall tiles, `RoomPortal`, and `door_lock` entity in both connected rooms; conversely, deleting or adding a dungeon door in Map Builder updates `DungeonGraph.edges` and reruns `validateDungeonReachability`.
  - *Acceptance:* Changing the west door lock in Dungeon Designer from `small_key` to `item_bombs` immediately updates the rendered door lock inside *Sanctum Foyer* in both Map Builder and Playtest without manual entity edits.

#### Engineering Tasks

- [ ] **M3-T1 — Variable Room Grid Schema & Migration:** Extend `RoomData` in `shared/types/maps.ts` with `screensW: 1 | 2` and `screensH: 1 | 2` (default `1`), add a safe resize helper that preserves existing `ground`/`walls`/`canopy` cells, and allow resizing rooms in `LayerInspector.tsx`.
- [ ] **M3-T2 — Smooth Scrolling Camera & Edge-Pan Transitions:** Create `src/game/core/camera.ts` and integrate camera offset transforms into `renderSystem.ts`, `tileRenderer.ts`, `movementSystem.ts`, and `GameInstance.ts` (including 24-frame screen-edge scroll transitions).
- [ ] **M3-T3 — Studio World Atlas & In-Game Minimap Overlay:** Build `src/studio/map-builder/WorldAtlasModal.tsx` (draggable room overview + broken-link badges) and `src/game/ui/minimapOverlay.ts` tracking `visitedRooms: Set<string>` in `worldState.ts`.
- [ ] **M3-T4 — Visual Portal Destination Picker:** Build `src/studio/map-builder/PortalLinkerModal.tsx` allowing click-to-set `(targetRoomId, targetTx, targetTy)` with a 1-click **"Create Return Portal"** checkbox.
- [ ] **M3-T5 — Isomorphic Two-Way Dungeon-to-Map Sync Engine:** Create `shared/sync/dungeonMapSync.ts` (`syncGraphEdgeToRooms`, `syncRoomDoorLocksToGraph`) and hook it into `server/routes/dungeons.ts`, `DungeonDesignerView.tsx`, and `MapBuilderView.tsx`.

---

### Milestone 4: Full ALTTP Signature Item Toolkit & Pause Inventory Subscreen

**Goal:** Deliver the classic *A Link to the Past* combat feel and dungeon-puzzle mechanics so every lock type in the Dungeon Validator (`Bombs`, `Bow`, `Lantern`, `Hookshot`, plus `Shield` & `Spin Attack`) has rich, responsive gameplay.

#### Functional Requirements & Acceptance Criteria

- **REQ-M4.1 (Chargeable Spin Attack & Directional Shield):** Holding the Sword button (`Space`/`J`) for ≥35 frames charges the blade with a glint sound and releases a 360° **Spin Attack** dealing `2×` damage in a full circle around the hero. While standing still or walking slowly facing incoming projectiles (`rock`, arrows), the Hero's equipped **Shield** deflects standard enemy projectiles with a metallic clink.
  - *Acceptance:* Charging sword for 0.6s and releasing triggers a 360° circular slash hitting enemies behind the hero; facing an Octorok rock blocks it cleanly without losing hearts.
- **REQ-M4.2 (Bombs & Destructible Cracked Walls):** Equipping **Blast Bombs** drops a lit bomb with a blinking fuse, 90-frame countdown, screen-shake blast radius, enemy damage, and destruction of `cracked_wall` / `cracked_floor` tiles—permanently revealing hidden caves/passages (persisted in `WorldState.bombedTiles`).
  - *Acceptance:* Placing a bomb beside a cracked dungeon wall blasts open the doorway to a secret room and stays open across room re-entry.
- **REQ-M4.3 (Bow & Arrows + Eye Switches):** Firing **Ranger Bow** shoots fast arrows across pits/water, hits enemies, and activates `eye_switch` wall/floor entities.
  - *Acceptance:* Shooting an arrow across a pit at an Eye Switch triggers `floor_switch_pressed` / `open_shutters`.
- **REQ-M4.4 (Ember Lantern, Dark Rooms & Wall Braziers):** Rooms support a `darkness: 'lit' | 'dim' | 'pitch_black'` property. Inside `pitch_black` rooms, `renderSystem.ts` draws a darkness mask punctured by the hero's radial **Ember Lantern** aura and lit `brazier` entities; swinging or activating Lantern near unlit braziers ignites them and fires an `all_braziers_lit` trigger.
  - *Acceptance:* Entering a `pitch_black` dungeon chamber without the Lantern shows only a tight hero halo; activating the Lantern or lighting room braziers illuminates the room and opens shutter doors.
- **REQ-M4.5 (Hookshot Chasm Grapple):** Activating **Hookshot** extends an animated segmented chain (`8` tiles max) in the hero's facing direction; it stuns foes, pulls distant pickups (`heart`, `rupee`, `small_key`), and latches onto `hookshot_post`, `chest`, or `pot` entities across `pit` / `water` gaps—pulling the hero cleanly to the landing tile.
  - *Acceptance:* Firing the Hookshot across a 4-tile pit into a wooden post glides the hero across the pit without falling or taking damage.
- **REQ-M4.6 (SNES Pause Inventory Subscreen):** Pressing `I` or `Escape` pauses gameplay and opens a canvas-rendered SNES-style **Inventory & Equipment Subscreen** displaying unlocked sub-items (arrow keys + `Enter` to equip to the `K`/`X` button), passive upgrades (Sword tier, Shield tier), collected Keys/Rupees, Heart Pieces (`0/4`), Quest Flags summary, and **Save & Continue**.
  - *Acceptance:* Obtaining both *Gale Boomerang* and *Blast Bombs*, opening Pause (`I`), and switching equipped sub-item from Boomerang to Bombs updates the HUD slot and fires Bombs on `K`/`X`.

#### Engineering Tasks

- [ ] **M4-T1 — Map & Trigger Extensions for New Mechanics:** Add `cracked_wall` / `brazier` / `hookshot_post` / `eye_switch` types in `shared/types/maps.ts`, `darkness` room flag, and `all_braziers_lit` trigger event in `shared/types/dungeons.ts`, exposing them in `MapBuilderView.tsx`.
- [ ] **M4-T2 — Spin Attack & Shield Deflection:** Update `src/game/core/input.ts` to expose held action durations (`swordHoldFrames`) and implement Spin Attack + Shield deflection checks in `combatSystem.ts` and `renderSystem.ts`.
- [ ] **M4-T3 — Bombs, Bow & Hookshot Projectiles/Grapple:** Implement `bomb`, `arrow`, and `hookshot` entities/states in `ecs.ts`, `combatSystem.ts`, and `movementSystem.ts` (including chasm-crossing pull lock and `WorldState.bombedTiles`).
- [ ] **M4-T4 — Darkness Mask & Brazier Ignition:** Add offscreen canvas radial light-cone compositing in `renderSystem.ts` and brazier ignition in `interactionSystem.ts`.
- [ ] **M4-T5 — Pause Inventory Subscreen (`inventoryOverlay.ts`):** Create `src/game/ui/inventoryOverlay.ts` + `equippedSubItem` in `worldState.ts`, integrating `I`/`Escape` pause handling in `GameInstance.ts`.

---

### Milestone 5: Visual Boss & Enemy Phase Composer + Branching NPC Dialog & Shop Trees

**Goal:** Let families invent custom multi-phase dungeon bosses (with fun item weaknesses!) and interactive village shops or branching NPC stories visually—no code edits required.

#### Functional Requirements & Acceptance Criteria

- **REQ-M5.1 (Visual Enemy & Boss Phase Composer):** Replace fixed `switch (ent.behavior)` logic in `enemyAiSystem.ts` with a data-driven `BehaviorProfile` schema (`shared/types/behaviors.ts`) supporting multiple `BossPhaseCard`s triggered by HP percentage (`100%–51%`, `50%–1%`): movement pattern (`wander`, `chase`, `dash_charge`, `teleport`, `orbit`), attack pattern (`cardinal_shot`, `aimed_shot`, `3_way_spread`, `ring_burst`, `summon_minions`), cadence, speed, and vulnerability rules (`all`, `requires_stun`, `bombs_only`, `arrows_only`).
  - *Acceptance:* Configuring *Moss Golem Titan* Phase 2 (`hp <= 50%`) to speed up, flash, and fire a 5-way ring burst after taking a Boomerang stun executes cleanly inside both the Boss Composer mini-arena and full game.
- **REQ-M5.2 (Branching NPC Dialog & Rupee Shop Trees):** Upgrade NPC/sign scripts from flat `string[]` arrays into a structured `DialogScript` node tree (`shared/types/dialog.ts`) with speaker portrait (`spriteId`), text lines, up to 3 player choice buttons, condition gates (`has_flag`, `has_item`, `min_rupees`), and node effects (`give_item`, `spend_rupees`, `heal_hearts`, `set_flag`, `play_sfx`, `jump_to_node`).
  - *Acceptance:* Talking to *Village Merchant* lets the player choose *"Buy Bomb Bag (20 Gems)"* vs *"No thanks"*; accepting deducts 20 Rupees, grants `bombs`, plays `chest_fanfare`, and shows a thank-you line, or shows *"Not enough Gems!"* if under 20.

#### Engineering Tasks

- [ ] **M5-T1 — Data-Driven Behavior & Phase Schema:** Create `shared/types/behaviors.ts`, add SQLite `behaviors` table + `/api/behaviors` CRUD routes, and seed default profiles matching existing Slime, Octorok, Stalfos, and Moss Golem behaviors.
- [ ] **M5-T2 — Universal Enemy & Boss Phase Runtime:** Refactor `enemyAiSystem.ts` and `combatSystem.ts` to evaluate `BehaviorProfile` phases, vulnerability checks (playing a shield clink when hitting an armored phase without the weakness item), and minion spawning.
- [ ] **M5-T3 — Visual Boss Composer Studio View:** Create `src/studio/quest-dungeon/BossComposerView.tsx` with HP phase cards, movement/attack dropdowns, weakness pills, and an embedded 1-room mini-arena test canvas.
- [ ] **M5-T4 — Branching Dialog & Shop Tree Schema + Runtime:** Create `shared/types/dialog.ts` and upgrade `dialogOverlay.ts` to render speaker portraits, keyboard/gamepad choice cursors (`Up`/`Down` + `E`/`Space`), and shop/flag execution effects.
- [ ] **M5-T5 — Interactive Dialog & Shop Tree Editor:** Upgrade `NpcDialogModal.tsx` into `DialogTreeEditor.tsx` with visual node cards, choice branch wiring, Rupee cost fields, and World Bible flag/item autocomplete.

---

### Milestone 6: Waveform Loop Trimmer, Multi-Track Chiptune Piano Roll & Multimodal Co-Designer

**Goal:** Polish the audio pipeline to true SNES loop fidelity and empower the Gemini Co-Designer to audit, critique, and co-create across all new v1.0 systems.

#### Functional Requirements & Acceptance Criteria

- **REQ-M6.1 (Music Waveform Loop-Point Trimmer & Gapless Web Audio Playback):** Extend `MusicTrackRecord` in `shared/types/audio.ts` with `loopStartSec`, `loopEndSec`, and `crossfadeMs`. Render a decoded audio waveform canvas inside `LyriaComposer.tsx` with draggable loop start/end handles and instant loop-seam audition. Upgrade `musicDirector.ts` from `<audio loop>` to Web Audio `AudioBufferSourceNode` (`loopStart` / `loopEnd`) with smooth `GainNode` room-to-room crossfades.
  - *Acceptance:* Setting `loopStartSec = 2.0` and `loopEndSec = 14.0` on a Lyria track plays the intro once and loops `2.0s → 14.0s` seamlessly with zero click or silence gap in game.
- **REQ-M6.2 (Multi-Track 16/32-Step Chiptune Piano Roll & Audio Event Matrix):** Upgrade `SfxSynthBench.tsx` with a 3-lane (`Pulse Lead`, `Triangle Bass`, `Noise Drums`) × 16/32-step interactive jingle/fanfare grid + Gemini prompt-to-arrangement generation and a **Game Audio Event Matrix** allowing creators to assign custom SFX IDs to game events (`sword_slash`, `spin_attack`, `bomb_fuse`, `bomb_explode`, `hookshot_chain`, `boss_roar`, `secret_chime`, `shop_buy`).
  - *Acceptance:* Composing a 3-track victory fanfare and binding it to `boss_victory` in the Audio Event Matrix plays the custom 3-voice chiptune automatically on defeating the dungeon boss.
- **REQ-M6.3 (Co-Designer v2 & Comprehensive Pre-Export Playability Audit):** Add 4 new typed Co-Designer tool calls in `server/ai/assistantAi.ts`: `design_boss_phases`, `draft_branching_dialog`, `generate_tileset_prompt`, and `critique_room_screenshot` (sending the active Map Builder PNG snapshot to Gemini 4 for layout/pacing feedback). Expand `exporter.ts` pre-export audit to check portal landing coordinates (not landing inside solid walls), unplaced items referenced in shops/NPC dialogs, missing boss behaviors, and all dungeon reachability constraints.
  - *Acceptance:* Asking the Co-Designer *"Critique this room layout and design a 2-phase ice boss"* inspects the attached room PNG, returns actionable layout suggestions, and generates a `ProposalCard` that loads straight into the Boss Composer.

#### Engineering Tasks

- [ ] **M6-T1 — Waveform Trimmer & Seamless Web Audio Music Director:** Add `loopStartSec`, `loopEndSec`, `crossfadeMs` to `shared/types/audio.ts`, build a draggable waveform canvas inside `LyriaComposer.tsx`, and upgrade `musicDirector.ts` to `AudioContext` `AudioBufferSourceNode` with `GainNode` crossfading.
- [ ] **M6-T2 — 3-Lane Chiptune Piano Roll & Polyphonic Sequencer:** Extend `JingleStep` / `SfxPatchRecord` with multi-lane tracks (`lead`, `bass`, `percussion`) and BPM tempo, upgrade `ZzfxPlayer` to schedule polyphonic multi-voice chiptune cues, and build the 16/32-step piano roll UI in `SfxSynthBench.tsx`.
- [ ] **M6-T3 — Audio Event Matrix & World Bible Wiring:** Add `audioBindings: Record<GameAudioEvent, string>` to `shared/types/worldBible.ts` and expose event-to-SFX dropdowns inside `SoundDesignerView.tsx` and `GameInstance.ts`.
- [ ] **M6-T4 — Co-Designer Multimodal Tools & Deep Playability Audit:** Add `design_boss_phases`, `draft_branching_dialog`, `generate_tileset_prompt`, and `critique_room_screenshot` (forwarding room PNG snapshot from `AssistantDrawer.tsx`) into `server/ai/assistantAi.ts`, and add portal-landing, dialog-flag, and item-placement audits to `server/pipeline/exporter.ts`.

---

## 4. Cross-Cutting Quality & Verification Gates (Per Milestone)

Every milestone is considered complete only after passing:
1. **Static Safety:** `npm run typecheck`, `npm run build`, and `npm run build:play` pass with zero errors and `src/game/` maintains zero imports from `src/studio/` or `server/`.
2. **Isomorphic Solver Coverage:** Unit checks on `validateDungeonReachability` and `shared/sync/dungeonMapSync.ts` covering newly introduced lock types (`cracked_wall`, `hookshot`, `lantern`, `bow`) and two-way door sync.
3. **End-to-End Playability:** Playwright smoke suite verifying studio authoring, persistence in SQLite, static export, and live canvas gameplay (including new items/mechanics) with zero console or HTTP errors.
