import { useEffect, useRef, useState } from 'react';
import {
  CANVAS_HEIGHT,
  CANVAS_WIDTH,
  ROOM_COLS,
  ROOM_ROWS,
  TILE_SIZE,
  type RoomData,
} from '@shared/types/maps';
import type { SpriteAssetRecord } from '@shared/types/sprites';
import type { TilesetAssetRecord } from '@shared/types/tilesets';
import {
  drawCanopyLayer,
  drawGroundLayer,
  drawWallLayer,
  type LoadedTilesetTexture,
} from '@game/systems/tileRenderer';

export type MapLayerName = 'ground' | 'walls' | 'entities' | 'canopy';
export type PaintTool = 'brush' | 'fill' | 'erase' | 'inspect';

interface Props {
  room: RoomData;
  sprites: SpriteAssetRecord[];
  tilesets: TilesetAssetRecord[];
  activeLayer: MapLayerName;
  tool: PaintTool;
  visibleLayers: Record<MapLayerName, boolean>;
  showOverlays: boolean;
  hoveredTile: { x: number; y: number } | null;
  onHoverTile: (tile: { x: number; y: number } | null) => void;
  onTileAction: (tx: number, ty: number) => void;
  canvasExportRef: React.RefObject<HTMLCanvasElement | null>;
}

const SPRITE_IMAGE_CACHE = new Map<string, HTMLImageElement>();
const TILESET_IMAGE_CACHE = new Map<string, HTMLImageElement>();

export function RoomTileCanvas({
  room,
  sprites,
  tilesets,
  visibleLayers,
  showOverlays,
  hoveredTile,
  onHoverTile,
  onTileAction,
  canvasExportRef,
}: Props) {
  const internalRef = useRef<HTMLCanvasElement | null>(null);
  const [painting, setPainting] = useState(false);
  const [loadedImgs, setLoadedImgs] = useState<Map<string, HTMLImageElement>>(() => {
    const map = new Map<string, HTMLImageElement>();
    for (const s of sprites) {
      const cached = SPRITE_IMAGE_CACHE.get(s.previewPath);
      if (cached) {
        map.set(s.id, cached);
      }
    }
    return map;
  });
  const [loadedTilesets, setLoadedTilesets] = useState<Map<string, LoadedTilesetTexture>>(() => {
    const map = new Map<string, LoadedTilesetTexture>();
    for (const ts of tilesets) {
      const cached = TILESET_IMAGE_CACHE.get(ts.previewPath);
      if (cached) {
        map.set(ts.id, { record: ts, image: cached });
      }
    }
    return map;
  });
  const [animTick, setAnimTick] = useState(0);

  useEffect(() => {
    let active = true;
    const map = new Map<string, HTMLImageElement>();
    for (const s of sprites) {
      const cached = SPRITE_IMAGE_CACHE.get(s.previewPath);
      if (cached && cached.complete && cached.naturalWidth > 0) {
        map.set(s.id, cached);
        continue;
      }
      const img = cached || new Image();
      SPRITE_IMAGE_CACHE.set(s.previewPath, img);
      img.addEventListener(
        'load',
        () => {
          if (active) {
            setLoadedImgs(prev => new Map(prev).set(s.id, img));
          }
        },
        { once: true },
      );
      if (!cached) {
        img.src = s.previewPath;
      }
      map.set(s.id, img);
    }
    setLoadedImgs(map);
    return () => {
      active = false;
    };
  }, [sprites]);

  useEffect(() => {
    let active = true;
    const map = new Map<string, LoadedTilesetTexture>();
    for (const ts of tilesets) {
      const cached = TILESET_IMAGE_CACHE.get(ts.previewPath);
      if (cached && cached.complete && cached.naturalWidth > 0) {
        map.set(ts.id, { record: ts, image: cached });
        continue;
      }
      const img = cached || new Image();
      TILESET_IMAGE_CACHE.set(ts.previewPath, img);
      const tex: LoadedTilesetTexture = { record: ts, image: img };
      img.addEventListener(
        'load',
        () => {
          if (active) {
            setLoadedTilesets(prev => new Map(prev).set(ts.id, tex));
          }
        },
        { once: true },
      );
      if (!cached) {
        img.src = ts.previewPath;
      }
      map.set(ts.id, tex);
    }
    setLoadedTilesets(map);
    return () => {
      active = false;
    };
  }, [tilesets]);

  useEffect(() => {
    if (!room.tilesetId) return;
    const t = setInterval(() => setAnimTick(v => v + 8), 250);
    return () => clearInterval(t);
  }, [room.tilesetId]);

  useEffect(() => {
    const canvas = internalRef.current;
    if (!canvas) return;
    canvasExportRef.current = canvas;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.imageSmoothingEnabled = false;
    ctx.clearRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);
    ctx.fillStyle = '#0e131b';
    ctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);

    const activeTilesetTex =
      room.tilesetId ? loadedTilesets.get(room.tilesetId) || null : null;

    if (visibleLayers.ground) {
      drawGroundLayer(ctx, room, animTick, activeTilesetTex);
    }
    if (visibleLayers.walls) {
      drawWallLayer(ctx, room, undefined, false, activeTilesetTex);
    }

    if (visibleLayers.entities) {
      for (const ent of room.entities) {
        if (ent.kind === 'door_lock') continue;
        const px = ent.tx * TILE_SIZE;
        const py = ent.ty * TILE_SIZE;
        const spr = sprites.find(s => s.id === ent.spriteId);
        const img = loadedImgs.get(ent.spriteId);
        if (spr && img && img.complete && img.naturalWidth > 0) {
          const offsetY = spr.frameHeight > 16 ? -(spr.frameHeight - 16) : 0;
          ctx.drawImage(
            img,
            0,
            0,
            spr.frameWidth,
            spr.frameHeight,
            px,
            py + offsetY,
            spr.frameWidth,
            spr.frameHeight,
          );
        } else {
          ctx.fillStyle = ent.kind === 'enemy' || ent.kind === 'boss' ? '#ef4444' : '#facc15';
          ctx.fillRect(px + 2, py + 2, 12, 12);
        }
      }
    }

    if (visibleLayers.canopy) {
      drawCanopyLayer(ctx, room, undefined, undefined, activeTilesetTex);
    }

    if (showOverlays) {
      // Subtle 16x16 grid
      ctx.strokeStyle = 'rgba(255,255,255,0.1)';
      ctx.lineWidth = 0.5;
      for (let x = 0; x <= ROOM_COLS; x++) {
        ctx.beginPath();
        ctx.moveTo(x * TILE_SIZE, 0);
        ctx.lineTo(x * TILE_SIZE, CANVAS_HEIGHT);
        ctx.stroke();
      }
      for (let y = 0; y <= ROOM_ROWS; y++) {
        ctx.beginPath();
        ctx.moveTo(0, y * TILE_SIZE);
        ctx.lineTo(CANVAS_WIDTH, y * TILE_SIZE);
        ctx.stroke();
      }

      // Portal highlights
      for (const p of room.portals) {
        ctx.strokeStyle = '#38bdf8';
        ctx.lineWidth = 1.5;
        ctx.strokeRect(p.tx * TILE_SIZE + 1, p.ty * TILE_SIZE + 1, TILE_SIZE - 2, TILE_SIZE - 2);
      }
    }

    if (hoveredTile) {
      ctx.strokeStyle = '#facc15';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(
        hoveredTile.x * TILE_SIZE + 0.5,
        hoveredTile.y * TILE_SIZE + 0.5,
        TILE_SIZE - 1,
        TILE_SIZE - 1,
      );
    }
  }, [room, sprites, loadedImgs, loadedTilesets, animTick, visibleLayers, showOverlays, hoveredTile, canvasExportRef]);

  const tileFromPointer = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = internalRef.current;
    if (!canvas) return null;
    const rect = canvas.getBoundingClientRect();
    const tx = Math.max(0, Math.min(ROOM_COLS - 1, Math.floor(((e.clientX - rect.left) / rect.width) * ROOM_COLS)));
    const ty = Math.max(0, Math.min(ROOM_ROWS - 1, Math.floor(((e.clientY - rect.top) / rect.height) * ROOM_ROWS)));
    return { x: tx, y: ty };
  };

  return (
    <canvas
      ref={internalRef}
      id="map-builder-canvas"
      width={CANVAS_WIDTH}
      height={CANVAS_HEIGHT}
      className="game-canvas-scaled"
      style={{ cursor: 'crosshair', maxWidth: 640 }}
      onPointerDown={e => {
        setPainting(true);
        const t = tileFromPointer(e);
        if (t) {
          onHoverTile(t);
          onTileAction(t.x, t.y);
        }
      }}
      onPointerMove={e => {
        const t = tileFromPointer(e);
        if (t) {
          onHoverTile(t);
          if (painting) onTileAction(t.x, t.y);
        }
      }}
      onPointerUp={() => setPainting(false)}
      onPointerLeave={() => {
        setPainting(false);
        onHoverTile(null);
      }}
    />
  );
}
