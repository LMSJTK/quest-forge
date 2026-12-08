import type {
  DoorLockType,
  DungeonDoorEdge,
  DungeonGraph,
  DungeonRoomNode,
  DungeonValidationResult,
  ReachabilityIssue,
} from '../types/dungeons';

const ITEM_GATE_MAP: Partial<Record<DoorLockType, string>> = {
  item_boomerang: 'boomerang',
  item_bombs: 'bombs',
  item_bow: 'bow',
  item_lantern: 'lantern',
  item_hookshot: 'hookshot',
};

interface TraversalEdge {
  edge: DungeonDoorEdge;
  from: string;
  to: string;
}

function buildTraversalEdges(edges: DungeonDoorEdge[]): TraversalEdge[] {
  const list: TraversalEdge[] = [];
  for (const edge of edges) {
    list.push({ edge, from: edge.fromRoomId, to: edge.toRoomId });
    if (edge.bidirectional !== false) {
      list.push({ edge, from: edge.toRoomId, to: edge.fromRoomId });
    }
  }
  return list;
}

export function validateDungeonReachability(graph: DungeonGraph): DungeonValidationResult {
  const nodeByRoom = new Map<string, DungeonRoomNode>();
  for (const node of graph.nodes) {
    nodeByRoom.set(node.roomId, node);
  }

  const issues: ReachabilityIssue[] = [];
  const offendingEdgeIds = new Set<string>();

  if (!nodeByRoom.has(graph.entranceRoomId)) {
    return {
      valid: false,
      reachableRoomIds: [],
      unreachableRoomIds: graph.nodes.map(n => n.roomId),
      offendingEdgeIds: [],
      smallKeysAvailable: 0,
      smallKeyDoorsCount: 0,
      hasBigKeyBeforeBoss: false,
      issues: [
        {
          severity: 'error',
          roomId: graph.entranceRoomId,
          message: `Entrance room "${graph.entranceRoomId}" is missing from the dungeon graph.`,
          fixTip: 'Set an existing room node as the dungeon entrance.',
        },
      ],
    };
  }

  const traversalEdges = buildTraversalEdges(graph.edges);
  const smallKeyEdges = graph.edges.filter(e => e.lockType === 'small_key');

  // Step 1: Optimistic fixed-point reachability (assuming keys are spent wisely)
  const reachable = new Set<string>([graph.entranceRoomId]);
  const acquiredItems = new Set<string>();
  const smallKeyRooms = new Set<string>();
  let hasBigKey = false;

  const collectRoomRewards = (roomId: string) => {
    const node = nodeByRoom.get(roomId);
    if (!node) return;
    if (node.rewardType === 'small_key') {
      smallKeyRooms.add(roomId);
    } else if (node.rewardType === 'big_key') {
      hasBigKey = true;
    } else if (node.rewardType === 'signature_item') {
      acquiredItems.add(node.rewardItemId || graph.signatureItemId);
    }
    if (node.rewardItemId && node.rewardType !== 'small_key' && node.rewardType !== 'big_key') {
      acquiredItems.add(node.rewardItemId);
    }
  };

  collectRoomRewards(graph.entranceRoomId);

  const openedSmallKeyDoors = new Set<string>();
  let changed = true;
  while (changed) {
    changed = false;
    for (const te of traversalEdges) {
      if (!reachable.has(te.from) || reachable.has(te.to)) continue;
      const lock = te.edge.lockType;

      if (lock === 'open' || lock === 'shutter_enemies' || lock === 'shutter_switch') {
        reachable.add(te.to);
        collectRoomRewards(te.to);
        changed = true;
      } else if (lock === 'big_key') {
        if (hasBigKey) {
          reachable.add(te.to);
          collectRoomRewards(te.to);
          changed = true;
        }
      } else if (lock === 'small_key') {
        if (openedSmallKeyDoors.has(te.edge.id) || smallKeyRooms.size > openedSmallKeyDoors.size) {
          openedSmallKeyDoors.add(te.edge.id);
          reachable.add(te.to);
          collectRoomRewards(te.to);
          changed = true;
        }
      } else {
        const neededItem = ITEM_GATE_MAP[lock];
        if (neededItem && acquiredItems.has(neededItem)) {
          reachable.add(te.to);
          collectRoomRewards(te.to);
          changed = true;
        }
      }
    }
  }

  const unreachableRoomIds = graph.nodes
    .map(n => n.roomId)
    .filter(roomId => !reachable.has(roomId));

  // Count all small keys placed in the whole dungeon
  const totalSmallKeysPlaced = graph.nodes.filter(n => n.rewardType === 'small_key').length;

  // Step 2: Diagnose blocked boundary edges
  for (const te of traversalEdges) {
    if (reachable.has(te.from) && !reachable.has(te.to)) {
      const lock = te.edge.lockType;
      offendingEdgeIds.add(te.edge.id);

      if (lock === 'big_key' && !hasBigKey) {
        issues.push({
          severity: 'error',
          edgeId: te.edge.id,
          roomId: te.to,
          message: `Big Key Door to "${nodeByRoom.get(te.to)?.name || te.to}" cannot be opened because no reachable room awards the Big Key.`,
          fixTip: 'Place a Big Key reward in an earlier reachable room (e.g. a puzzle or chest room), or change this door lock.',
        });
      } else if (lock === 'small_key') {
        issues.push({
          severity: 'error',
          edgeId: te.edge.id,
          roomId: te.to,
          message: `Small Key Door to "${nodeByRoom.get(te.to)?.name || te.to}" has no remaining reachable Small Key.`,
          fixTip: 'Place another Small Key reward in a reachable room before this door, or unlock this door with a switch/combat shutter instead.',
        });
      } else {
        const neededItem = ITEM_GATE_MAP[lock];
        if (neededItem) {
          const itemSource = graph.nodes.find(
            n =>
              (n.rewardType === 'signature_item' &&
                (n.rewardItemId || graph.signatureItemId) === neededItem) ||
              n.rewardItemId === neededItem,
          );
          const circular = itemSource && !reachable.has(itemSource.roomId);
          issues.push({
            severity: 'error',
            edgeId: te.edge.id,
            roomId: te.to,
            message: circular
              ? `Circular lock! "${neededItem}" is needed to open this door, but "${neededItem}" is placed inside unreachable "${itemSource.name}".`
              : `Item Gate requires "${neededItem}", which is not rewarded anywhere in this dungeon.`,
            fixTip: circular
              ? `Move the "${neededItem}" reward chest before this gate, or change the gate to Open / Shutter.`
              : `Give a reachable room the "${neededItem}" reward or switch this door lock.`,
          });
        }
      }
    }
  }

  for (const roomId of unreachableRoomIds) {
    const alreadyExplained = issues.some(i => i.roomId === roomId);
    if (!alreadyExplained) {
      const node = nodeByRoom.get(roomId);
      issues.push({
        severity: 'error',
        roomId,
        message: `Room "${node?.name || roomId}" has no reachable connection from the Entrance.`,
        fixTip: 'Connect this room to an existing reachable room in the Dungeon Graph.',
      });
    }
  }

  if (totalSmallKeysPlaced < smallKeyEdges.length && smallKeyEdges.length > 0) {
    for (const edge of smallKeyEdges) {
      offendingEdgeIds.add(edge.id);
    }
    issues.push({
      severity: 'error',
      edgeId: smallKeyEdges[0].id,
      message: `Key shortage: ${smallKeyEdges.length} Small Key door(s) exist, but only ${totalSmallKeysPlaced} Small Key reward(s) are placed.`,
      fixTip: 'Add a Small Key reward to a room or change one Small Key door to Shutter / Open.',
    });
  }

  // Step 3: Exact Small-Key order soft-lock check (can a player spend a key on a wrong branch and get stuck?)
  if (
    graph.bossRoomId &&
    reachable.has(graph.bossRoomId) &&
    smallKeyEdges.length > 0 &&
    smallKeyEdges.length <= 10
  ) {
    const smallKeyIndex = new Map<string, number>();
    smallKeyEdges.forEach((e, idx) => smallKeyIndex.set(e.id, idx));

    const computeClosure = (openedMask: number) => {
      const vis = new Set<string>([graph.entranceRoomId]);
      const items = new Set<string>();
      let bigKey = false;

      const grab = (rid: string) => {
        const n = nodeByRoom.get(rid);
        if (!n) return;
        if (n.rewardType === 'big_key') bigKey = true;
        if (n.rewardType === 'signature_item') items.add(n.rewardItemId || graph.signatureItemId);
        if (n.rewardItemId && n.rewardType !== 'small_key' && n.rewardType !== 'big_key') {
          items.add(n.rewardItemId);
        }
      };
      grab(graph.entranceRoomId);

      let progress = true;
      while (progress) {
        progress = false;
        for (const te of traversalEdges) {
          if (!vis.has(te.from) || vis.has(te.to)) continue;
          const lock = te.edge.lockType;
          let pass = false;
          if (lock === 'open' || lock === 'shutter_enemies' || lock === 'shutter_switch') {
            pass = true;
          } else if (lock === 'big_key') {
            pass = bigKey;
          } else if (lock === 'small_key') {
            const idx = smallKeyIndex.get(te.edge.id) ?? -1;
            pass = idx >= 0 && (openedMask & (1 << idx)) !== 0;
          } else {
            const req = ITEM_GATE_MAP[lock];
            pass = Boolean(req && items.has(req));
          }
          if (pass) {
            vis.add(te.to);
            grab(te.to);
            progress = true;
          }
        }
      }

      const keysFound = Array.from(vis).filter(
        rid => nodeByRoom.get(rid)?.rewardType === 'small_key',
      ).length;
      let keysSpent = 0;
      for (let i = 0; i < smallKeyEdges.length; i++) {
        if ((openedMask & (1 << i)) !== 0) keysSpent++;
      }

      const availableSmallKeyDoors = smallKeyEdges.filter((edge, idx) => {
        if ((openedMask & (1 << idx)) !== 0) return false;
        if (vis.has(edge.fromRoomId)) return true;
        if (edge.bidirectional !== false && vis.has(edge.toRoomId)) return true;
        return false;
      });

      return {
        vis,
        keysInPocket: keysFound - keysSpent,
        availableSmallKeyDoors,
      };
    };

    const winMemo = new Map<number, boolean>();
    const canReachBoss = (openedMask: number): boolean => {
      const cached = winMemo.get(openedMask);
      if (cached !== undefined) return cached;
      const closure = computeClosure(openedMask);
      if (closure.vis.has(graph.bossRoomId)) {
        winMemo.set(openedMask, true);
        return true;
      }
      if (closure.keysInPocket <= 0) {
        winMemo.set(openedMask, false);
        return false;
      }
      for (const door of closure.availableSmallKeyDoors) {
        const idx = smallKeyIndex.get(door.id)!;
        if (canReachBoss(openedMask | (1 << idx))) {
          winMemo.set(openedMask, true);
          return true;
        }
      }
      winMemo.set(openedMask, false);
      return false;
    };

    // Walk all reachable states from 0 to see if ANY valid player choice leads to an unwinnable state
    const checked = new Set<number>();
    const inspectStates = (openedMask: number) => {
      if (checked.has(openedMask)) return;
      checked.add(openedMask);
      const closure = computeClosure(openedMask);
      if (closure.vis.has(graph.bossRoomId) || closure.keysInPocket <= 0) return;

      for (const door of closure.availableSmallKeyDoors) {
        const idx = smallKeyIndex.get(door.id)!;
        const nextMask = openedMask | (1 << idx);
        if (!canReachBoss(nextMask)) {
          offendingEdgeIds.add(door.id);
          const targetName = nodeByRoom.get(door.toRoomId)?.name || door.toRoomId;
          issues.push({
            severity: 'error',
            edgeId: door.id,
            roomId: door.toRoomId,
            message: `Small Key Soft-Lock on door to "${targetName}": spending a key here leaves 0 keys to finish the dungeon!`,
            fixTip: `Put a replacement Small Key inside "${targetName}" or change this optional door from Small Key to Shutter / Open.`,
          });
        } else {
          inspectStates(nextMask);
        }
      }
    };

    if (canReachBoss(0)) {
      inspectStates(0);
    }
  }

  return {
    valid: issues.filter(i => i.severity === 'error').length === 0 && unreachableRoomIds.length === 0,
    reachableRoomIds: Array.from(reachable),
    unreachableRoomIds,
    offendingEdgeIds: Array.from(offendingEdgeIds),
    smallKeysAvailable: totalSmallKeysPlaced,
    smallKeyDoorsCount: smallKeyEdges.length,
    hasBigKeyBeforeBoss: hasBigKey && reachable.has(graph.bossRoomId),
    issues,
  };
}
