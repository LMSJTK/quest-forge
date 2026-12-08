import type {
  DoorLockType,
  DungeonDoorEdge,
  DungeonGraph,
  DungeonRoomNode,
  DungeonValidationResult,
} from '@shared/types/dungeons';

interface Props {
  graph: DungeonGraph;
  validation: DungeonValidationResult;
  selectedNodeId: string | null;
  selectedEdgeId: string | null;
  onSelectNode: (node: DungeonRoomNode) => void;
  onSelectEdge: (edge: DungeonDoorEdge) => void;
}

const LOCK_LABEL: Record<DoorLockType, string> = {
  open: 'Open',
  small_key: 'Small Key',
  shutter_enemies: 'Enemies',
  shutter_switch: 'Switch',
  big_key: 'Big Key',
  item_boomerang: 'Boomerang',
  item_bombs: 'Bombs',
  item_bow: 'Bow',
  item_lantern: 'Lantern',
  item_hookshot: 'Hookshot',
};

export function RoomNodeGraph({
  graph,
  validation,
  selectedNodeId,
  selectedEdgeId,
  onSelectNode,
  onSelectEdge,
}: Props) {
  const cellW = 190;
  const cellH = 128;
  const padX = 36;
  const padY = 34;

  const minGx = Math.min(...graph.nodes.map(n => n.gridX), 0);
  const minGy = Math.min(...graph.nodes.map(n => n.gridY), 0);
  const maxGx = Math.max(...graph.nodes.map(n => n.gridX), 2);
  const maxGy = Math.max(...graph.nodes.map(n => n.gridY), 1);

  const svgW = Math.max(560, (maxGx - minGx + 1) * cellW + padX * 2);
  const svgH = Math.max(330, (maxGy - minGy + 1) * cellH + padY * 2);

  const nodeCenter = (n: DungeonRoomNode) => ({
    x: padX + (n.gridX - minGx) * cellW + 76,
    y: padY + (n.gridY - minGy) * cellH + 38,
  });

  const nodeByRoom = new Map(graph.nodes.map(n => [n.roomId, n]));
  const reachableSet = new Set(validation.reachableRoomIds);
  const badEdgeSet = new Set(validation.offendingEdgeIds);

  return (
    <div className="dungeon-svg-wrap">
      <svg width="100%" height={svgH} viewBox={`0 0 ${svgW} ${svgH}`} style={{ display: 'block' }}>
        {/* Edges (Doors) */}
        {graph.edges.map(edge => {
          const from = nodeByRoom.get(edge.fromRoomId);
          const to = nodeByRoom.get(edge.toRoomId);
          if (!from || !to) return null;

          const p1 = nodeCenter(from);
          const p2 = nodeCenter(to);
          const mx = (p1.x + p2.x) / 2;
          const my = (p1.y + p2.y) / 2;
          const isBad = badEdgeSet.has(edge.id);
          const isSelected = selectedEdgeId === edge.id;

          const stroke = isBad
            ? '#ef4444'
            : edge.lockType === 'open'
              ? '#4ade80'
              : edge.lockType === 'big_key'
                ? '#facc15'
                : '#38bdf8';

          return (
            <g
              key={edge.id}
              id={`dungeon-edge-${edge.id}`}
              style={{ cursor: 'pointer' }}
              onClick={() => onSelectEdge(edge)}
            >
              <line
                x1={p1.x}
                y1={p1.y}
                x2={p2.x}
                y2={p2.y}
                stroke={stroke}
                strokeWidth={isSelected ? 5 : 3}
                strokeDasharray={edge.lockType === 'open' ? undefined : '6 4'}
              />
              <rect
                x={mx - 36}
                y={my - 11}
                width={72}
                height={22}
                rx={4}
                fill={isBad ? '#450a0a' : '#111622'}
                stroke={isSelected ? '#facc15' : stroke}
                strokeWidth={isSelected ? 2 : 1.2}
              />
              <text
                x={mx}
                y={my + 4}
                textAnchor="middle"
                fill={isBad ? '#fecaca' : '#f8fafc'}
                fontSize={10}
                fontWeight="bold"
                fontFamily="monospace"
              >
                {LOCK_LABEL[edge.lockType] || edge.lockType}
              </text>
            </g>
          );
        })}

        {/* Room Nodes */}
        {graph.nodes.map(node => {
          const pos = nodeCenter(node);
          const isReachable = reachableSet.has(node.roomId);
          const isSelected = selectedNodeId === node.id;

          const border = !isReachable
            ? '#ef4444'
            : isSelected
              ? '#facc15'
              : node.role === 'boss'
                ? '#f97316'
                : node.role === 'entrance'
                  ? '#22c55e'
                  : '#64748b';

          return (
            <g
              key={node.id}
              id={`dungeon-node-${node.roomId}`}
              style={{ cursor: 'pointer' }}
              onClick={() => onSelectNode(node)}
            >
              <rect
                x={pos.x - 76}
                y={pos.y - 38}
                width={152}
                height={76}
                rx={8}
                fill={!isReachable ? '#2c1116' : '#1b2230'}
                stroke={border}
                strokeWidth={isSelected ? 2.6 : 1.6}
              />
              <text
                x={pos.x}
                y={pos.y - 16}
                textAnchor="middle"
                fill="#f8fafc"
                fontSize={11}
                fontWeight="bold"
              >
                {node.name.slice(0, 20)}
              </text>
              <text
                x={pos.x}
                y={pos.y + 2}
                textAnchor="middle"
                fill="#94a3b8"
                fontSize={10}
                fontFamily="monospace"
              >
                {node.role.toUpperCase()} {!isReachable ? '• BLOCKED' : ''}
              </text>
              {(node.rewardType !== 'none' || node.rewardItemId) && (
                <text
                  x={pos.x}
                  y={pos.y + 21}
                  textAnchor="middle"
                  fill="#facc15"
                  fontSize={10}
                  fontFamily="monospace"
                >
                  ★ {node.rewardItemId || node.rewardType}
                </text>
              )}
            </g>
          );
        })}
      </svg>
    </div>
  );
}
