import {
  FRONT_DOOR_POS,
  FUSE_BOX_POS,
  GRID_COLS,
  GRID_ROWS,
  MANOR_GRID,
  SANCTUARY_CANDLES,
  TILE_SIZE,
  WALL_SAFE_POS,
} from '../game/mapData';
import type { HudSnapshot } from '../game/types';

interface ManorMinimapProps {
  hud: HudSnapshot;
  compact?: boolean;
}

const CELL = 9;
const MAP_W = GRID_COLS * CELL;
const MAP_H = GRID_ROWS * CELL;

function worldToMap(wx: number, wz: number): { x: number; y: number } {
  return {
    x: (wx / TILE_SIZE) * CELL,
    y: (wz / TILE_SIZE) * CELL,
  };
}

export function ManorMinimap({ hud, compact = false }: ManorMinimapProps) {
  const player = worldToMap(hud.playerX, hud.playerZ);
  const door = worldToMap(FRONT_DOOR_POS.x, FRONT_DOOR_POS.z);
  const fuse = worldToMap(FUSE_BOX_POS.x, FUSE_BOX_POS.z);
  const safe = worldToMap(WALL_SAFE_POS.x, WALL_SAFE_POS.z);
  const enemyHint = hud.enemyRadarHint
    ? worldToMap(hud.enemyRadarHint.x, hud.enemyRadarHint.z)
    : null;

  // Compute directional flashlight gaze triangle in map coordinates
  const fx = -Math.sin(hud.playerYaw);
  const fz = -Math.cos(hud.playerYaw);
  const perpX = -fz;
  const perpZ = fx;
  const coneLen = 20;
  const coneHalfW = 10;
  const p1 = `${player.x.toFixed(1)},${player.y.toFixed(1)}`;
  const p2 = `${(player.x + fx * coneLen + perpX * coneHalfW).toFixed(1)},${(
    player.y +
    fz * coneLen +
    perpZ * coneHalfW
  ).toFixed(1)}`;
  const p3 = `${(player.x + fx * coneLen - perpX * coneHalfW).toFixed(1)},${(
    player.y +
    fz * coneLen -
    perpZ * coneHalfW
  ).toFixed(1)}`;

  const allLocksSolved =
    hud.puzzles.fuseInstalled && hud.puzzles.chainsCut && hud.puzzles.padlockUnlocked;

  return (
    <div
      data-testid="manor-minimap"
      className={`bg-[#0d0b0c]/90 border border-[#564736]/85 rounded shadow-[0_10px_28px_rgba(0,0,0,0.75)] ${
        compact ? 'p-1.5 w-[138px]' : 'p-2.5 w-[184px]'
      }`}
    >
      <div className="flex items-center justify-between gap-1.5 mb-1 px-0.5">
        <span className="text-[10px] font-semibold tracking-widest uppercase text-[#b8aa93]">
          Floorplan
        </span>
        {!compact && (
          <span className="text-[10px] text-[#8d8170] truncate max-w-[90px]">
            {hud.roomName}
          </span>
        )}
      </div>

      <svg
        viewBox={`0 0 ${MAP_W} ${MAP_H}`}
        className="w-full h-auto block rounded-xs bg-[#110f10] border border-[#2f2822]"
        aria-label="Blackwood Manor floorplan map"
      >
        {/* Walkable floor vs architectural walls */}
        {MANOR_GRID.map((rowStr, r) =>
          Array.from(rowStr).map((ch, c) =>
            ch === '#' ? (
              <rect
                key={`${r}-${c}`}
                x={c * CELL}
                y={r * CELL}
                width={CELL}
                height={CELL}
                fill="#29231f"
                stroke="#181412"
                strokeWidth="0.4"
              />
            ) : (
              <rect
                key={`${r}-${c}`}
                x={c * CELL}
                y={r * CELL}
                width={CELL}
                height={CELL}
                fill="#131113"
              />
            )
          )
        )}

        {/* Sanctuary Candles */}
        {SANCTUARY_CANDLES.map((sc) => {
          const pt = worldToMap(sc.x, sc.z);
          return (
            <circle
              key={sc.id}
              cx={pt.x}
              cy={pt.y}
              r={2.4}
              fill="#e4b862"
              opacity={0.85}
            />
          );
        })}

        {/* Utility Fuse Box */}
        <rect
          x={fuse.x - 3}
          y={fuse.y - 3}
          width={6}
          height={6}
          rx={1}
          fill={hud.puzzles.fuseInstalled ? '#63c778' : '#d19843'}
          stroke="#0a0808"
          strokeWidth={0.8}
        />

        {/* Master Study Wall Safe */}
        <rect
          x={safe.x - 3}
          y={safe.y - 3}
          width={6}
          height={6}
          rx={1}
          fill={hud.puzzles.safeUnlocked ? '#63c778' : '#b789d4'}
          stroke="#0a0808"
          strokeWidth={0.8}
        />

        {/* Front Escape Door */}
        <rect
          x={door.x - 5.5}
          y={door.y - 3}
          width={11}
          height={5}
          rx={1}
          fill={allLocksSolved ? '#5ad47a' : '#c94949'}
          stroke="#0a0808"
          strokeWidth={0.8}
        />

        {/* Flashlight Gaze Cone */}
        <polygon
          points={`${p1} ${p2} ${p3}`}
          fill={hud.flashlightOn ? 'rgba(240, 212, 146, 0.28)' : 'rgba(180, 172, 160, 0.14)'}
        />

        {/* Matron Acoustic/Stunned Radar Hint (only when close & chasing/investigating or stunned) */}
        {enemyHint && (
          <g>
            <circle
              cx={enemyHint.x}
              cy={enemyHint.y}
              r={5.5}
              fill={hud.enemyState === 'stunned' ? 'rgba(104, 212, 226, 0.28)' : 'rgba(214, 58, 58, 0.34)'}
            />
            <circle
              cx={enemyHint.x}
              cy={enemyHint.y}
              r={2.8}
              fill={hud.enemyState === 'stunned' ? '#7ae4f0' : '#e04848'}
            />
          </g>
        )}

        {/* Player Position Marker */}
        <circle
          cx={player.x}
          cy={player.y}
          r={3.2}
          fill="#f2ead9"
          stroke="#0a0808"
          strokeWidth={1.1}
        />
      </svg>

      {!compact && (
        <div className="mt-1.5 flex items-center justify-between text-[9px] text-[#9b8f7e] px-0.5">
          <span className="flex items-center gap-1">
            <span className="inline-block w-2 h-2 rounded-xs bg-[#c94949]" />
            Exit
          </span>
          <span className="flex items-center gap-1">
            <span className="inline-block w-2 h-2 rounded-xs bg-[#d19843]" />
            Fuse
          </span>
          <span className="flex items-center gap-1">
            <span className="inline-block w-2 h-2 rounded-xs bg-[#b789d4]" />
            Safe
          </span>
          <span className="flex items-center gap-1">
            <span className="inline-block w-2 h-2 rounded-full bg-[#e4b862]" />
            Light
          </span>
        </div>
      )}
    </div>
  );
}
