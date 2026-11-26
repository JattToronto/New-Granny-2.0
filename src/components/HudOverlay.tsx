import { ITEM_CATALOG, countSolvedLocks } from '../game/rules';
import type { HudSnapshot } from '../game/types';
import { ItemSvgIcon, LockStatusIcon, SanityEyeIcon } from './GameIcons';
import { ManorMinimap } from './ManorMinimap';
import { TouchControls } from './TouchControls';

interface HudOverlayProps {
  hud: HudSnapshot;
  showTouchControls: boolean;
  minimapOpen: boolean;
  onToggleMinimap: () => void;
  onOpenSettings: () => void;
  onSelectSlot: (idx: number) => void;
  onToggleMute: () => void;
  onPause: () => void;
  onRestart: () => void;
  onVirtualMove: (strafeX: number, forwardZ: number, sprinting: boolean) => void;
  onTouchLook: (dx: number, dy: number) => void;
  onInteract: () => void;
  onToggleCrouch: () => void;
  onToggleFlashlight: () => void;
  onDrop: () => void;
  onReload: () => void;
  onFire: () => void;
}

function formatClock(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export function HudOverlay({
  hud,
  showTouchControls,
  minimapOpen,
  onToggleMinimap,
  onOpenSettings,
  onSelectSlot,
  onToggleMute,
  onPause,
  onRestart,
  onVirtualMove,
  onTouchLook,
  onInteract,
  onToggleCrouch,
  onToggleFlashlight,
  onDrop,
  onReload,
  onFire,
}: HudOverlayProps) {
  const held = hud.inventory[hud.activeSlot];
  const heldMeta = held ? ITEM_CATALOG[held.type] : null;
  const lowSanity = hud.sanity < 35;
  const locksSolved = countSolvedLocks(hud.puzzles);
  const dangerProximity = Math.max(0, 1 - hud.enemyDistance / 11);
  const vignetteAlpha = Math.min(
    0.72,
    dangerProximity * 0.45 + (lowSanity ? ((35 - hud.sanity) / 35) * 0.42 : 0) + hud.supernaturalFlash * 0.35
  );

  const stanceLabel =
    hud.stance === 'hiding'
      ? `Hiding · ${hud.hidingSpotLabel ?? 'Concealed'}`
      : hud.stance === 'crouch'
      ? 'Crouching · Quiet'
      : hud.stance === 'sprint'
      ? 'Sprinting · Loud'
      : 'Walking';

  const activeNoiseBars = Math.min(5, Math.ceil(hud.noiseLevel * 5));

  return (
    <div className="fixed inset-0 z-10 pointer-events-none select-none overflow-hidden">
      {/* Dynamic peripheral dread / low-sanity vignette (zero backdrop-filter) */}
      <div
        className="fixed inset-0 transition-opacity duration-150"
        style={{
          opacity: vignetteAlpha,
          background:
            hud.supernaturalFlash > 0.15
              ? 'radial-gradient(circle at 50% 50%, transparent 44%, rgba(64, 24, 92, 0.85) 100%)'
              : 'radial-gradient(circle at 50% 50%, transparent 48%, rgba(102, 14, 18, 0.88) 100%)',
        }}
      />

      {/* Diegetic Wardrobe Slats / Under-Bed Framing when Hiding */}
      {hud.stance === 'hiding' && hud.hidingSpotKind === 'wardrobe' && (
        <div className="fixed inset-0 flex flex-col justify-between opacity-85">
          {[0, 1, 2, 3, 4].map((idx) => (
            <div
              key={idx}
              className="w-full bg-[#090706]"
              style={{ height: idx === 0 || idx === 4 ? '14%' : '5.5%' }}
            />
          ))}
        </div>
      )}
      {hud.stance === 'hiding' && hud.hidingSpotKind === 'bed' && (
        <div className="fixed inset-x-0 top-0 h-[28%] bg-[#090706]/92 border-b-4 border-[#231811]" />
      )}

      {/* ================================================================= */}
      {/* MOBILE COMPACT TOP BAR (< 768px) — Strictly <= 12% viewport height */}
      {/* ================================================================= */}
      <div className="md:hidden fixed top-2 inset-x-2 pt-safe z-20 flex items-center justify-between gap-2">
        {/* Compact Sanity + Room + Locks readout */}
        <div className="bg-[#0e0c0d]/88 border border-[#4a3e31]/80 rounded px-2.5 py-1.5 flex items-center gap-2.5 min-w-0 flex-1 shadow-[0_6px_16px_rgba(0,0,0,0.65)]">
          <div className="flex flex-col min-w-[66px]">
            <div className="flex items-center gap-1">
              <SanityEyeIcon className="w-3.5 h-3.5 shrink-0" />
              <span
                className={`font-mono-tabular text-xs font-semibold ${
                  lowSanity ? 'text-[#e06a6a]' : 'text-[#efe8da]'
                }`}
              >
                {hud.sanity}%
              </span>
            </div>
            <div className="relative h-1.5 w-16 bg-[#1c181a] rounded-xs overflow-hidden border border-[#3a3129] mt-0.5">
              <div
                className="absolute inset-y-0 left-0 origin-left"
                style={{
                  width: '100%',
                  transform: `scaleX(${Math.max(0, hud.sanity) / 100})`,
                  backgroundColor: lowSanity ? '#c74b50' : '#8d72b8',
                }}
              />
            </div>
          </div>

          <div className="h-6 w-px bg-[#3b3229] shrink-0" />

          <div className="flex flex-col min-w-0 flex-1">
            <span className="text-[11px] font-medium text-[#e6decb] truncate leading-tight">
              {hud.roomName}
            </span>
            <div className="flex items-center gap-1.5 text-[10px] text-[#b4a795] leading-tight mt-0.5">
              <span className="font-mono-tabular text-[#e3bb72]">Locks {locksSolved}/3</span>
              <span>·</span>
              <span className="truncate">{hud.stance === 'crouch' ? 'Quiet' : hud.stance === 'sprint' ? 'Loud' : hud.stance === 'hiding' ? 'Hidden' : 'Walk'}</span>
            </div>
          </div>
        </div>

        {/* Mobile >= 44x44px Utility Buttons (Map, Settings, Pause) */}
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            tabIndex={-1}
            data-testid="mobile-map-btn"
            aria-label={minimapOpen ? 'Hide floorplan map' : 'Show floorplan map'}
            onClick={(e) => {
              e.currentTarget.blur();
              onToggleMinimap();
            }}
            className={`pointer-events-auto min-w-[44px] min-h-[44px] rounded border flex items-center justify-center cursor-pointer ${
              minimapOpen
                ? 'bg-[#282016]/95 border-[#c89a45] text-[#f2d699]'
                : 'bg-[#0e0c0d]/88 border-[#4a3e31]/80 text-[#dcd3c2]'
            }`}
          >
            <svg viewBox="0 0 24 24" className="w-4 h-4" fill="none" aria-hidden="true">
              <path d="M3 6.5L9 4l6 2.5L21 4v13.5L15 20l-6-2.5L3 20V6.5z" stroke="currentColor" strokeWidth="1.7" strokeLinejoin="round" />
              <path d="M9 4v13.5M15 6.5V20" stroke="currentColor" strokeWidth="1.5" />
            </svg>
          </button>

          <button
            type="button"
            tabIndex={-1}
            data-testid="mobile-settings-btn"
            aria-label="Open settings"
            onClick={(e) => {
              e.currentTarget.blur();
              onOpenSettings();
            }}
            className="pointer-events-auto min-w-[44px] min-h-[44px] rounded bg-[#0e0c0d]/88 border border-[#4a3e31]/80 text-[#dcd3c2] flex items-center justify-center cursor-pointer"
          >
            <svg viewBox="0 0 24 24" className="w-4 h-4" fill="none" aria-hidden="true">
              <circle cx="12" cy="12" r="3.2" stroke="currentColor" strokeWidth="1.7" />
              <path d="M12 3.5v2.2M12 18.3v2.2M3.5 12h2.2M18.3 12h2.2M6 6l1.6 1.6M16.4 16.4L18 18M18 6l-1.6 1.6M7.6 16.4L6 18" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
            </svg>
          </button>

          <button
            type="button"
            tabIndex={-1}
            aria-label="Pause game"
            onClick={(e) => {
              e.currentTarget.blur();
              onPause();
            }}
            className="pointer-events-auto min-w-[44px] min-h-[44px] rounded bg-[#0e0c0d]/88 border border-[#4a3e31]/80 text-[#dcd3c2] flex items-center justify-center cursor-pointer"
          >
            <svg viewBox="0 0 24 24" className="w-4 h-4" fill="none" aria-hidden="true">
              <rect x="6.5" y="5.5" width="3.5" height="13" rx="0.8" fill="currentColor" />
              <rect x="14" y="5.5" width="3.5" height="13" rx="0.8" fill="currentColor" />
            </svg>
          </button>
        </div>
      </div>

      {/* Mobile Collapsible Minimap + Code/Stun Notices */}
      <div className="md:hidden fixed top-16 right-2 pt-safe z-20 flex flex-col items-end gap-1.5">
        {minimapOpen && <ManorMinimap hud={hud} compact />}
        {hud.puzzles.codeDiscovered && !hud.puzzles.safeUnlocked && (
          <div className="bg-[#18140e]/92 border border-[#8e7242]/80 rounded px-2.5 py-1 text-[11px] text-[#e5c886] font-mono-tabular">
            Safe: {hud.puzzles.safeCode}
          </div>
        )}
        {hud.enemyState === 'stunned' && hud.enemyStunRemaining > 0 && (
          <div className="bg-[#101c22]/92 border border-[#5ba8b8]/80 rounded px-2.5 py-1 text-[11px] text-[#9de3ee] font-mono-tabular">
            Stunned: {hud.enemyStunRemaining}s
          </div>
        )}
      </div>

      {/* ================================================================= */}
      {/* DESKTOP TOP-LEFT CLUSTER (>= 768px): Sanity + Stance & Noise       */}
      {/* ================================================================= */}
      <div className="hidden md:flex fixed top-4 left-5 flex-col gap-2.5 max-w-[270px]">
        <div className="bg-[#0e0c0d]/86 border border-[#4a3e31]/75 rounded px-3.5 py-2.5 shadow-[0_6px_18px_rgba(0,0,0,0.65)]">
          <div className="flex items-center justify-between gap-3 mb-1.5">
            <div className="flex items-center gap-2">
              <SanityEyeIcon className="w-4 h-4 shrink-0" />
              <span className="text-[11px] font-semibold tracking-widest uppercase text-[#b8aa93]">
                Sanity
              </span>
            </div>
            <span
              data-testid="sanity-readout"
              className={`font-mono-tabular text-lg leading-none font-semibold ${
                lowSanity ? 'text-[#e06a6a]' : 'text-[#efe8da]'
              }`}
            >
              {hud.sanity}%
            </span>
          </div>

          <div className="relative h-2 w-52 bg-[#1c181a] rounded-sm overflow-hidden border border-[#3a3129]">
            <div
              className="absolute inset-y-0 left-0 bg-[#9b3d4a]/70 transition-transform duration-150 origin-left"
              style={{ width: '100%', transform: `scaleX(${Math.max(0, hud.sanityGhost) / 100})` }}
            />
            <div
              className="absolute inset-y-0 left-0 transition-transform duration-100 origin-left"
              style={{
                width: '100%',
                transform: `scaleX(${Math.max(0, hud.sanity) / 100})`,
                backgroundColor: lowSanity ? '#c74b50' : '#8d72b8',
              }}
            />
          </div>

          <div className="mt-1.5 flex items-center justify-between text-[11px] text-[#a79b89]">
            <span className="truncate">{hud.roomName}</span>
            {hud.inSanctuaryLight && (
              <span className="text-[#e3bb72] whitespace-nowrap">Candle Steadying</span>
            )}
            {!hud.inSanctuaryLight && lowSanity && (
              <span className="text-[#df7474] whitespace-nowrap">Trembling Audible</span>
            )}
          </div>
        </div>

        <div className="bg-[#0e0c0d]/82 border border-[#3d342b]/70 rounded px-3 py-1.5 flex items-center justify-between gap-3">
          <span
            data-testid="stance-readout"
            className={`text-xs font-medium whitespace-nowrap ${
              hud.stance === 'hiding'
                ? 'text-[#8ec992]'
                : hud.stance === 'sprint'
                ? 'text-[#e3866c]'
                : hud.stance === 'crouch'
                ? 'text-[#b7d1b9]'
                : 'text-[#d4c9b8]'
            }`}
          >
            {stanceLabel}
          </span>
          <div className="flex items-end gap-0.5 h-3.5" aria-label={`Noise level ${activeNoiseBars} of 5`}>
            {[1, 2, 3, 4, 5].map((bar) => (
              <span
                key={bar}
                className="w-1 rounded-xs transition-opacity duration-100"
                style={{
                  height: `${4 + bar * 2}px`,
                  backgroundColor:
                    bar <= activeNoiseBars
                      ? bar >= 4
                        ? '#d6524b'
                        : '#d4aa5a'
                      : '#322b26',
                }}
              />
            ))}
          </div>
        </div>
      </div>

      {/* ================================================================= */}
      {/* DESKTOP TOP-RIGHT CLUSTER (>= 768px): Locks + Utility Buttons      */}
      {/* ================================================================= */}
      <div className="hidden md:flex fixed top-4 right-5 flex-col items-end gap-2">
        <div className="flex items-center gap-2">
          <div className="bg-[#0e0c0d]/86 border border-[#4a3e31]/75 rounded px-3 py-1.5 flex items-center gap-3 text-xs">
            <span className="font-mono-tabular text-[#d9cfb8]">{formatClock(hud.elapsedSeconds)}</span>
            <span className="text-[#5e5244]" aria-hidden="true">·</span>
            <span
              className="text-[#b8aa93] whitespace-nowrap"
              title="Granny adapts to rooms and hiding spots you repeat"
            >
              Hunter Adapt {hud.adaptationLevel}/5
            </span>
          </div>

          <button
            type="button"
            tabIndex={-1}
            data-testid="desktop-map-btn"
            aria-label={minimapOpen ? 'Hide floorplan map (Tab)' : 'Show floorplan map (Tab)'}
            title="Toggle Floorplan (Tab)"
            onClick={(e) => {
              e.currentTarget.blur();
              onToggleMinimap();
            }}
            className={`pointer-events-auto w-9 h-9 rounded border flex items-center justify-center transition-colors cursor-pointer ${
              minimapOpen
                ? 'bg-[#282016]/95 border-[#c59a45] text-[#f2d699]'
                : 'bg-[#0e0c0d]/86 border-[#4a3e31]/80 hover:border-[#c59a45] text-[#dcd3c2]'
            }`}
          >
            <svg viewBox="0 0 24 24" className="w-4 h-4" fill="none" aria-hidden="true">
              <path d="M3 6.5L9 4l6 2.5L21 4v13.5L15 20l-6-2.5L3 20V6.5z" stroke="currentColor" strokeWidth="1.7" strokeLinejoin="round" />
              <path d="M9 4v13.5M15 6.5V20" stroke="currentColor" strokeWidth="1.5" />
            </svg>
          </button>

          <button
            type="button"
            tabIndex={-1}
            data-testid="desktop-settings-btn"
            aria-label="Open settings"
            title="Settings (Graphics & Controls)"
            onClick={(e) => {
              e.currentTarget.blur();
              onOpenSettings();
            }}
            className="pointer-events-auto w-9 h-9 rounded bg-[#0e0c0d]/86 border border-[#4a3e31]/80 hover:border-[#c59a45] text-[#dcd3c2] flex items-center justify-center transition-colors cursor-pointer"
          >
            <svg viewBox="0 0 24 24" className="w-4 h-4" fill="none" aria-hidden="true">
              <circle cx="12" cy="12" r="3.2" stroke="currentColor" strokeWidth="1.7" />
              <path d="M12 3.5v2.2M12 18.3v2.2M3.5 12h2.2M18.3 12h2.2M6 6l1.6 1.6M16.4 16.4L18 18M18 6l-1.6 1.6M7.6 16.4L6 18" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
            </svg>
          </button>

          <button
            type="button"
            tabIndex={-1}
            aria-label={hud.muted ? 'Unmute audio' : 'Mute audio'}
            onClick={(e) => {
              e.currentTarget.blur();
              onToggleMute();
            }}
            className="pointer-events-auto w-9 h-9 rounded bg-[#0e0c0d]/86 border border-[#4a3e31]/80 hover:border-[#c59a45] text-[#dcd3c2] flex items-center justify-center transition-colors cursor-pointer"
          >
            <svg viewBox="0 0 24 24" className="w-4 h-4" fill="none" aria-hidden="true">
              <path d="M5 9v6h4l5 4V5L9 9H5z" stroke="currentColor" strokeWidth="1.7" strokeLinejoin="round" />
              {hud.muted ? (
                <path d="M17 9l4 6m0-6l-4 6" stroke="#d95d5d" strokeWidth="1.8" strokeLinecap="round" />
              ) : (
                <path d="M17 9.5a3.5 3.5 0 010 5" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
              )}
            </svg>
          </button>

          <button
            type="button"
            tabIndex={-1}
            aria-label="Pause game"
            onClick={(e) => {
              e.currentTarget.blur();
              onPause();
            }}
            className="pointer-events-auto w-9 h-9 rounded bg-[#0e0c0d]/86 border border-[#4a3e31]/80 hover:border-[#c59a45] text-[#dcd3c2] flex items-center justify-center transition-colors cursor-pointer"
          >
            <svg viewBox="0 0 24 24" className="w-4 h-4" fill="none" aria-hidden="true">
              <rect x="6.5" y="5.5" width="3.5" height="13" rx="0.8" fill="currentColor" />
              <rect x="14" y="5.5" width="3.5" height="13" rx="0.8" fill="currentColor" />
            </svg>
          </button>

          <button
            type="button"
            tabIndex={-1}
            aria-label="Restart run"
            onClick={(e) => {
              e.currentTarget.blur();
              onRestart();
            }}
            className="pointer-events-auto w-9 h-9 rounded bg-[#0e0c0d]/86 border border-[#4a3e31]/80 hover:border-[#c59a45] text-[#dcd3c2] flex items-center justify-center transition-colors cursor-pointer"
          >
            <svg viewBox="0 0 24 24" className="w-4 h-4" fill="none" aria-hidden="true">
              <path d="M4.5 12a7.5 7.5 0 102.2-5.3L4.5 9" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />
              <path d="M4.5 4.5V9H9" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </button>
        </div>

        {/* Front Escape Door Lock Checklist */}
        <div className="bg-[#0e0c0d]/82 border border-[#3d342b]/70 rounded px-3 py-2 flex items-center gap-3.5 text-xs">
          <div className="flex items-center gap-1.5">
            <LockStatusIcon kind="fuse" solved={hud.puzzles.fuseInstalled} />
            <span className={hud.puzzles.fuseInstalled ? 'text-[#8ec992] line-through' : 'text-[#d8cebc]'}>
              Fuse
            </span>
          </div>
          <span className="text-[#4a3f34]" aria-hidden="true">/</span>
          <div className="flex items-center gap-1.5">
            <LockStatusIcon kind="chains" solved={hud.puzzles.chainsCut} />
            <span className={hud.puzzles.chainsCut ? 'text-[#8ec992] line-through' : 'text-[#d8cebc]'}>
              Chains
            </span>
          </div>
          <span className="text-[#4a3f34]" aria-hidden="true">/</span>
          <div className="flex items-center gap-1.5">
            <LockStatusIcon kind="padlock" solved={hud.puzzles.padlockUnlocked} />
            <span className={hud.puzzles.padlockUnlocked ? 'text-[#8ec992] line-through' : 'text-[#d8cebc]'}>
              Padlock
            </span>
          </div>
        </div>

        {hud.puzzles.codeDiscovered && !hud.puzzles.safeUnlocked && (
          <div className="bg-[#18140e]/88 border border-[#8e7242]/75 rounded px-3 py-1 text-xs text-[#e5c886] font-mono-tabular">
            Study Safe Code: {hud.puzzles.safeCode}
          </div>
        )}

        {hud.enemyState === 'stunned' && hud.enemyStunRemaining > 0 && (
          <div className="bg-[#101c22]/90 border border-[#5ba8b8]/75 rounded px-3 py-1 text-xs text-[#9de3ee] font-mono-tabular">
            Granny Stunned: {hud.enemyStunRemaining}s
          </div>
        )}
      </div>

      {/* DESKTOP BOTTOM-LEFT: Collapsible Architectural Floorplan Minimap */}
      {minimapOpen && !showTouchControls && (
        <div className="hidden md:block fixed bottom-5 left-5">
          <ManorMinimap hud={hud} />
        </div>
      )}

      {/* EXACT CENTER RETICLE + CONTEXTUAL INTERACTION PROMPT */}
      {!hud.safeModalOpen && (
        <div className="fixed left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 flex flex-col items-center">
          <div
            className={`w-1.5 h-1.5 rounded-full transition-transform duration-100 ${
              hud.prompt ? 'bg-[#e8c578] scale-150' : 'bg-[#e7e1d5]/75'
            }`}
            style={{ boxShadow: '0 0 6px rgba(0,0,0,0.9)' }}
          />
          {hud.prompt && (
            <div className="mt-4 bg-[#0d0b0c]/88 border border-[#6e5a3e]/80 rounded px-3.5 py-1.5 text-center shadow-[0_6px_18px_rgba(0,0,0,0.7)] max-w-[260px]">
              <div className="text-xs font-semibold text-[#f1e8d8]">
                {!showTouchControls && (
                  <span className="font-mono-tabular text-[#e5be70] mr-1.5">[{hud.prompt.key}]</span>
                )}
                {hud.prompt.label}
              </div>
              {hud.prompt.sublabel && (
                <div className="text-[11px] text-[#b8aa93] mt-0.5">
                  {hud.prompt.sublabel}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* EVENT BANNER & DIEGETIC MATRON WHISPER SUBTITLE */}
      <div
        className={`fixed left-1/2 -translate-x-1/2 flex flex-col items-center gap-1.5 max-w-[90vw] md:max-w-lg px-3 text-center ${
          showTouchControls ? 'bottom-[232px] md:bottom-40' : 'bottom-36'
        }`}
      >
        {hud.whisperSubtitle && (
          <p className="font-display italic text-base md:text-xl text-[#e2c2bd] tracking-wide hud-text-shadow">
            {hud.whisperSubtitle}
          </p>
        )}
        {hud.statusBanner && (
          <div className="bg-[#110e0e]/92 border border-[#564638]/85 rounded px-3.5 py-1.5 text-[11px] md:text-xs text-[#ece4d5] shadow-[0_4px_16px_rgba(0,0,0,0.75)]">
            {hud.statusBanner}
          </div>
        )}
      </div>

      {/* MOBILE / TOUCH VIRTUAL DUAL-THUMB CONTROLS */}
      {showTouchControls && !hud.safeModalOpen && (
        <TouchControls
          hud={hud}
          onVirtualMove={onVirtualMove}
          onTouchLook={onTouchLook}
          onInteract={onInteract}
          onToggleCrouch={onToggleCrouch}
          onToggleFlashlight={onToggleFlashlight}
          onDrop={onDrop}
          onReload={onReload}
          onFire={onFire}
        />
      )}

      {/* BOTTOM-CENTER: 3-SLOT INVENTORY BAR (MAX 3 ITEMS) */}
      <div className="fixed bottom-2.5 md:bottom-4 left-1/2 -translate-x-1/2 pb-safe z-20 flex flex-col items-center gap-1">
        {heldMeta && (
          <div className="text-[10px] md:text-[11px] text-[#e2d8c7] hud-text-shadow whitespace-nowrap max-w-[90vw] truncate">
            <span className="font-semibold text-[#f5ede0]">{heldMeta.name}</span>
            <span className="mx-1.5 text-[#9a8d7a]" aria-hidden="true">·</span>
            <span>{heldMeta.role}</span>
          </div>
        )}

        <div
          className="flex items-center gap-1.5 md:gap-2 bg-[#0d0b0c]/90 border border-[#4a3e31]/85 rounded p-1 md:p-1.5 shadow-[0_10px_28px_rgba(0,0,0,0.72)]"
          data-testid="inventory-bar"
        >
          {hud.inventory.map((slot, idx) => {
            const selected = idx === hud.activeSlot;
            const meta = slot ? ITEM_CATALOG[slot.type] : null;
            return (
              <button
                key={idx}
                type="button"
                tabIndex={-1}
                aria-label={`Inventory slot ${idx + 1}: ${meta ? meta.name : 'Empty'}`}
                onClick={(e) => {
                  e.currentTarget.blur();
                  onSelectSlot(idx);
                }}
                className={`pointer-events-auto relative w-16 h-13 md:w-20 md:h-16 rounded border flex flex-col items-center justify-center transition-colors cursor-pointer ${
                  selected
                    ? 'bg-[#221b15]/95 border-[#d1a44f]'
                    : 'bg-[#141111]/90 border-[#382f27] hover:border-[#695744]'
                }`}
              >
                <span className="absolute top-0.5 left-1 font-mono-tabular text-[9px] md:text-[10px] text-[#9b8e7c]">
                  {idx + 1}
                </span>

                {slot && meta ? (
                  <>
                    <ItemSvgIcon type={slot.type} className="w-6 h-6 md:w-7 md:h-7" />
                    <span className="text-[9px] md:text-[10px] font-medium text-[#e6decb] mt-0.5 truncate max-w-[58px] md:max-w-[70px]">
                      {meta.shortName}
                    </span>
                    {meta.isWeapon && (
                      <span
                        className={`absolute top-0.5 right-1 font-mono-tabular text-[9px] md:text-[10px] font-semibold ${
                          slot.ammoLoaded > 0 ? 'text-[#87d9e4]' : 'text-[#c96767]'
                        }`}
                      >
                        {slot.ammoLoaded}/1
                      </span>
                    )}
                  </>
                ) : (
                  <span className="text-[9px] md:text-[10px] text-[#6d6257]">Empty</span>
                )}
              </button>
            );
          })}
        </div>

        {!showTouchControls && (
          <div className="hidden md:block text-[11px] text-[#c2b6a3] hud-text-shadow whitespace-nowrap">
            {!hud.pointerLocked
              ? 'Click view for Mouse Look (or Arrows) · Tab Map · Q Drop · R Reload · F Fire · T Flashlight'
              : 'Tab Map · Q Drop · R Reload · Click / F Fire · C Crouch · T Flashlight'}
          </div>
        )}
      </div>
    </div>
  );
}
