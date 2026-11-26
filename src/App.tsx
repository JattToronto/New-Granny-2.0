import { useEffect, useRef, useState } from 'react';
import { HudOverlay } from './components/HudOverlay';
import { SafePuzzleModal } from './components/SafePuzzleModal';
import { SettingsModal } from './components/SettingsModal';
import { StatusModals } from './components/StatusModals';
import { TitleScreen } from './components/TitleScreen';
import { ManorEngine } from './engine/ManorEngine';
import type { HudSnapshot } from './game/types';

function detectTouchOrNarrowViewport(): boolean {
  if (typeof window === 'undefined') return false;
  const coarse = window.matchMedia?.('(pointer: coarse)')?.matches ?? false;
  return coarse || window.innerWidth < 900;
}

export default function App() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<ManorEngine | null>(null);
  const [hud, setHud] = useState<HudSnapshot | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [isTouchViewport, setIsTouchViewport] = useState<boolean>(detectTouchOrNarrowViewport);
  const [minimapOpen, setMinimapOpen] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.innerWidth >= 1024 : true
  );

  useEffect(() => {
    const updateViewport = () => {
      setIsTouchViewport(detectTouchOrNarrowViewport());
    };
    window.addEventListener('resize', updateViewport);
    return () => window.removeEventListener('resize', updateViewport);
  }, []);

  useEffect(() => {
    const onTabMap = (e: KeyboardEvent) => {
      if (e.code === 'Tab' && hud?.phase === 'playing' && !hud.safeModalOpen && !settingsOpen) {
        e.preventDefault();
        setMinimapOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onTabMap);
    return () => window.removeEventListener('keydown', onTabMap);
  }, [hud?.phase, hud?.safeModalOpen, settingsOpen]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const engine = new ManorEngine(container, (snapshot) => {
      setHud(snapshot);
    });
    engineRef.current = engine;

    // Support ?autostart=1 for automated testing and quick restarts
    const params = new URLSearchParams(window.location.search);
    if (params.get('autostart') === '1') {
      engine.startNewGame();
    }

    return () => {
      engine.dispose();
      engineRef.current = null;
    };
  }, []);

  const showTouchControls = hud
    ? hud.settings.controlMode === 'touch'
      ? true
      : hud.settings.controlMode === 'pc'
      ? false
      : isTouchViewport
    : isTouchViewport;

  const openSettings = () => {
    if (hud?.phase === 'playing') {
      document.exitPointerLock?.();
    }
    setSettingsOpen(true);
  };

  return (
    <main className="relative w-screen h-[100dvh] overflow-hidden bg-[#090a0d]">
      {/* Isolated WebGL canvas container — never re-rendered by HUD state changes */}
      <div
        ref={mountRef}
        className="fixed inset-0 w-full h-full"
        aria-label="Blackwood Manor 3D viewport"
      />

      {hud && hud.phase === 'title' && (
        <TitleScreen
          onStart={() => engineRef.current?.startNewGame()}
          muted={hud.muted}
          onToggleMute={() => engineRef.current?.toggleMute()}
          onOpenSettings={openSettings}
          isTouchDevice={isTouchViewport}
        />
      )}

      {hud && hud.phase === 'playing' && (
        <HudOverlay
          hud={hud}
          showTouchControls={showTouchControls}
          minimapOpen={minimapOpen}
          onToggleMinimap={() => setMinimapOpen((prev) => !prev)}
          onOpenSettings={openSettings}
          onSelectSlot={(idx) => engineRef.current?.selectSlot(idx)}
          onToggleMute={() => engineRef.current?.toggleMute()}
          onPause={() => engineRef.current?.pauseGame()}
          onRestart={() => engineRef.current?.startNewGame()}
          onVirtualMove={(sx, fz, sprint) => engineRef.current?.setVirtualMove(sx, fz, sprint)}
          onTouchLook={(dx, dy) => engineRef.current?.applyTouchLook(dx, dy)}
          onInteract={() => engineRef.current?.triggerInteract()}
          onToggleCrouch={() => engineRef.current?.triggerToggleCrouch()}
          onToggleFlashlight={() => engineRef.current?.triggerToggleFlashlight()}
          onDrop={() => engineRef.current?.triggerDrop()}
          onReload={() => engineRef.current?.triggerReload()}
          onFire={() => engineRef.current?.triggerFire()}
        />
      )}

      {hud && hud.phase === 'playing' && hud.safeModalOpen && (
        <SafePuzzleModal
          codeDiscovered={hud.puzzles.codeDiscovered}
          discoveredCode={hud.puzzles.safeCode}
          onSubmit={(code) =>
            engineRef.current?.submitSafeCode(code) ?? { ok: false, message: 'Engine unavailable.' }
          }
          onClose={() => engineRef.current?.closeSafeModal()}
          onKeyClick={() => engineRef.current?.playUiClick()}
        />
      )}

      {hud && (hud.phase === 'paused' || hud.phase === 'gameover') && (
        <StatusModals
          phase={hud.phase}
          runSummary={hud.runSummary}
          onResume={() => engineRef.current?.resumeGame()}
          onRestart={() => engineRef.current?.startNewGame()}
          onReturnToTitle={() => engineRef.current?.returnToTitle()}
          onOpenSettings={openSettings}
        />
      )}

      {hud && settingsOpen && (
        <SettingsModal
          settings={hud.settings}
          muted={hud.muted}
          onUpdateSettings={(patch) => engineRef.current?.updateSettings(patch)}
          onToggleMute={() => engineRef.current?.toggleMute()}
          onClose={() => setSettingsOpen(false)}
        />
      )}
    </main>
  );
}
