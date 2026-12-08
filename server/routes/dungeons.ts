import { Router } from 'express';
import type { DungeonGraph } from '@shared/types/dungeons';
import { ROOM_COLS, ROOM_ROWS, type CanopyTileId, type GroundTerrainId, type RoomData, type WallTileId } from '@shared/types/maps';
import { validateDungeonReachability } from '@shared/validators/dungeonReachability';
import { studioDb } from '../db/schema';

const router = Router();

function ensureRoomsForDungeon(graph: DungeonGraph): void {
  for (const node of graph.nodes) {
    if (studioDb.getRoom(node.roomId)) continue;

    const ground = Array.from({ length: ROOM_ROWS }, () =>
      Array.from({ length: ROOM_COLS }, () => 'stone_floor' as GroundTerrainId),
    );
    const walls = Array.from({ length: ROOM_ROWS }, (_, y) =>
      Array.from({ length: ROOM_COLS }, (_, x) =>
        y === 0 || y === ROOM_ROWS - 1 || x === 0 || x === ROOM_COLS - 1 ? ('stone_wall' as WallTileId) : ('none' as WallTileId),
      ),
    );
    const canopy = Array.from({ length: ROOM_ROWS }, () =>
      Array.from({ length: ROOM_COLS }, () => 'none' as CanopyTileId),
    );

    const entities: RoomData['entities'] = [];
    if (node.role === 'combat') {
      entities.push({ id: `ent_${node.roomId}_e1`, kind: 'enemy', spriteId: 'enemy_stalfos', tx: 9, ty: 7, dropTable: ['heart'] });
    } else if (node.role === 'puzzle') {
      entities.push(
        { id: `ent_${node.roomId}_blk`, kind: 'push_block', spriteId: 'prop_push_block', tx: 8, ty: 7 },
        { id: `ent_${node.roomId}_sw`, kind: 'floor_switch', spriteId: 'prop_floor_switch', tx: 10, ty: 7 },
      );
    } else if (node.role === 'treasure') {
      entities.push({
        id: `ent_${node.roomId}_chest`,
        kind: 'chest',
        spriteId: 'prop_chest',
        tx: 10,
        ty: 6,
        name: `${node.rewardItemId || graph.signatureItemId} Chest`,
        contentsItemId: node.rewardItemId || graph.signatureItemId,
      });
    } else if (node.role === 'boss') {
      entities.push({ id: `ent_${node.roomId}_boss`, kind: 'boss', spriteId: 'boss_moss_golem', tx: 9, ty: 5 });
    }

    const room: RoomData = {
      id: node.roomId,
      name: node.name,
      biome: 'dungeon',
      gridX: node.gridX,
      gridY: node.gridY,
      dungeonId: graph.id,
      musicTrackId: 'track_dungeon_mosslight',
      ground,
      walls,
      canopy,
      entities,
      portals: [],
      connections: {},
      triggers: [],
      updatedAt: new Date().toISOString(),
    };
    studioDb.saveRoom(room);
  }
}

router.get('/', (_req, res) => {
  const list = studioDb.listDungeons();
  res.json(
    list.map(d => ({
      dungeon: d,
      validation: validateDungeonReachability(d),
    })),
  );
});

router.post('/validate', (req, res) => {
  const graph = req.body as DungeonGraph;
  if (!graph || !Array.isArray(graph.nodes)) {
    return res.status(400).json({ error: 'Valid DungeonGraph payload required' });
  }
  res.json(validateDungeonReachability(graph));
});

router.put('/:id', (req, res) => {
  const incoming = req.body as DungeonGraph;
  const graph: DungeonGraph = {
    ...incoming,
    id: req.params.id,
    updatedAt: new Date().toISOString(),
  };
  ensureRoomsForDungeon(graph);
  const saved = studioDb.saveDungeon(graph);
  res.json({
    dungeon: saved,
    validation: validateDungeonReachability(saved),
  });
});

router.post('/apply-proposal', (req, res) => {
  const incoming = req.body as DungeonGraph;
  if (!incoming || !incoming.id) {
    return res.status(400).json({ error: 'DungeonGraph proposal required' });
  }
  ensureRoomsForDungeon(incoming);
  const saved = studioDb.saveDungeon(incoming);
  res.json({
    dungeon: saved,
    validation: validateDungeonReachability(saved),
  });
});

export default router;
