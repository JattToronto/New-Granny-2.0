interface TitleScreenProps {
  onStart: () => void;
  muted: boolean;
  onToggleMute: () => void;
  onOpenSettings: () => void;
  isTouchDevice: boolean;
}

export function TitleScreen({
  onStart,
  muted,
  onToggleMute,
  onOpenSettings,
  isTouchDevice,
}: TitleScreenProps) {
  return (
    <div
      className="fixed inset-0 z-20 flex flex-col justify-between pointer-events-none"
      style={{
        background:
          'linear-gradient(95deg, rgba(7, 8, 12, 0.90) 0%, rgba(7, 8, 12, 0.72) 42%, rgba(7, 8, 12, 0.16) 76%, rgba(7, 8, 12, 0.44) 100%)',
      }}
    >
      {/* Top-right quiet Settings & Spatial Audio buttons (>= 44px touch targets) */}
      <div className="flex justify-end items-center gap-2 p-4 sm:p-6 pt-safe">
        <button
          type="button"
          data-testid="title-settings-btn"
          onClick={(e) => {
            e.currentTarget.blur();
            onOpenSettings();
          }}
          aria-label="Open settings"
          className="pointer-events-auto min-h-[44px] px-3.5 flex items-center gap-2 rounded border border-[#524637]/75 bg-[#121010]/86 text-[#d7ccb8] hover:border-[#c59a45] hover:text-[#f4ecdd] transition-colors text-xs font-medium tracking-wide whitespace-nowrap shrink-0 cursor-pointer"
        >
          <svg viewBox="0 0 24 24" className="w-4 h-4" fill="none" aria-hidden="true">
            <circle cx="12" cy="12" r="3.2" stroke="currentColor" strokeWidth="1.7" />
            <path d="M12 3.5v2.2M12 18.3v2.2M3.5 12h2.2M18.3 12h2.2M6 6l1.6 1.6M16.4 16.4L18 18M18 6l-1.6 1.6M7.6 16.4L6 18" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
          </svg>
          <span>Settings</span>
        </button>

        <button
          type="button"
          onClick={(e) => {
            e.currentTarget.blur();
            onToggleMute();
          }}
          aria-label={muted ? 'Unmute audio' : 'Mute audio'}
          className="pointer-events-auto min-h-[44px] px-3.5 flex items-center gap-2 rounded border border-[#524637]/75 bg-[#121010]/86 text-[#d7ccb8] hover:border-[#c59a45] hover:text-[#f4ecdd] transition-colors text-xs font-medium tracking-wide whitespace-nowrap shrink-0 cursor-pointer"
        >
          <svg viewBox="0 0 24 24" className="w-4 h-4" fill="none" aria-hidden="true">
            <path d="M5 9v6h4l5 4V5L9 9H5z" stroke="currentColor" strokeWidth="1.7" strokeLinejoin="round" />
            {muted ? (
              <path d="M17 9l4 6m0-6l-4 6" stroke="#cf5a5a" strokeWidth="1.7" strokeLinecap="round" />
            ) : (
              <path d="M17 9.5a4 4 0 010 5M19.5 7a7.5 7.5 0 010 10" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
            )}
          </svg>
          <span className="hidden sm:inline">{muted ? 'Audio Muted' : 'Spatial Audio On'}</span>
          <span className="sm:hidden">{muted ? 'Muted' : 'Audio'}</span>
        </button>
      </div>

      {/* Asymmetric Left-Third Title Lockup & Primary CTA over calm negative space */}
      <div className="px-6 sm:px-8 md:px-16 max-w-xl my-auto">
        <svg
          viewBox="0 0 560 176"
          className="w-full max-w-[350px] sm:max-w-[490px] h-auto mb-5 sm:mb-6 overflow-visible"
          role="img"
          aria-label="New Granny 2.0"
        >
          <g transform="translate(0, 4)">
            <line x1="0" y1="24" x2="54" y2="24" stroke="#8e7242" strokeWidth="1.2" opacity="0.7" />
            <circle cx="72" cy="24" r="16" fill="#13100d" stroke="#c59a45" strokeWidth="1.4" />
            <circle cx="72" cy="20" r="4.2" fill="#c59a45" />
            <path d="M69.6 22.8L68.2 33h7.6l-1.4-10.2z" fill="#c59a45" />
            <line x1="90" y1="24" x2="210" y2="24" stroke="#8e7242" strokeWidth="1.2" opacity="0.7" />
          </g>

          <text
            x="0"
            y="106"
            fill="#ebe3d5"
            fontFamily="Cormorant Garamond, Georgia, serif"
            fontWeight="700"
            fontSize="58"
            letterSpacing="3"
            style={{ filter: 'drop-shadow(0 4px 14px rgba(0,0,0,0.92))' }}
          >
            NEW GRANNY 2.0
          </text>

          <text
            x="3"
            y="142"
            fill="#b8aa93"
            fontFamily="DM Sans, sans-serif"
            fontWeight="500"
            fontSize="14"
            letterSpacing="2.8"
          >
            BLACKWOOD MANOR · STAY SILENT TO SURVIVE
          </text>
          <line x1="2" y1="160" x2="128" y2="160" stroke="#9e2f34" strokeWidth="2" />
        </svg>

        <p className="text-[#c5baa8] text-sm md:text-[15px] leading-relaxed max-w-md mb-7 sm:mb-8 hud-text-shadow">
          Three locks bar the front door. She hunts by sound, learns where you hide, and strikes once.
        </p>

        <div className="flex flex-wrap items-center gap-4">
          <button
            type="button"
            data-start="true"
            onClick={(e) => {
              e.currentTarget.blur();
              onStart();
            }}
            className="pointer-events-auto min-h-[48px] px-8 py-3.5 rounded bg-[#a62c31] hover:bg-[#be353b] active:bg-[#8d2328] text-[#f7f2e8] font-semibold text-sm tracking-wider uppercase border border-[#d68a7a]/40 shadow-[0_10px_28px_rgba(0,0,0,0.65)] transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#e6be70]"
          >
            Enter the House
          </button>
          <span className="text-xs text-[#9c907f] tracking-wide">
            {isTouchDevice ? 'Tap to begin' : 'Press Enter to begin'}
          </span>
        </div>
      </div>

      {/* Single flat, borderless bottom control-hint line */}
      <div className="px-6 sm:px-8 md:px-16 pb-5 sm:pb-6 pt-3 pb-safe">
        <p className="text-[11px] sm:text-xs text-[#a59988] tracking-wide hud-text-shadow leading-relaxed">
          {isTouchDevice
            ? 'Left Thumbstick Move & Sprint · Drag Right Screen to Look · Tap Action Buttons to Hide, Crouch, Light & Fire'
            : 'WASD Move · Mouse / Arrows Look · C Crouch · Shift Sprint · E Interact / Hide · Tab Map · Q Drop · R Reload · Click / F Fire · T Flashlight'}
        </p>
      </div>
    </div>
  );
}
