import { useEffect, useState } from 'react';

interface SafePuzzleModalProps {
  codeDiscovered: boolean;
  discoveredCode: string;
  onSubmit: (code: string) => { ok: boolean; message: string };
  onClose: () => void;
  onKeyClick: () => void;
}

export function SafePuzzleModal({
  codeDiscovered,
  discoveredCode,
  onSubmit,
  onClose,
  onKeyClick,
}: SafePuzzleModalProps) {
  const [digits, setDigits] = useState('');
  const [feedback, setFeedback] = useState<string | null>(null);

  const pressDigit = (d: string) => {
    onKeyClick();
    setFeedback(null);
    setDigits((prev) => (prev.length < 3 ? prev + d : prev));
  };

  const handleUnlock = () => {
    if (digits.length < 3) {
      setFeedback('Enter all 3 digits.');
      return;
    }
    const res = onSubmit(digits);
    if (!res.ok) {
      setFeedback(res.message);
      setDigits('');
    }
  };

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key >= '1' && e.key <= '9') {
        pressDigit(e.key);
      } else if (e.key === 'Backspace') {
        setDigits((prev) => prev.slice(0, -1));
      } else if (e.key === 'Enter') {
        e.preventDefault();
        handleUnlock();
      } else if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  return (
    <div
      className="fixed inset-0 z-30 flex items-center justify-center bg-[#06070a]/78 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="safe-modal-title"
    >
      <div className="w-full max-w-sm bg-[#161311] border border-[#6e583b] rounded-md p-6 shadow-[0_24px_60px_rgba(0,0,0,0.85)]">
        <div className="flex items-start justify-between gap-4 mb-4">
          <div>
            <h2 id="safe-modal-title" className="font-display text-2xl font-bold text-[#efe6d6]">
              Study Wall Safe
            </h2>
            <p className="text-xs text-[#a99c8a] mt-1">
              {codeDiscovered
                ? `Cipher Note code: ${discoveredCode}`
                : 'Find the Cipher Note hidden in the manor to learn the 3-digit code.'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close safe keypad"
            className="w-8 h-8 rounded border border-[#4a3e31] text-[#c7bba8] hover:border-[#c59a45] hover:text-[#f5efe3] flex items-center justify-center cursor-pointer"
          >
            ✕
          </button>
        </div>

        {/* 3-Digit Brass Combination Display */}
        <div className="grid grid-cols-3 gap-3 mb-4">
          {[0, 1, 2].map((idx) => (
            <div
              key={idx}
              className="h-14 rounded bg-[#0c0a09] border border-[#594732] flex items-center justify-center font-mono-tabular text-2xl font-semibold text-[#e6c274]"
            >
              {digits[idx] ?? '–'}
            </div>
          ))}
        </div>

        {feedback && (
          <p className="text-xs text-[#df7474] mb-3 text-center" role="alert">
            {feedback}
          </p>
        )}

        {/* Keypad 1-9 */}
        <div className="grid grid-cols-3 gap-2 mb-4">
          {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((d) => (
            <button
              key={d}
              type="button"
              onClick={() => pressDigit(d)}
              className="h-11 rounded bg-[#221c17] hover:bg-[#2f261e] active:bg-[#3a2f24] border border-[#4d3f2f] text-[#eee5d5] font-mono-tabular text-base font-medium transition-colors cursor-pointer"
            >
              {d}
            </button>
          ))}
        </div>

        <div className="grid grid-cols-2 gap-2.5">
          <button
            type="button"
            onClick={() => {
              onKeyClick();
              setDigits('');
              setFeedback(null);
            }}
            className="py-2.5 rounded border border-[#4c4034] bg-[#1a1614] hover:bg-[#251f1c] text-xs font-medium text-[#cfc4b2] transition-colors cursor-pointer"
          >
            Clear
          </button>
          <button
            type="button"
            onClick={handleUnlock}
            className="py-2.5 rounded bg-[#a62c31] hover:bg-[#be353b] text-xs font-semibold tracking-wide text-[#f7f2e8] transition-colors cursor-pointer"
          >
            Unlock Safe
          </button>
        </div>
      </div>
    </div>
  );
}
