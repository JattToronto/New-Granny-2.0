import { useRef, useState } from 'react';
import type { HudSnapshot } from '../game/types';

interface TouchControlsProps {
  hud: HudSnapshot;
  onVirtualMove: (strafeX: number, forwardZ: number, sprinting: boolean) => void;
  onTouchLook: (dx: number, dy: number) => void;
  onInteract: () => void;
  onToggleCrouch: () => void;
  onToggleFlashlight: () => void;
  onDrop: () => void;
  onReload: () => void;
  onFire: () => void;
}

const STICK_RADIUS = 44;

export function TouchControls({
  hud,
  onVirtualMove,
  onTouchLook,
  onInteract,
  onToggleCrouch,
  onToggleFlashlight,
  onDrop,
  onReload,
  onFire,
}: TouchControlsProps) {
  const stickRef = useRef<HTMLDivElement | null>(null);
  const stickPointerId = useRef<number | null>(null);
  const lookPointerId = useRef<number | null>(null);
  const lastLookPos = useRef<{ x: number; y: number }>({ x: 0, y: 0 });

  const [knobOffset, setKnobOffset] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [isSprintingStick, setIsSprintingStick] = useState(false);

  const heldItem = hud.inventory[hud.activeSlot];

  const updateStickFromPoint = (clientX: number, clientY: number) => {
    const el = stickRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    let dx = clientX - cx;
    let dy = clientY - cy;
    const dist = Math.hypot(dx, dy);
    if (dist > STICK_RADIUS) {
      dx = (dx / dist) * STICK_RADIUS;
      dy = (dy / dist) * STICK_RADIUS;
    }
    setKnobOffset({ x: dx, y: dy });

    const normX = dx / STICK_RADIUS;
    const normForward = -dy / STICK_RADIUS;
    const mag = Math.min(1, dist / STICK_RADIUS);
    const sprint = mag > 0.84 && normForward > 0.45 && hud.stance !== 'crouch';
    setIsSprintingStick(sprint);
    onVirtualMove(normX, normForward, sprint);
  };

  const resetStick = () => {
    stickPointerId.current = null;
    setKnobOffset({ x: 0, y: 0 });
    setIsSprintingStick(false);
    onVirtualMove(0, 0, false);
  };

  return (
    <div
      className="fixed inset-0 z-15 pointer-events-none select-none"
      data-testid="touch-controls"
    >
      {/* Right-half invisible drag-to-look touch surface */}
      <div
        data-testid="touch-look-pad"
        className="touch-surface pointer-events-auto fixed top-16 bottom-24 right-0 w-[56%]"
        onPointerDown={(e) => {
          if (lookPointerId.current !== null) return;
          lookPointerId.current = e.pointerId;
          lastLookPos.current = { x: e.clientX, y: e.clientY };
          e.currentTarget.setPointerCapture(e.pointerId);
        }}
        onPointerMove={(e) => {
          if (lookPointerId.current !== e.pointerId) return;
          const dx = e.clientX - lastLookPos.current.x;
          const dy = e.clientY - lastLookPos.current.y;
          lastLookPos.current = { x: e.clientX, y: e.clientY };
          onTouchLook(dx, dy);
        }}
        onPointerUp={(e) => {
          if (lookPointerId.current !== e.pointerId) return;
          lookPointerId.current = null;
        }}
        onPointerCancel={(e) => {
          if (lookPointerId.current !== e.pointerId) return;
          lookPointerId.current = null;
        }}
      />

      {/* BOTTOM-LEFT: Analog Virtual Movement Joystick (push outer ring to sprint) */}
      <div className="fixed bottom-24 sm:bottom-8 left-4 sm:left-6 pb-safe pointer-events-none">
        <div
          ref={stickRef}
          data-testid="virtual-joystick"
          className={`touch-surface pointer-events-auto relative w-[116px] h-[116px] rounded-full border-2 flex items-center justify-center transition-colors ${
            isSprintingStick
              ? 'bg-[#2a1514]/65 border-[#d96c59]'
              : 'bg-[#0e0c0d]/62 border-[#6a5741]/80'
          }`}
          onPointerDown={(e) => {
            if (stickPointerId.current !== null) return;
            stickPointerId.current = e.pointerId;
            e.currentTarget.setPointerCapture(e.pointerId);
            updateStickFromPoint(e.clientX, e.clientY);
          }}
          onPointerMove={(e) => {
            if (stickPointerId.current !== e.pointerId) return;
            updateStickFromPoint(e.clientX, e.clientY);
          }}
          onPointerUp={(e) => {
            if (stickPointerId.current !== e.pointerId) return;
            resetStick();
          }}
          onPointerCancel={(e) => {
            if (stickPointerId.current !== e.pointerId) return;
            resetStick();
          }}
        >
          {/* Subtle compass ticks */}
          <span className="absolute top-2 text-[9px] font-semibold tracking-wider uppercase text-[#a39480]">
            {isSprintingStick ? 'Run' : 'Move'}
          </span>
          <div className="w-12 h-12 rounded-full border border-[#4a3e31]/60 pointer-events-none" />
          {/* Movable thumb puck */}
          <div
            className="absolute w-12 h-12 rounded-full bg-[#2a221b]/95 border-2 border-[#c89d4e] shadow-[0_4px_14px_rgba(0,0,0,0.8)] pointer-events-none"
            style={{
              transform: `translate(${knobOffset.x}px, ${knobOffset.y}px)`,
            }}
          />
        </div>
      </div>

      {/* BOTTOM-RIGHT: Ergonomic Thumb Action Cluster (all targets >= 44x44px) */}
      <div className="fixed bottom-24 sm:bottom-8 right-4 sm:right-6 pb-safe flex flex-col items-end gap-2.5 pointer-events-none">
        {/* Contextual Primary Interact / Hide Button (56x56+ pill-free square-rounded) */}
        {hud.prompt && (
          <button
            type="button"
            data-testid="touch-interact-btn"
            aria-label={hud.prompt.label}
            onPointerDown={(e) => {
              e.stopPropagation();
              onInteract();
            }}
            className="touch-surface pointer-events-auto min-w-[56px] min-h-[52px] px-4 rounded-md bg-[#b6893a]/95 active:bg-[#d3a34c] border border-[#f0d192] text-[#140f0a] font-bold text-xs tracking-wide uppercase shadow-[0_8px_22px_rgba(0,0,0,0.8)] cursor-pointer"
          >
            {hud.stance === 'hiding' ? 'Exit Hide' : 'Interact'}
          </button>
        )}

        {/* Combat Row: Fire & Reload appear when relevant */}
        {(hud.canFire || hud.canReload) && (
          <div className="flex items-center gap-2">
            {hud.canReload && (
              <button
                type="button"
                data-testid="touch-reload-btn"
                aria-label="Reload weapon"
                onPointerDown={(e) => {
                  e.stopPropagation();
                  onReload();
                }}
                className="touch-surface pointer-events-auto min-w-[52px] min-h-[48px] px-3 rounded-md bg-[#182429]/92 active:bg-[#243840] border border-[#5ba8b8] text-[#bfeff7] font-semibold text-xs uppercase cursor-pointer"
              >
                Reload
              </button>
            )}
            {hud.canFire && (
              <button
                type="button"
                data-testid="touch-fire-btn"
                aria-label="Fire stun weapon"
                onPointerDown={(e) => {
                  e.stopPropagation();
                  onFire();
                }}
                className="touch-surface pointer-events-auto min-w-[58px] min-h-[52px] px-3.5 rounded-md bg-[#a62c31]/95 active:bg-[#c53a40] border border-[#e39b8d] text-[#faf3e8] font-bold text-xs uppercase shadow-[0_6px_18px_rgba(0,0,0,0.75)] cursor-pointer"
              >
                Fire
              </button>
            )}
          </div>
        )}

        {/* Core Utility Row: Crouch, Flashlight, Drop */}
        <div className="flex items-center gap-2">
          <button
            type="button"
            data-testid="touch-crouch-btn"
            aria-label="Toggle crouch"
            onPointerDown={(e) => {
              e.stopPropagation();
              onToggleCrouch();
            }}
            className={`touch-surface pointer-events-auto min-w-[48px] min-h-[48px] px-2.5 rounded-md border flex flex-col items-center justify-center text-[10px] font-semibold uppercase tracking-wide cursor-pointer ${
              hud.stance === 'crouch'
                ? 'bg-[#213023]/92 border-[#8ec992] text-[#c3ebc5]'
                : 'bg-[#121010]/88 border-[#524536] text-[#d9d0be]'
            }`}
          >
            <span>Crouch</span>
          </button>

          <button
            type="button"
            data-testid="touch-light-btn"
            aria-label="Toggle flashlight"
            onPointerDown={(e) => {
              e.stopPropagation();
              onToggleFlashlight();
            }}
            className={`touch-surface pointer-events-auto min-w-[48px] min-h-[48px] px-2.5 rounded-md border flex flex-col items-center justify-center text-[10px] font-semibold uppercase tracking-wide cursor-pointer ${
              hud.flashlightOn
                ? 'bg-[#2a2216]/92 border-[#d4a853] text-[#f3dba3]'
                : 'bg-[#121010]/88 border-[#524536] text-[#9b8f7e]'
            }`}
          >
            <span>Light</span>
          </button>

          {heldItem && !hud.hidingSpotLabel && (
            <button
              type="button"
              data-testid="touch-drop-btn"
              aria-label="Drop active item"
              onPointerDown={(e) => {
                e.stopPropagation();
                onDrop();
              }}
              className="touch-surface pointer-events-auto min-w-[48px] min-h-[48px] px-2.5 rounded-md bg-[#1a1312]/90 active:bg-[#2a1d1b] border border-[#6e4a44] text-[#e5bdb5] text-[10px] font-semibold uppercase tracking-wide cursor-pointer"
            >
              Drop
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
