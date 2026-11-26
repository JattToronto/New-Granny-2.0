import type { GridCoord, HidingSpotDef, ItemSpawnPoint, RoomId, RoomZone, Vec2 } from './types';

export const TILE_SIZE = 2.6;
export const WALL_HEIGHT = 3.8;
export const GRID_COLS = 18;
export const GRID_ROWS = 16;

/**
 * 18x16 Blackwood Manor interior map.
 * '#' = Solid interior/exterior wall, '.' = Walkable oak floor.
 * All corridors and archways are >= 2 tiles (5.2m) wide in an interconnected loop
 * so the player is never trapped in unfair single-tile dead ends.
 */
export const MANOR_GRID: readonly string[] = [
  '##################', // 00
  '#....#......#....#', // 01: Study(1..4) | Cellar/Fuse Hall(6..11) | Kitchen(13..16)
  '#....#......#....#', // 02
  '#................#', // 03: Wide North Corridor
  '#................#', // 04
  '#..###......###..#', // 05: West(1..2), Center(6..11), East(15..16) archways
  '#..#..........#..#', // 06: West Gallery | Dining Hall(4..13) | East Gallery
  '#..#..........#..#', // 07
  '#................#', // 08: Wide Mid Corridor
  '#................#', // 09
  '#..###......###..#', // 10: Openings into Bedroom, Grand Foyer, East Parlor
  '#....#......#....#', // 11: Guest Bedroom(1..4) | Grand Foyer(6..11) | East Parlor(13..16)
  '#................#', // 12: Wide South Archway connecting Bedroom <-> Foyer <-> Parlor
  '#................#', // 13
  '#....#......#....#', // 14: Front Escape Door flush on south Foyer wall (cols 8..9)
  '##################', // 15
];

export const ROOM_ZONES: readonly RoomZone[] = [
  {
    id: 'study',
    name: 'Master Study',
    minCol: 1,
    maxCol: 4,
    minRow: 1,
    maxRow: 4,
    patrolPoint: { col: 2, row: 2 },
  },
  {
    id: 'cellar_hall',
    name: 'Utility Hall',
    minCol: 6,
    maxCol: 11,
    minRow: 1,
    maxRow: 4,
    patrolPoint: { col: 8, row: 2 },
  },
  {
    id: 'kitchen',
    name: 'Old Kitchen',
    minCol: 13,
    maxCol: 16,
    minRow: 1,
    maxRow: 4,
    patrolPoint: { col: 15, row: 2 },
  },
  {
    id: 'dining',
    name: 'Dining Hall',
    minCol: 4,
    maxCol: 13,
    minRow: 5,
    maxRow: 9,
    patrolPoint: { col: 8, row: 8 },
  },
  {
    id: 'bedroom',
    name: 'Guest Bedroom',
    minCol: 1,
    maxCol: 4,
    minRow: 10,
    maxRow: 14,
    patrolPoint: { col: 2, row: 12 },
  },
  {
    id: 'foyer',
    name: 'Grand Foyer',
    minCol: 6,
    maxCol: 11,
    minRow: 10,
    maxRow: 14,
    patrolPoint: { col: 8, row: 12 },
  },
  {
    id: 'parlor',
    name: 'East Parlor',
    minCol: 13,
    maxCol: 16,
    minRow: 10,
    maxRow: 14,
    patrolPoint: { col: 15, row: 12 },
  },
];

export function gridToWorld(col: number, row: number): Vec2 {
  return {
    x: (col + 0.5) * TILE_SIZE,
    z: (row + 0.5) * TILE_SIZE,
  };
}

export function worldToGrid(x: number, z: number): GridCoord {
  return {
    col: Math.floor(x / TILE_SIZE),
    row: Math.floor(z / TILE_SIZE),
  };
}

export function isWalkableCell(col: number, row: number): boolean {
  if (row < 0 || row >= GRID_ROWS || col < 0 || col >= GRID_COLS) {
    return false;
  }
  return MANOR_GRID[row][col] === '.';
}

export function getRoomAtWorld(x: number, z: number): RoomZone {
  const { col, row } = worldToGrid(x, z);
  for (const room of ROOM_ZONES) {
    if (col >= room.minCol && col <= room.maxCol && row >= room.minRow && row <= room.maxRow) {
      return room;
    }
  }
  // Corridors / galleries resolve to nearest room zone
  let best = ROOM_ZONES[0];
  let bestDist = Infinity;
  for (const room of ROOM_ZONES) {
    const cx = ((room.minCol + room.maxCol) / 2 + 0.5) * TILE_SIZE;
    const cz = ((room.minRow + room.maxRow) / 2 + 0.5) * TILE_SIZE;
    const d = (x - cx) * (x - cx) + (z - cz) * (z - cz);
    if (d < bestDist) {
      bestDist = d;
      best = room;
    }
  }
  return best;
}

export function getRoomById(id: RoomId): RoomZone {
  return ROOM_ZONES.find((r) => r.id === id) ?? ROOM_ZONES[0];
}

// Key architectural landmarks (world coordinates)
export const PLAYER_SPAWN = {
  ...gridToWorld(2, 12),
  // Facing East-South-East through the wide archway straight toward the Grand Foyer & Escape Door
  yaw: -Math.PI / 2 + 0.16,
};

export const ENEMY_SPAWN = {
  ...gridToWorld(15, 2),
  yaw: Math.PI / 2,
};

export const FRONT_DOOR_POS = {
  x: 9.0 * TILE_SIZE,
  z: 14.92 * TILE_SIZE,
  interactX: 9.0 * TILE_SIZE,
  interactZ: 14.1 * TILE_SIZE,
};

export const FUSE_BOX_POS = {
  x: 9.0 * TILE_SIZE,
  z: 1.08 * TILE_SIZE,
  interactX: 9.0 * TILE_SIZE,
  interactZ: 1.75 * TILE_SIZE,
};

export const WALL_SAFE_POS = {
  x: 2.5 * TILE_SIZE,
  z: 1.08 * TILE_SIZE,
  interactX: 2.5 * TILE_SIZE,
  interactZ: 1.78 * TILE_SIZE,
};

/** Sanctuary candles that slowly steady sanity when standing nearby */
export const SANCTUARY_CANDLES: readonly { id: string; roomId: RoomId; x: number; z: number }[] = [
  { id: 'candle_bedroom', roomId: 'bedroom', x: 1.65 * TILE_SIZE, z: 14.3 * TILE_SIZE },
  { id: 'candle_foyer', roomId: 'foyer', x: 7.1 * TILE_SIZE, z: 14.35 * TILE_SIZE },
  { id: 'candle_parlor', roomId: 'parlor', x: 15.8 * TILE_SIZE, z: 14.3 * TILE_SIZE },
];

/** 6 Hiding Spots: 3 Wardrobes and 3 Beds anchored cleanly against walls */
export const HIDING_SPOTS: readonly HidingSpotDef[] = [
  {
    id: 'bed_bedroom',
    kind: 'bed',
    label: 'Guest Bed',
    roomId: 'bedroom',
    x: 1.55 * TILE_SIZE,
    z: 11.45 * TILE_SIZE,
    facingYaw: -Math.PI / 2,
    exitX: 2.65 * TILE_SIZE,
    exitZ: 11.45 * TILE_SIZE,
  },
  {
    id: 'wardrobe_study',
    kind: 'wardrobe',
    label: 'Study Wardrobe',
    roomId: 'study',
    x: 1.38 * TILE_SIZE,
    z: 2.5 * TILE_SIZE,
    facingYaw: -Math.PI / 2,
    exitX: 2.25 * TILE_SIZE,
    exitZ: 2.5 * TILE_SIZE,
  },
  {
    id: 'wardrobe_cellar',
    kind: 'wardrobe',
    label: 'Hall Wardrobe',
    roomId: 'cellar_hall',
    x: 6.38 * TILE_SIZE,
    z: 1.85 * TILE_SIZE,
    facingYaw: -Math.PI / 2,
    exitX: 7.25 * TILE_SIZE,
    exitZ: 1.85 * TILE_SIZE,
  },
  {
    id: 'bed_kitchen',
    kind: 'bed',
    label: 'Servant Cot',
    roomId: 'kitchen',
    x: 16.45 * TILE_SIZE,
    z: 1.85 * TILE_SIZE,
    facingYaw: Math.PI / 2,
    exitX: 15.35 * TILE_SIZE,
    exitZ: 1.85 * TILE_SIZE,
  },
  {
    id: 'wardrobe_parlor',
    kind: 'wardrobe',
    label: 'Parlor Wardrobe',
    roomId: 'parlor',
    x: 16.62 * TILE_SIZE,
    z: 11.65 * TILE_SIZE,
    facingYaw: Math.PI / 2,
    exitX: 15.72 * TILE_SIZE,
    exitZ: 11.65 * TILE_SIZE,
  },
  {
    id: 'bed_dining',
    kind: 'bed',
    label: 'Banquet Divan',
    roomId: 'dining',
    x: 4.55 * TILE_SIZE,
    z: 6.55 * TILE_SIZE,
    facingYaw: -Math.PI / 2,
    exitX: 5.65 * TILE_SIZE,
    exitZ: 6.55 * TILE_SIZE,
  },
];

/**
 * 14 Randomized item spawn locations on tables, desks, counters, and alcoves across all rooms.
 * Every spawn sits inside a verified walkable cell and never overlaps a hiding spot.
 */
export const ITEM_SPAWN_POINTS: readonly ItemSpawnPoint[] = [
  { id: 'sp_bedroom_nightstand', roomId: 'bedroom', x: 3.4 * TILE_SIZE, y: 0.78, z: 14.35 * TILE_SIZE, surfaceLabel: 'Bedroom Nightstand' },
  { id: 'sp_bedroom_chest', roomId: 'bedroom', x: 4.15 * TILE_SIZE, y: 0.62, z: 11.35 * TILE_SIZE, surfaceLabel: 'Oak Chest' },
  { id: 'sp_foyer_console', roomId: 'foyer', x: 11.35 * TILE_SIZE, y: 0.82, z: 14.25 * TILE_SIZE, surfaceLabel: 'Foyer Console' },
  { id: 'sp_parlor_mantel', roomId: 'parlor', x: 14.2 * TILE_SIZE, y: 0.82, z: 14.35 * TILE_SIZE, surfaceLabel: 'Parlor Table' },
  { id: 'sp_parlor_side', roomId: 'parlor', x: 13.7 * TILE_SIZE, y: 0.78, z: 11.35 * TILE_SIZE, surfaceLabel: 'Tea Stand' },
  { id: 'sp_dining_west', roomId: 'dining', x: 7.4 * TILE_SIZE, y: 0.86, z: 7.0 * TILE_SIZE, surfaceLabel: 'Dining Table (West)' },
  { id: 'sp_dining_east', roomId: 'dining', x: 10.6 * TILE_SIZE, y: 0.86, z: 7.0 * TILE_SIZE, surfaceLabel: 'Dining Table (East)' },
  { id: 'sp_dining_sideboard', roomId: 'dining', x: 13.25 * TILE_SIZE, y: 0.84, z: 6.55 * TILE_SIZE, surfaceLabel: 'Dining Sideboard' },
  { id: 'sp_kitchen_counter', roomId: 'kitchen', x: 13.8 * TILE_SIZE, y: 0.86, z: 1.65 * TILE_SIZE, surfaceLabel: 'Kitchen Butcher Block' },
  { id: 'sp_kitchen_shelf', roomId: 'kitchen', x: 16.25 * TILE_SIZE, y: 0.78, z: 4.35 * TILE_SIZE, surfaceLabel: 'Pantry Shelf' },
  { id: 'sp_cellar_crate', roomId: 'cellar_hall', x: 11.2 * TILE_SIZE, y: 0.68, z: 1.65 * TILE_SIZE, surfaceLabel: 'Supply Crate' },
  { id: 'sp_cellar_bench', roomId: 'cellar_hall', x: 7.8 * TILE_SIZE, y: 0.76, z: 3.65 * TILE_SIZE, surfaceLabel: 'Work Bench' },
  { id: 'sp_study_desk', roomId: 'study', x: 4.15 * TILE_SIZE, y: 0.82, z: 2.35 * TILE_SIZE, surfaceLabel: 'Study Writing Desk' },
  { id: 'sp_study_lectern', roomId: 'study', x: 1.85 * TILE_SIZE, y: 0.78, z: 4.35 * TILE_SIZE, surfaceLabel: 'Reading Stand' },
];

/** Solid furniture AABB obstacles for smooth player collision (non-blocking corridors) */
export interface BoxObstacle {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

export const FURNITURE_OBSTACLES: readonly BoxObstacle[] = [
  // Center Dining Banquet Table (room to walk cleanly all around it!)
  {
    minX: 7.0 * TILE_SIZE,
    maxX: 11.0 * TILE_SIZE,
    minZ: 6.65 * TILE_SIZE,
    maxZ: 7.35 * TILE_SIZE,
  },
];

/** Circle-vs-grid + furniture collision resolution (smooth wall sliding) */
export function resolveCircleCollision(x: number, z: number, radius: number): Vec2 {
  let rx = x;
  let rz = z;
  const minCol = Math.max(0, Math.floor((rx - radius) / TILE_SIZE) - 1);
  const maxCol = Math.min(GRID_COLS - 1, Math.floor((rx + radius) / TILE_SIZE) + 1);
  const minRow = Math.max(0, Math.floor((rz - radius) / TILE_SIZE) - 1);
  const maxRow = Math.min(GRID_ROWS - 1, Math.floor((rz + radius) / TILE_SIZE) + 1);

  for (let pass = 0; pass < 2; pass++) {
    for (let row = minRow; row <= maxRow; row++) {
      for (let col = minCol; col <= maxCol; col++) {
        if (isWalkableCell(col, row)) continue;
        const boxMinX = col * TILE_SIZE;
        const boxMaxX = (col + 1) * TILE_SIZE;
        const boxMinZ = row * TILE_SIZE;
        const boxMaxZ = (row + 1) * TILE_SIZE;
        const closestX = Math.max(boxMinX, Math.min(rx, boxMaxX));
        const closestZ = Math.max(boxMinZ, Math.min(rz, boxMaxZ));
        const dx = rx - closestX;
        const dz = rz - closestZ;
        const distSq = dx * dx + dz * dz;
        if (distSq < radius * radius) {
          if (distSq > 1e-8) {
            const dist = Math.sqrt(distSq);
            const push = radius - dist;
            rx += (dx / dist) * push;
            rz += (dz / dist) * push;
          } else {
            rx += radius * 0.5;
          }
        }
      }
    }

    for (const box of FURNITURE_OBSTACLES) {
      const closestX = Math.max(box.minX, Math.min(rx, box.maxX));
      const closestZ = Math.max(box.minZ, Math.min(rz, box.maxZ));
      const dx = rx - closestX;
      const dz = rz - closestZ;
      const distSq = dx * dx + dz * dz;
      if (distSq < radius * radius && distSq > 1e-8) {
        const dist = Math.sqrt(distSq);
        const push = radius - dist;
        rx += (dx / dist) * push;
        rz += (dz / dist) * push;
      }
    }
  }

  return { x: rx, z: rz };
}

/** Grid DDA line-of-sight check between two world positions */
export function hasLineOfSight(ax: number, az: number, bx: number, bz: number): boolean {
  const dx = bx - ax;
  const dz = bz - az;
  const dist = Math.hypot(dx, dz);
  if (dist < 0.05) return true;
  const steps = Math.ceil(dist / (TILE_SIZE * 0.2));
  for (let i = 1; i < steps; i++) {
    const t = i / steps;
    const sx = ax + dx * t;
    const sz = az + dz * t;
    const cell = worldToGrid(sx, sz);
    if (!isWalkableCell(cell.col, cell.row)) {
      return false;
    }
  }
  return true;
}

/** A* Grid Pathfinding returning cell sequence from start (exclusive) to goal (inclusive) */
export function findGridPath(start: GridCoord, goal: GridCoord): GridCoord[] {
  if (!isWalkableCell(goal.col, goal.row)) {
    return [];
  }
  if (start.col === goal.col && start.row === goal.row) {
    return [goal];
  }

  const key = (c: number, r: number) => `${c},${r}`;
  const open: { col: number; row: number; g: number; f: number }[] = [
    {
      col: start.col,
      row: start.row,
      g: 0,
      f: Math.abs(goal.col - start.col) + Math.abs(goal.row - start.row),
    },
  ];
  const gScore = new Map<string, number>([[key(start.col, start.row), 0]]);
  const cameFrom = new Map<string, GridCoord>();
  const closed = new Set<string>();

  const dirs = [
    { dc: 1, dr: 0 },
    { dc: -1, dr: 0 },
    { dc: 0, dr: 1 },
    { dc: 0, dr: -1 },
  ];

  while (open.length > 0) {
    let bestIdx = 0;
    for (let i = 1; i < open.length; i++) {
      if (open[i].f < open[bestIdx].f) bestIdx = i;
    }
    const curr = open.splice(bestIdx, 1)[0];
    const currKey = key(curr.col, curr.row);

    if (curr.col === goal.col && curr.row === goal.row) {
      const path: GridCoord[] = [];
      let trace: GridCoord | undefined = { col: curr.col, row: curr.row };
      while (trace && !(trace.col === start.col && trace.row === start.row)) {
        path.push(trace);
        trace = cameFrom.get(key(trace.col, trace.row));
      }
      path.reverse();
      return path;
    }

    closed.add(currKey);

    for (const { dc, dr } of dirs) {
      const nc = curr.col + dc;
      const nr = curr.row + dr;
      if (!isWalkableCell(nc, nr)) continue;
      const nKey = key(nc, nr);
      if (closed.has(nKey)) continue;

      const tentativeG = curr.g + 1;
      const prevG = gScore.get(nKey);
      if (prevG === undefined || tentativeG < prevG) {
        cameFrom.set(nKey, { col: curr.col, row: curr.row });
        gScore.set(nKey, tentativeG);
        const h = Math.abs(goal.col - nc) + Math.abs(goal.row - nr);
        const existing = open.find((o) => o.col === nc && o.row === nr);
        if (existing) {
          existing.g = tentativeG;
          existing.f = tentativeG + h;
        } else {
          open.push({ col: nc, row: nr, g: tentativeG, f: tentativeG + h });
        }
      }
    }
  }

  return [];
}
