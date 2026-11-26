import type { ControlMode, GameSettings, GraphicsQuality } from '../game/types';

interface SettingsModalProps {
  settings: GameSettings;
  muted: boolean;
  onUpdateSettings: (patch: Partial<GameSettings>) => void;
  onToggleMute: () => void;
  onClose: () => void;
}

const QUALITY_OPTIONS: { value: GraphicsQuality; label: string; desc: string }[] = [
  { value: 'high', label: 'High', desc: 'Bloom, Shadows, Volumetrics' },
  { value: 'balanced', label: 'Balanced', desc: 'Shadows & Dust, Crisp Frame Rate' },
  { value: 'performance', label: 'Performance', desc: 'Fastest for Mobile & Older GPUs' },
];

const CONTROL_OPTIONS: { value: ControlMode; label: string; desc: string }[] = [
  { value: 'auto', label: 'Auto', desc: 'Touch on Phone, Keyboard on PC' },
  { value: 'pc', label: 'PC', desc: 'WASD + Mouse Look' },
  { value: 'touch', label: 'Touch', desc: 'Virtual Joystick + Action Pad' },
];

export function SettingsModal({
  settings,
  muted,
  onUpdateSettings,
  onToggleMute,
  onClose,
}: SettingsModalProps) {
  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center bg-[#06070a]/84 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="settings-title"
      data-testid="settings-modal"
    >
      <div className="w-full max-w-md bg-[#141110] border border-[#61503c] rounded-md p-6 shadow-[0_28px_70px_rgba(0,0,0,0.92)] max-h-[90vh] overflow-y-auto">
        <div className="flex items-center justify-between mb-5">
          <div>
            <h2 id="settings-title" className="font-display text-3xl font-bold text-[#efe6d6] leading-tight">
              Settings
            </h2>
            <p className="text-xs text-[#a59987]">Graphics, Controls & Spatial Audio</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close settings"
            className="min-w-[44px] min-h-[44px] rounded bg-[#1f1a17] hover:bg-[#2b2420] border border-[#4a3e31] text-[#d8cebc] text-sm font-semibold cursor-pointer"
          >
            ✕
          </button>
        </div>

        {/* Graphics Quality */}
        <div className="mb-5">
          <div className="text-xs font-semibold uppercase tracking-widest text-[#b8aa93] mb-2">
            Graphics Quality
          </div>
          <div className="grid grid-cols-3 gap-2">
            {QUALITY_OPTIONS.map((opt) => {
              const active = settings.graphicsQuality === opt.value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => onUpdateSettings({ graphicsQuality: opt.value })}
                  className={`min-h-[48px] px-2 py-2 rounded border text-left transition-colors cursor-pointer ${
                    active
                      ? 'bg-[#2a2117] border-[#d1a44f] text-[#f5ebd8]'
                      : 'bg-[#0f0d0d] border-[#3a3128] text-[#b4a795] hover:border-[#685745]'
                  }`}
                >
                  <div className="text-xs font-semibold">{opt.label}</div>
                  <div className="text-[10px] text-[#9b8e7c] leading-tight mt-0.5">{opt.desc}</div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Control Scheme (Phone & PC) */}
        <div className="mb-5">
          <div className="text-xs font-semibold uppercase tracking-widest text-[#b8aa93] mb-2">
            Controls (Phone & PC)
          </div>
          <div className="grid grid-cols-3 gap-2">
            {CONTROL_OPTIONS.map((opt) => {
              const active = settings.controlMode === opt.value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => onUpdateSettings({ controlMode: opt.value })}
                  className={`min-h-[48px] px-2 py-2 rounded border text-left transition-colors cursor-pointer ${
                    active
                      ? 'bg-[#2a2117] border-[#d1a44f] text-[#f5ebd8]'
                      : 'bg-[#0f0d0d] border-[#3a3128] text-[#b4a795] hover:border-[#685745]'
                  }`}
                >
                  <div className="text-xs font-semibold">{opt.label}</div>
                  <div className="text-[10px] text-[#9b8e7c] leading-tight mt-0.5">{opt.desc}</div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Look Sensitivity */}
        <div className="mb-5">
          <div className="flex items-center justify-between mb-1.5">
            <label
              htmlFor="look-sens-slider"
              className="text-xs font-semibold uppercase tracking-widest text-[#b8aa93]"
            >
              Look Sensitivity
            </label>
            <span className="font-mono-tabular text-xs font-semibold text-[#e6c98a]">
              {settings.lookSensitivity.toFixed(1)}x
            </span>
          </div>
          <input
            id="look-sens-slider"
            type="range"
            min={0.5}
            max={2.0}
            step={0.1}
            value={settings.lookSensitivity}
            onChange={(e) => onUpdateSettings({ lookSensitivity: parseFloat(e.target.value) })}
            className="w-full accent-[#c89a45] h-2 cursor-pointer"
          />
        </div>

        {/* Spatial Audio Toggle */}
        <div className="mb-6 flex items-center justify-between bg-[#0f0d0d] border border-[#3a3128] rounded px-3.5 py-2.5">
          <div>
            <div className="text-xs font-semibold text-[#e8dfd0]">3D Spatial Audio</div>
            <div className="text-[11px] text-[#9b8e7c]">Directional footsteps, creaks & whispers</div>
          </div>
          <button
            type="button"
            onClick={onToggleMute}
            className={`min-w-[72px] min-h-[40px] px-3 rounded border text-xs font-semibold uppercase tracking-wide cursor-pointer ${
              muted
                ? 'bg-[#261617] border-[#964246] text-[#e69e9e]'
                : 'bg-[#1a291c] border-[#5b9963] text-[#a7e0ae]'
            }`}
          >
            {muted ? 'Muted' : 'On'}
          </button>
        </div>

        <button
          type="button"
          onClick={onClose}
          className="w-full min-h-[46px] rounded bg-[#a62c31] hover:bg-[#be353b] text-[#f7f2e8] text-sm font-semibold tracking-wide cursor-pointer transition-colors"
        >
          Done
        </button>
      </div>
    </div>
  );
}
