import type { ModeName } from "@date-trainer/shared";

type ModeMenuProps = {
  authenticated: boolean;
  guestGuessesRemaining: number;
  onStartMode: (mode: ModeName) => void;
  onOpenMultiplayer: () => void;
  onOpenDaily: () => void;
  onOpenAuth: () => void;
};

function CalendarExample() {
  return (
    <div className="calendar-art" aria-hidden="true">
      <div className="calendar-sheet">
        <div className="calendar-month">November 2026</div>
        <div className="calendar-grid">
          {["M", "T", "W", "T", "F", "S", "S"].map((day, index) => (
            <span className="calendar-weekday" key={index}>{day}</span>
          ))}
          {Array.from({ length: 42 }, (_, index) => {
            const date = index - 5;
            return (
              <span className={date === 26 ? "calendar-selected" : undefined} key={index}>
                {date > 0 && date <= 30 ? date : ""}
              </span>
            );
          })}
        </div>
      </div>
      <span className="calendar-answer"><span>✓</span> Thursday</span>
    </div>
  );
}

export function ModeMenu({
  authenticated,
  guestGuessesRemaining,
  onStartMode,
  onOpenMultiplayer,
  onOpenDaily,
  onOpenAuth,
}: ModeMenuProps) {
  const canPractice = authenticated || guestGuessesRemaining > 0;
  const activities = [
    {
      title: "Daily challenge",
      description: "Play a new set of dates each day.",
      icon: "✦",
      color: "mint",
      action: onOpenDaily,
    },
    {
      title: "Two-minute challenge",
      description: "Find as many weekdays as you can before time runs out.",
      icon: "◷",
      color: "peach",
      action: () => onStartMode("twoMinutes"),
    },
    {
      title: "Multiplayer",
      description: "Create a room or join friends for a live quiz.",
      icon: "⊞",
      color: "lavender",
      action: onOpenMultiplayer,
    },
  ];

  return (
    <div className="practice-menu">
      <section className="practice-hero" aria-labelledby="practice-title">
        <div className="hero-copy">
          <h1 id="practice-title">What day was it?</h1>
          <p>Given a date, find its day of the week. Build your calendar skills one question at a time.</p>
          <button
            className="control-button text-button hero-action"
            type="button"
            onClick={canPractice ? () => onStartMode("unlimited") : onOpenAuth}
          >
            {authenticated ? "Start practice" : canPractice ? "Try unlimited" : "Sign in to continue"}
            <span aria-hidden="true">→</span>
          </button>
          {!authenticated ? (
            <div className="guest-progress">
              <progress max={5} value={guestGuessesRemaining} aria-label="Guest guesses left" />
              <span>{guestGuessesRemaining} of 5 guest guesses left</span>
            </div>
          ) : null}
        </div>
        <CalendarExample />
      </section>
      <section className="activities" aria-labelledby="activities-title">
        <div className="activities-heading">
          <h2 id="activities-title">More ways to play</h2>
          {!authenticated ? <p>Sign in to unlock these modes.</p> : null}
        </div>
        <div className="activity-grid">
          {activities.map(({ title, description, icon, color, action }) => (
            <button
              className="activity-card"
              type="button"
              key={title}
              onClick={authenticated ? action : onOpenAuth}
            >
              <span className={`activity-icon ${color}`} aria-hidden="true">{icon}</span>
              <strong>{title}</strong>
              <span className="activity-description">{description}</span>
              <span className="activity-action">
                {authenticated ? "Open mode" : "Sign in"} <span aria-hidden="true">→</span>
              </span>
            </button>
          ))}
        </div>
      </section>
    </div>
  );
}
