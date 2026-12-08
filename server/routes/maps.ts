import { Router } from 'express';
import {
  ROOM_COLS,
  ROOM_ROWS,
  type CanopyTileId,
  type GroundTerrainId,
  type RoomData,
  type WallTileId,
} from '@shared/types/maps';
import { studioDb } from '../db/schema';
import { safeSegment } from '../paths';

const router = Router();

function createBlankRoom(params: {
  id: string;
  name: string;
  biome: RoomData['biome'];
  gridX: number;
  gridY: number;
  dungeonId?: string | null;
}): RoomData {
  const defaultGround: GroundTerrainId = params.biome === 'dungeon' ? 'stone_floor' : 'grass';
  const defaultWall: WallTileId = params.biome === 'dungeon' ? 'stone_wall' : 'tree_wall';

  const ground = Array.from({ length: ROOM_ROWS }, () =>
    Array.from({ length: ROOM_COLS }, () => defaultGround),
  );
  const walls = Array.from({ length: ROOM_ROWS }, (_, y) =>
    Array.from({ length: ROOM_COLS }, (_, x) =>
      y === 0 || y === ROOM_ROWS - 1 || x === 0 || x === ROOM_COLS - 1 ? defaultWall : 'none',
    ),
  );
  const canopy = Array.from({ length: ROOM_ROWS }, () =>
    Array.from({ length: ROOM_COLS }, () => 'none' as CanopyTileId),
  );

  return {
    id: params.id,
    name: params.name,
    biome: params.biome,
    gridX: params.gridX,
    gridY: params.gridY,
    dungeonId: params.dungeonId ?? null,
    musicTrackId: params.biome === 'dungeon' ? 'track_dungeon_mosslight' : 'track_overworld_emerald',
    ground,
    walls,
    canopy,
    entities: [],
    portals: [],
    connections: {},
    triggers: [],
    updatedAt: new Date().toISOString(),
  };
}

router.get('/', (_req, res) => {
  res.json(studioDb.listRooms());
});

router.get('/:id', (req, res) => {
  const room = studioDb.getRoom(req.params.id);
  if (!room) return res.status(404).json({ error: 'Room not found' });
  res.json(room);
});

router.post('/', (req, res) => {
  const {
    id,
    name = 'New Room',
    biome = 'overworld',
    gridX = 0,
    gridY = 0,
    connectFromRoomId,
    direction,
  } = req.body as {
    id?: string;
    name?: string;
    biome?: RoomData['biome'];
    gridX?: number;
    gridY?: number;
    connectFromRoomId?: string;
    direction?: 'north' | 'south' | 'east' | 'west';
  };

  const roomId = safeSegment(id || name, `room_${Date.now()}`);
  const room = createBlankRoom({ id: roomId, name, biome, gridX, gridY });

  if (connectFromRoomId && direction) {
    const source = studioDb.getRoom(connectFromRoomId);
    if (source) {
      const opp: Record<'north' | 'south' | 'east' | 'west', 'north' | 'south' | 'east' | 'west'> = {
        north: 'south',
        south: 'north',
        east: 'west',
        west: 'east',
      };

      if (direction === 'north') {
        room.gridX = source.gridX;
        room.gridY = source.gridY - 1;
        source.walls[0][9] = 'door_north';
        source.walls[0][10] = 'door_north';
        room.walls[ROOM_ROWS - 1][9] = 'door_south';
        room.walls[ROOM_ROWS - 1][10] = 'door_south';
        source.portals.push(
          { id: `p_${source.id}_n1`, tx: 9, ty: 0, direction: 'north', targetRoomId: room.id, targetTx: 9, targetTy: 12 },
          { id: `p_${source.id}_n2`, tx: 10, ty: 0, direction: 'north', targetRoomId: room.id, targetTx: 10, targetTy: 12 },
        );
        room.portals.push(
          { id: `p_${room.id}_s1`, tx: 9, ty: ROOM_ROWS - 1, direction: 'south', targetRoomId: source.id, targetTx: 9, targetTy: 2 },
          { id: `p_${room.id}_s2`, tx: 10, ty: ROOM_ROWS - 1, direction: 'south', targetRoomId: source.id, targetTx: 10, targetTy: 2 },
        );
      } else if (direction === 'south') {
        room.gridX = source.gridX;
        room.gridY = source.gridY + 1;
        source.walls[ROOM_ROWS - 1][9] = 'door_south';
        source.walls[ROOM_ROWS - 1][10] = 'door_south';
        room.walls[0][9] = 'door_north';
        room.walls[0][10] = 'door_north';
        source.portals.push(
          { id: `p_${source.id}_s1`, tx: 9, ty: ROOM_ROWS - 1, direction: 'south', targetRoomId: room.id, targetTx: 9, targetTy: 2 },
          { id: `p_${source.id}_s2`, tx: 10, ty: ROOM_ROWS - 1, direction: 'south', targetRoomId: room.id, targetTx: 10, targetTy: 2 },
        );
        room.portals.push(
          { id: `p_${room.id}_n1`, tx: 9, ty: 0, direction: 'north', targetRoomId: source.id, targetTx: 9, targetTy: 12 },
          { id: `p_${room.id}_n2`, tx: 10, ty: 0, direction: 'north', targetRoomId: source.id, targetTx: 10, targetTy: 12 },
        );
      } else if (direction === 'east') {
        room.gridX = source.gridX + 1;
        room.gridY = source.gridY;
        source.walls[7][ROOM_COLS - 1] = 'door_east';
        source.walls[8][ROOM_COLS - 1] = 'door_east';
        room.walls[7][0] = 'door_west';
        room.walls[8][0] = 'door_west';
        source.portals.push(
          { id: `p_${source.id}_e1`, tx: ROOM_COLS - 1, ty: 7, direction: 'east', targetRoomId: room.id, targetTx: 1, targetTy: 7 },
          { id: `p_${source.id}_e2`, tx: ROOM_COLS - 1, ty: 8, direction: 'east', targetRoomId: room.id, targetTx: 1, targetTy: 8 },
        );
        room.portals.push(
          { id: `p_${room.id}_w1`, tx: 0, ty: 7, direction: 'west', targetRoomId: source.id, targetTx: 18, targetTy: 7 },
          { id: `p_${room.id}_w2`, tx: 0, ty: 8, direction: 'west', targetRoomId: source.id, targetTx: 18, targetTy: 8 },
        );
      } else {
        room.gridX = source.gridX - 1;
        room.gridY = source.gridY;
        source.walls[7][0] = 'door_west';
        source.walls[8][0] = 'door_west';
        room.walls[7][ROOM_COLS - 1] = 'door_east';
        room.walls[8][ROOM_COLS - 1] = 'door_east';
        source.portals.push(
          { id: `p_${source.id}_w1`, tx: 0, ty: 7, direction: 'west', targetRoomId: room.id, targetTx: 18, targetTy: 7 },
          { id: `p_${source.id}_w2`, tx: 0, ty: 8, direction: 'west', targetRoomId: room.id, targetTx: 18, targetTy: 8 },
        );
        room.portals.push(
          { id: `p_${room.id}_e1`, tx: ROOM_COLS - 1, ty: 7, direction: 'east', targetRoomId: source.id, targetTx: 1, targetTy: 7 },
          { id: `p_${room.id}_e2`, tx: ROOM_COLS - 1, ty: 8, direction: 'east', targetRoomId: source.id, targetTx: 1, targetTy: 8 },
        );
      }

      source.connections[direction] = room.id;
      room.connections[opp[direction]] = source.id;
      studioDb.saveRoom(source);
    }
  }

  const saved = studioDb.saveRoom(room);
  res.json(saved);
});

router.put('/:id', (req, res) => {
  const existing = studioDb.getRoom(req.params.id);
  const incoming = req.body as RoomData;
  const saved = studioDb.saveRoom({
    ...(existing || incoming),
    ...incoming,
    id: req.params.id,
    updatedAt: new Date().toISOString(),
  });
  res.json(saved);
});

router.delete('/:id', (req, res) => {
  studioDb.deleteRoom(req.params.id);
  res.json({ ok: true });
});

export default router;
