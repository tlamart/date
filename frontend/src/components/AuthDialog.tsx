import { useState, type FormEvent } from "react";

export type AuthUser = { id: string; username: string; email: string; role: "user" | "admin" };

type AuthDialogProps = {
  required: boolean;
  onAuthenticated: (user: AuthUser) => void;
  onClose: () => void;
};

export function AuthDialog({ required, onAuthenticated, onClose }: AuthDialogProps) {
  const [registering, setRegistering] = useState(false);
  const [username, setUsername] = useState("");
  const [email, setEmail] = useState("");
  const [login, setLogin] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      const response = await fetch(registering ? "/api/auth/register" : "/api/auth/login", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(registering ? { username, email, password } : { login, password }),
      });
      const result = (await response.json()) as { user?: AuthUser; error?: string };
      if (!response.ok || !result.user) {
        setError(result.error ?? "Authentication failed.");
        return;
      }
      onAuthenticated(result.user);
    } catch {
      setError("The authentication service is unavailable.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="modal-backdrop" role="presentation">
      <section className="auth-dialog" role="dialog" aria-modal="true" aria-labelledby="auth-title">
        <h2 id="auth-title">{registering ? "Create an account" : "Sign in"}</h2>
        {required ? <p>Sign in to keep playing and unlock every mode.</p> : null}
        <form onSubmit={submit}>
          {registering ? (
            <>
              <label>Username<input autoComplete="username" value={username} onChange={(event) => setUsername(event.target.value)} required /></label>
              <label>Email<input type="email" autoComplete="email" value={email} onChange={(event) => setEmail(event.target.value)} required /></label>
            </>
          ) : (
            <label>Username or email<input autoComplete="username" value={login} onChange={(event) => setLogin(event.target.value)} required /></label>
          )}
          <label>Password<input type="password" minLength={12} maxLength={128} autoComplete={registering ? "new-password" : "current-password"} value={password} onChange={(event) => setPassword(event.target.value)} required /></label>
          {error ? <p className="result error">{error}</p> : null}
          <button className="control-button text-button" disabled={busy} type="submit">{busy ? "Please wait…" : registering ? "Register" : "Sign in"}</button>
        </form>
        <button className="link-button" type="button" onClick={() => setRegistering((value) => !value)}>
          {registering ? "Already have an account?" : "Need an account?"}
        </button>
        {!required ? <button className="link-button" type="button" onClick={onClose}>Close</button> : null}
      </section>
    </div>
  );
}
