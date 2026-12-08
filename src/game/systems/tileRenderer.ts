import {
  ROOM_COLS,
  ROOM_ROWS,
  TILE_SIZE,
  type CanopyTileId,
  type GroundTerrainId,
  type RoomData,
  type WallTileId,
} from '@shared/types/maps';
import {
  ATLAS_ROW_CANOPY,
  ATLAS_ROW_PATH_AUTOTILE,
  ATLAS_ROW_SINGLES,
  ATLAS_ROW_WALL_AUTOTILE,
  ATLAS_ROW_WATER_F0,
  TILESET_TILE_SIZE,
  computeCardinalBitmask,
  type TilesetAssetRecord,
} from '@shared/types/tilesets';

export interface LoadedTilesetTexture {
  record: TilesetAssetRecord;
  image: HTMLImageElement;
}

function hashTile(x: number, y: number): number {
  return ((x * 73856093) ^ (y * 19349663)) >>> 0;
}

function isTilesetReady(tex?: LoadedTilesetTexture | null): tex is LoadedTilesetTexture {
  return Boolean(
    tex &&
      tex.image.complete &&
      tex.image.naturalWidth >= 256 &&
      tex.image.naturalHeight >= 112,
  );
}

function drawAtlasTile(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  col: number,
  row: number,
  dx: number,
  dy: number,
): void {
  ctx.drawImage(
    img,
    col * TILESET_TILE_SIZE,
    row * TILESET_TILE_SIZE,
    TILESET_TILE_SIZE,
    TILESET_TILE_SIZE,
    dx,
    dy,
    TILE_SIZE,
    TILE_SIZE,
  );
}

export function drawGroundLayer(
  ctx: CanvasRenderingContext2D,
  room: RoomData,
  animTick: number,
  tilesetTex?: LoadedTilesetTexture | null,
): void {
  const g = room.ground;
  const useAtlas = isTilesetReady(tilesetTex);
  const waterFrame = Math.floor(animTick / 16) % 3;

  for (let y = 0; y < ROOM_ROWS; y++) {
    for (let x = 0; x < ROOM_COLS; x++) {
      const t: GroundTerrainId = g[y]?.[x] ?? 'grass';
      const px = x * TILE_SIZE;
      const py = y * TILE_SIZE;
      const h = hashTile(x, y);

      if (useAtlas) {
        const img = tilesetTex.image;
        if (t === 'grass') {
          drawAtlasTile(ctx, img, h % 5 === 0 ? 1 : 0, ATLAS_ROW_SINGLES, px, py);
          continue;
        }
        if (t === 'tall_grass') {
          drawAtlasTile(ctx, img, 2, ATLAS_ROW_SINGLES, px, py);
          continue;
        }
        if (t === 'dirt_path') {
          drawAtlasTile(ctx, img, h % 5 === 0 ? 1 : 0, ATLAS_ROW_SINGLES, px, py);
          const mask = computeCardinalBitmask(g, x, y, 'dirt_path');
          drawAtlasTile(ctx, img, mask, ATLAS_ROW_PATH_AUTOTILE, px, py);
          continue;
        }
        if (t === 'water') {
          const mask = computeCardinalBitmask(g, x, y, 'water');
          drawAtlasTile(ctx, img, mask, ATLAS_ROW_WATER_F0 + waterFrame, px, py);
          continue;
        }
        if (t === 'stone_floor') {
          drawAtlasTile(ctx, img, 3, ATLAS_ROW_SINGLES, px, py);
          continue;
        }
        if (t === 'deep_stone') {
          drawAtlasTile(ctx, img, 4, ATLAS_ROW_SINGLES, px, py);
          continue;
        }
        if (t === 'wood_floor') {
          drawAtlasTile(ctx, img, 5, ATLAS_ROW_SINGLES, px, py);
          continue;
        }
        if (t === 'sand') {
          drawAtlasTile(ctx, img, 6, ATLAS_ROW_SINGLES, px, py);
          continue;
        }
      }

      if (t === 'grass') {
        ctx.fillStyle = '#389b4d';
        ctx.fillRect(px, py, TILE_SIZE, TILE_SIZE);
        ctx.fillStyle = '#2d7f3e';
        if (h % 3 === 0) ctx.fillRect(px + 3, py + 4, 2, 2);
        if (h % 5 === 0) ctx.fillRect(px + 10, py + 11, 2, 1);
        ctx.fillStyle = '#53be68';
        if (h % 4 === 0) ctx.fillRect(px + 6, py + 8, 2, 1);
      } else if (t === 'tall_grass') {
        ctx.fillStyle = '#2c843f';
        ctx.fillRect(px, py, TILE_SIZE, TILE_SIZE);
        ctx.fillStyle = '#4ad167';
        for (let i = 0; i < 4; i++) {
          ctx.fillRect(px + 2 + i * 3, py + 3 + (i % 2) * 5, 2, 4);
        }
      } else if (t === 'dirt_path') {
        ctx.fillStyle = '#c5955a';
        ctx.fillRect(px, py, TILE_SIZE, TILE_SIZE);
        ctx.fillStyle = '#b07f45';
        if (h % 2 === 0) ctx.fillRect(px + 3, py + 3, 2, 2);
        if (h % 3 === 0) ctx.fillRect(px + 11, py + 10, 2, 2);
        // 4-bit autotile edge shading against non-dirt grass
        ctx.fillStyle = '#976934';
        if (y > 0 && g[y - 1][x] !== 'dirt_path') ctx.fillRect(px, py, TILE_SIZE, 2);
        if (y < ROOM_ROWS - 1 && g[y + 1][x] !== 'dirt_path') ctx.fillRect(px, py + 14, TILE_SIZE, 2);
        if (x > 0 && g[y][x - 1] !== 'dirt_path') ctx.fillRect(px, py, 2, TILE_SIZE);
        if (x < ROOM_COLS - 1 && g[y][x + 1] !== 'dirt_path') ctx.fillRect(px + 14, py, 2, TILE_SIZE);
      } else if (t === 'water') {
        ctx.fillStyle = '#1d73b8';
        ctx.fillRect(px, py, TILE_SIZE, TILE_SIZE);
        const waveShift = Math.floor(animTick / 18) % 2 === 0 ? 0 : 2;
        ctx.fillStyle = '#48a8eb';
        ctx.fillRect(px + 2 + waveShift, py + 4, 5, 1);
        ctx.fillRect(px + 7 - waveShift, py + 11, 6, 1);
        ctx.fillStyle = '#0f4c81';
        if (y > 0 && g[y - 1][x] !== 'water') ctx.fillRect(px, py, TILE_SIZE, 2);
      } else if (t === 'stone_floor') {
        ctx.fillStyle = '#4c5464';
        ctx.fillRect(px, py, TILE_SIZE, TILE_SIZE);
        ctx.fillStyle = '#5e687a';
        ctx.fillRect(px + 1, py + 1, TILE_SIZE - 2, TILE_SIZE - 2);
        ctx.fillStyle = '#3a414f';
        ctx.fillRect(px, py + 15, TILE_SIZE, 1);
        ctx.fillRect(px + 15, py, 1, TILE_SIZE);
      } else if (t === 'deep_stone') {
        ctx.fillStyle = '#363d4d';
        ctx.fillRect(px, py, TILE_SIZE, TILE_SIZE);
        ctx.fillStyle = '#444d61';
        ctx.fillRect(px + 2, py + 2, 12, 12);
        ctx.fillStyle = '#2b303d';
        ctx.fillRect(px + 5, py + 5, 6, 6);
      } else if (t === 'wood_floor') {
        ctx.fillStyle = '#8b5732';
        ctx.fillRect(px, py, TILE_SIZE, TILE_SIZE);
        ctx.fillStyle = '#6f4222';
        ctx.fillRect(px, py + 7, TILE_SIZE, 1);
        ctx.fillRect(px, py + 15, TILE_SIZE, 1);
        ctx.fillRect(px + (y % 2 === 0 ? 8 : 3), py, 1, TILE_SIZE);
      } else if (t === 'sand') {
        ctx.fillStyle = '#e1c176';
        ctx.fillRect(px, py, TILE_SIZE, TILE_SIZE);
        ctx.fillStyle = '#c8a354';
        if (h % 3 === 0) ctx.fillRect(px + 4, py + 6, 2, 1);
      }
    }
  }
}

export function drawWallLayer(
  ctx: CanvasRenderingContext2D,
  room: RoomData,
  unlockedDoors?: Set<string>,
  shuttersOpen?: boolean,
  tilesetTex?: LoadedTilesetTexture | null,
): void {
  const useAtlas = isTilesetReady(tilesetTex);
  for (let y = 0; y < ROOM_ROWS; y++) {
    for (let x = 0; x < ROOM_COLS; x++) {
      const w: WallTileId = room.walls[y]?.[x] ?? 'none';
      if (w === 'none' || w === 'water_blocker') continue;
      const px = x * TILE_SIZE;
      const py = y * TILE_SIZE;

      if (useAtlas) {
        const img = tilesetTex.image;
        if (w === 'stone_wall') {
          const mask = computeCardinalBitmask(room.walls, x, y, 'stone_wall');
          drawAtlasTile(ctx, img, mask, ATLAS_ROW_WALL_AUTOTILE, px, py);
          continue;
        }
        if (w === 'tree_wall') {
          drawAtlasTile(ctx, img, 7, ATLAS_ROW_SINGLES, px, py);
          continue;
        }
        if (w === 'cliff_wall') {
          drawAtlasTile(ctx, img, 8, ATLAS_ROW_SINGLES, px, py);
          continue;
        }
        if (w === 'pit') {
          drawAtlasTile(ctx, img, 9, ATLAS_ROW_SINGLES, px, py);
          continue;
        }
        if (w === 'ledge_south') {
          drawAtlasTile(ctx, img, 10, ATLAS_ROW_SINGLES, px, py);
          continue;
        }
        if (w === 'ledge_east') {
          drawAtlasTile(ctx, img, 11, ATLAS_ROW_SINGLES, px, py);
          continue;
        }
        if (w === 'ledge_west') {
          drawAtlasTile(ctx, img, 12, ATLAS_ROW_SINGLES, px, py);
          continue;
        }
        if (w.startsWith('door_')) {
          drawAtlasTile(ctx, img, 13, ATLAS_ROW_SINGLES, px, py);
          continue;
        }
      }

      if (w === 'stone_wall') {
        ctx.fillStyle = '#252936';
        ctx.fillRect(px, py, TILE_SIZE, TILE_SIZE);
        ctx.fillStyle = '#647087';
        ctx.fillRect(px + 1, py + 1, TILE_SIZE - 2, TILE_SIZE - 3);
        ctx.fillStyle = '#828fa6';
        ctx.fillRect(px + 2, py + 2, TILE_SIZE - 4, 3);
        ctx.fillStyle = '#3c4354';
        ctx.fillRect(px + 1, py + 11, TILE_SIZE - 2, 4);
      } else if (w === 'tree_wall') {
        ctx.fillStyle = '#1b4728';
        ctx.fillRect(px, py, TILE_SIZE, TILE_SIZE);
        ctx.fillStyle = '#276b3b';
        ctx.fillRect(px + 1, py + 1, 14, 12);
        ctx.fillStyle = '#3fa159';
        ctx.fillRect(px + 3, py + 2, 10, 6);
        ctx.fillStyle = '#5f3c23';
        ctx.fillRect(px + 6, py + 12, 4, 4);
      } else if (w === 'cliff_wall') {
        ctx.fillStyle = '#5e4028';
        ctx.fillRect(px, py, TILE_SIZE, TILE_SIZE);
        ctx.fillStyle = '#8b613c';
        ctx.fillRect(px, py, TILE_SIZE, 5);
        ctx.fillStyle = '#3f2918';
        ctx.fillRect(px, py + 13, TILE_SIZE, 3);
      } else if (w === 'pit') {
        ctx.fillStyle = '#090b10';
        ctx.fillRect(px, py, TILE_SIZE, TILE_SIZE);
        ctx.fillStyle = '#1a202c';
        ctx.fillRect(px, py, TILE_SIZE, 3);
      } else if (w === 'ledge_south') {
        ctx.fillStyle = '#7b5231';
        ctx.fillRect(px, py + 8, TILE_SIZE, 6);
        ctx.fillStyle = '#4f331b';
        ctx.fillRect(px, py + 14, TILE_SIZE, 2);
        ctx.fillStyle = '#d4a66a';
        ctx.fillRect(px + 6, py + 10, 4, 2);
      } else if (w === 'ledge_east') {
        ctx.fillStyle = '#7b5231';
        ctx.fillRect(px + 9, py, 5, TILE_SIZE);
        ctx.fillStyle = '#4f331b';
        ctx.fillRect(px + 14, py, 2, TILE_SIZE);
      } else if (w === 'ledge_west') {
        ctx.fillStyle = '#7b5231';
        ctx.fillRect(px + 2, py, 5, TILE_SIZE);
        ctx.fillStyle = '#4f331b';
        ctx.fillRect(px, py, 2, TILE_SIZE);
      } else if (w.startsWith('door_')) {
        ctx.fillStyle = '#202430';
        ctx.fillRect(px, py, TILE_SIZE, TILE_SIZE);
        ctx.fillStyle = '#3a4154';
        ctx.fillRect(px + 2, py + 2, TILE_SIZE - 4, TILE_SIZE - 4);
      }
    }
  }

  // Render active door locks / iron shutter bars
  for (const ent of room.entities) {
    if (ent.kind !== 'door_lock') continue;
    const isShutter = ent.lockType === 'shutter_enemies' || ent.lockType === 'shutter_switch';
    const isUnlocked =
      (isShutter && shuttersOpen) ||
      Boolean(unlockedDoors && unlockedDoors.has(`${room.id}:${ent.id}`));
    if (isUnlocked) continue;

    const px = ent.tx * TILE_SIZE;
    const py = ent.ty * TILE_SIZE;
    const spanW = ent.direction === 'north' || ent.direction === 'south' ? TILE_SIZE * 2 : TILE_SIZE;
    const spanH = ent.direction === 'east' || ent.direction === 'west' ? TILE_SIZE * 2 : TILE_SIZE;

    if (isShutter) {
      ctx.fillStyle = '#334155';
      ctx.fillRect(px, py, spanW, spanH);
      ctx.fillStyle = '#94a3b8';
      for (let i = 2; i < spanW; i += 5) {
        ctx.fillRect(px + i, py + 1, 2, spanH - 2);
      }
    } else if (ent.lockType === 'big_key') {
      ctx.fillStyle = '#854d0e';
      ctx.fillRect(px, py, spanW, spanH);
      ctx.fillStyle = '#facc15';
      ctx.fillRect(px + spanW / 2 - 4, py + spanH / 2 - 4, 8, 8);
      ctx.fillStyle = '#dc2626';
      ctx.fillRect(px + spanW / 2 - 2, py + spanH / 2 - 2, 4, 4);
    } else {
      ctx.fillStyle = '#78350f';
      ctx.fillRect(px, py, spanW, spanH);
      ctx.fillStyle = '#eab308';
      ctx.fillRect(px + spanW / 2 - 3, py + spanH / 2 - 3, 6, 6);
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(px + spanW / 2 - 1, py + spanH / 2 - 1, 2, 3);
    }
  }
}

export function drawCanopyLayer(
  ctx: CanvasRenderingContext2D,
  room: RoomData,
  heroX?: number,
  heroY?: number,
  tilesetTex?: LoadedTilesetTexture | null,
): void {
  const useAtlas = isTilesetReady(tilesetTex);
  for (let y = 0; y < ROOM_ROWS; y++) {
    for (let x = 0; x < ROOM_COLS; x++) {
      const c: CanopyTileId = room.canopy[y]?.[x] ?? 'none';
      if (c === 'none') continue;
      const px = x * TILE_SIZE;
      const py = y * TILE_SIZE;

      const nearHero =
        heroX !== undefined &&
        heroY !== undefined &&
        Math.abs(heroX - (px + 8)) < 18 &&
        Math.abs(heroY - (py + 8)) < 18;

      ctx.save();
      if (nearHero) ctx.globalAlpha = 0.55;

      if (useAtlas) {
        const img = tilesetTex.image;
        const colMap: Record<CanopyTileId, number> = {
          none: -1,
          treetop: 0,
          archway: 1,
          bridge_overhead: 2,
          roof_overhang: 3,
        };
        const col = colMap[c];
        if (col >= 0) {
          drawAtlasTile(ctx, img, col, ATLAS_ROW_CANOPY, px, py);
          ctx.restore();
          continue;
        }
      }

      if (c === 'treetop') {
        ctx.fillStyle = '#1f5a31';
        ctx.fillRect(px, py, TILE_SIZE, TILE_SIZE);
        ctx.fillStyle = '#328f4d';
        ctx.fillRect(px + 1, py + 1, 14, 13);
        ctx.fillStyle = '#4dc16d';
        ctx.fillRect(px + 3, py + 2, 9, 7);
      } else if (c === 'archway') {
        ctx.fillStyle = '#475569';
        ctx.fillRect(px, py, TILE_SIZE, 6);
        ctx.fillStyle = '#94a3b8';
        ctx.fillRect(px + 1, py + 1, TILE_SIZE - 2, 3);
      } else if (c === 'bridge_overhead') {
        ctx.fillStyle = '#9a6136';
        ctx.fillRect(px, py, TILE_SIZE, 3);
        ctx.fillRect(px, py + 13, TILE_SIZE, 3);
        ctx.fillStyle = '#c0824f';
        ctx.fillRect(px, py + 1, TILE_SIZE, 1);
        ctx.fillRect(px, py + 14, TILE_SIZE, 1);
      } else if (c === 'roof_overhang') {
        ctx.fillStyle = '#991b1b';
        ctx.fillRect(px, py, TILE_SIZE, TILE_SIZE);
        ctx.fillStyle = '#dc2626';
        ctx.fillRect(px + 1, py + 1, TILE_SIZE - 2, TILE_SIZE - 4);
        ctx.fillStyle = '#f87171';
        ctx.fillRect(px + 2, py + 2, TILE_SIZE - 4, 3);
      }
      ctx.restore();
    }
  }
}
