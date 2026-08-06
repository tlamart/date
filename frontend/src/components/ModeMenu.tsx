import type { ModeName } from "@date-trainer/shared";

type ModeMenuProps = {
  authenticated: boolean;
  admin: boolean;
  guestGuessesRemaining: number;
  onStartMode: (mode: ModeName) => void;
  onOpenMultiplayer: () => void;
  onOpenDaily: () => void;
  onOpenAuth: () => void;
  onLogout: () => void;
  onOpenAdmin: () => void;
};

export function ModeMenu({ authenticated, admin, guestGuessesRemaining, onStartMode, onOpenMultiplayer, onOpenDaily, onOpenAuth, onLogout, onOpenAdmin }: ModeMenuProps) {
  if (!authenticated) {
    return <div className="guest-card"><h1>Train your calendar skills</h1><p>Try unlimited mode for free. You have {guestGuessesRemaining} of 5 guest guesses remaining.</p><div className="guest-actions"><button className="control-button text-button" onClick={() => onStartMode("unlimited")}>Try unlimited</button><button className="control-button text-button secondary" onClick={onOpenAuth}>Sign in</button></div></div>;
  }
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
      {authenticated ? (
        <>
          <button className="mode-button" type="button" data-mode="twoMinutes" aria-label="Two minute challenge" onClick={() => onStartMode("twoMinutes")}><span aria-hidden="true">⏳</span></button>
          <button className="mode-button" type="button" aria-label="Multiplayer" onClick={onOpenMultiplayer}><span aria-hidden="true">👥</span></button>
          <button className="mode-button" type="button" aria-label="Daily challenge" onClick={onOpenDaily}><span aria-hidden="true">🏆</span></button>
        </>
      ) : null}
      <button className="account-button" type="button" onClick={authenticated ? onLogout : onOpenAuth}>{authenticated ? "Sign out" : "Sign in"}</button>
      {admin ? <button className="account-button" type="button" onClick={onOpenAdmin}>Admin</button> : null}
    </div>
  );
}
