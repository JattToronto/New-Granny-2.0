import type { GamePhase, RunSummary } from '../game/types';

interface StatusModalsProps {
  phase: GamePhase;
  runSummary: RunSummary | null;
  onResume: () => void;
  onRestart: () => void;
  onReturnToTitle: () => void;
  onOpenSettings: () => void;
}

function formatDuration(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}m ${String(s).padStart(2, '0')}s`;
}

export function StatusModals({
  phase,
  runSummary,
  onResume,
  onRestart,
  onReturnToTitle,
  onOpenSettings,
}: StatusModalsProps) {
  if (phase === 'paused') {
    return (
      <div
        className="fixed inset-0 z-30 flex items-center justify-center bg-[#06070a]/80 p-4"
        role="dialog"
        aria-modal="true"
        aria-labelledby="pause-title"
      >
        <div className="w-full max-w-sm bg-[#141110] border border-[#5a4a39] rounded-md p-7 shadow-[0_24px_60px_rgba(0,0,0,0.85)]">
          <h2 id="pause-title" className="font-display text-3xl font-bold text-[#efe6d6] mb-1">
            Paused
          </h2>
          <p className="text-xs text-[#a69a88] mb-6">
            The manor holds its breath.
          </p>

          <div className="flex flex-col gap-2.5">
            <button
              type="button"
              onClick={onResume}
              className="w-full min-h-[46px] py-3 rounded bg-[#a62c31] hover:bg-[#be353b] text-[#f7f2e8] text-sm font-semibold tracking-wide transition-colors cursor-pointer"
            >
              Resume
            </button>
            <button
              type="button"
              onClick={onOpenSettings}
              className="w-full min-h-[44px] py-2.5 rounded bg-[#211c19] hover:bg-[#2c2520] border border-[#5a4a39] text-[#eadbc0] text-sm font-medium transition-colors cursor-pointer"
            >
              Settings & Graphics
            </button>
            <button
              type="button"
              onClick={onRestart}
              className="w-full min-h-[44px] py-2.5 rounded bg-[#211c19] hover:bg-[#2c2520] border border-[#4a3e31] text-[#e5dccb] text-sm font-medium transition-colors cursor-pointer"
            >
              Restart Run
            </button>
            <button
              type="button"
              onClick={onReturnToTitle}
              className="w-full min-h-[44px] py-2.5 rounded bg-transparent hover:bg-[#1e1a17] border border-[#3a3128] text-[#b8aa93] text-sm font-medium transition-colors cursor-pointer"
            >
              Return to Title
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (phase === 'gameover' && runSummary) {
    const escaped = runSummary.outcome === 'escaped';
    return (
      <div
        className="fixed inset-0 z-30 flex items-center justify-center bg-[#050608]/86 p-4"
        role="dialog"
        aria-modal="true"
        aria-labelledby="gameover-title"
      >
        <div
          className={`w-full max-w-md bg-[#141110] rounded-md p-7 shadow-[0_28px_70px_rgba(0,0,0,0.9)] border ${
            escaped ? 'border-[#6d8f6e]' : 'border-[#853235]'
          }`}
        >
          <h2
            id="gameover-title"
            className={`font-display text-4xl font-bold mb-1.5 ${
              escaped ? 'text-[#d9e8d3]' : 'text-[#e8b8b3]'
            }`}
          >
            {escaped ? 'Escaped the Manor' : 'Caught by Granny'}
          </h2>
          <p className="text-sm text-[#b4a795] mb-6">
            {escaped
              ? 'You unbarred every lock and slipped out into the cold night alive.'
              : 'One strike in the dark was all she needed. The house reshuffles its secrets.'}
          </p>

          <div className="grid grid-cols-3 gap-3 mb-7">
            <div className="bg-[#0e0c0b] border border-[#3a3129] rounded p-3">
              <div className="text-[11px] uppercase tracking-wider text-[#9c907f]">Locks</div>
              <div className="font-mono-tabular text-xl font-semibold text-[#efe6d6] mt-1">
                {runSummary.locksSolved}/3
              </div>
            </div>
            <div className="bg-[#0e0c0b] border border-[#3a3129] rounded p-3">
              <div className="text-[11px] uppercase tracking-wider text-[#9c907f]">
                {escaped ? 'Clear Time' : 'Survived'}
              </div>
              <div className="font-mono-tabular text-xl font-semibold text-[#efe6d6] mt-1">
                {formatDuration(runSummary.elapsedSeconds)}
              </div>
            </div>
            <div className="bg-[#0e0c0b] border border-[#3a3129] rounded p-3">
              <div className="text-[11px] uppercase tracking-wider text-[#9c907f]">
                {escaped ? 'Stuns' : 'Sanity'}
              </div>
              <div className="font-mono-tabular text-xl font-semibold text-[#efe6d6] mt-1">
                {escaped ? runSummary.stunsLanded : `${runSummary.sanityRemaining}%`}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <button
              type="button"
              data-start="true"
              onClick={onRestart}
              className="flex-1 py-3 rounded bg-[#a62c31] hover:bg-[#be353b] text-[#f7f2e8] text-sm font-semibold tracking-wide transition-colors cursor-pointer"
            >
              {escaped ? 'Play Again' : 'Try Again'}
            </button>
            <button
              type="button"
              onClick={onReturnToTitle}
              className="px-5 py-3 rounded bg-[#1d1816] hover:bg-[#28211e] border border-[#4a3e31] text-[#d4c9b8] text-sm font-medium transition-colors cursor-pointer"
            >
              Title
            </button>
          </div>
        </div>
      </div>
    );
  }

  return null;
}
