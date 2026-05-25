import type { ModeName } from "@date-trainer/shared";

type ModeMenuProps = {
  onStartMode: (mode: ModeName) => void;
  onOpenMultiplayer: () => void;
};

export function ModeMenu({ onStartMode, onOpenMultiplayer }: ModeMenuProps) {
  return (
    <div className="menu" id="menu">
      <button
        className="mode-button"
        type="button"
        data-mode="unlimited"
        aria-label="Unlimited guesses"
        onClick={() => onStartMode("unlimited")}
      >
        <span aria-hidden="true">∞</span>
      </button>
      <button
        className="mode-button"
        type="button"
        data-mode="twoMinutes"
        aria-label="Two minute challenge"
        onClick={() => onStartMode("twoMinutes")}
      >
        <span aria-hidden="true">⏳</span>
      </button>
      <button
        className="mode-button"
        type="button"
        aria-label="Multiplayer"
        onClick={onOpenMultiplayer}
      >
        <span aria-hidden="true">👥</span>
      </button>
    </div>
  );
}
