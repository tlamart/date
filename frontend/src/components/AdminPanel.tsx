import { useEffect, useState, type FormEvent } from "react";

type ManagedUser = { id: string; username: string; email: string; role: "user" | "admin"; deletedAt: string | null; createdAt: string };

export function AdminPanel({ onHome }: { onHome: () => void }) {
  const [users, setUsers] = useState<ManagedUser[]>([]);
  const [query, setQuery] = useState("");
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [username, setUsername] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [passwordTarget, setPasswordTarget] = useState<ManagedUser | null>(null);
  const [replacementPassword, setReplacementPassword] = useState("");
  const [questionCount, setQuestionCount] = useState(10);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  async function api(path: string, init?: RequestInit) {
    const response = await fetch(path, init);
    const body = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(body.error ?? "Admin request failed.");
    return body;
  }

  async function loadUsers(cursor?: string, append = false) {
    const params = new URLSearchParams({ query, limit: "25" });
    if (cursor) params.set("cursor", cursor);
    const body = await api(`/api/admin/users?${params}`);
    setUsers((current) => append ? [...current, ...body.users] : body.users);
    setNextCursor(body.nextCursor);
  }

  useEffect(() => {
    Promise.all([loadUsers(), api("/api/admin/settings/daily").then((body) => setQuestionCount(body.questionCount))])
      .catch((caught) => setError(String(caught.message ?? caught)));
  }, []);

  async function createUser(event: FormEvent) {
    event.preventDefault(); setError(""); setMessage("");
    try {
      await api("/api/admin/users", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ username, email, password }) });
      setUsername(""); setEmail(""); setPassword(""); setMessage("User created."); await loadUsers();
    } catch (caught) { setError(String((caught as Error).message)); }
  }

  async function deleteUser(user: ManagedUser) {
    if (!window.confirm(`Disable ${user.username} and revoke all sessions?`)) return;
    try { await api(`/api/admin/users/${user.id}`, { method: "DELETE" }); setMessage("User disabled."); await loadUsers(); }
    catch (caught) { setError(String((caught as Error).message)); }
  }

  async function changePassword(event: FormEvent) {
    event.preventDefault();
    if (!passwordTarget) return;
    try { await api(`/api/admin/users/${passwordTarget.id}/password`, { method: "PUT", headers: { "content-type": "application/json" }, body: JSON.stringify({ password: replacementPassword }) }); setMessage("Password changed and sessions revoked."); setPasswordTarget(null); setReplacementPassword(""); }
    catch (caught) { setError(String((caught as Error).message)); }
  }

  async function saveDailyCount() {
    if (!window.confirm("Reset today’s challenge? All current attempts and leaderboard results will be permanently erased.")) return;
    try {
      const body = await api("/api/admin/settings/daily", { method: "PUT", headers: { "content-type": "application/json" }, body: JSON.stringify({ questionCount, resetToday: true }) });
      setMessage(body.reset ? `Daily challenge reset; ${body.invalidatedAttempts} attempt(s) removed.` : "Daily count unchanged.");
    } catch (caught) { setError(String((caught as Error).message)); }
  }

  return <div className="admin-panel">
    <div className="end-controls"><button className="control-button icon-button" type="button" aria-label="Home" onClick={onHome}>🏠</button></div>
    <h2>Administration</h2>
    {message ? <p className="result success">{message}</p> : null}{error ? <p className="result error">{error}</p> : null}
    <section className="admin-section"><h3>Daily challenge</h3><div className="admin-inline"><input aria-label="Daily date count" type="number" min="1" max="20" value={questionCount} onChange={(event) => setQuestionCount(Number(event.target.value))} /><button className="control-button text-button" onClick={saveDailyCount}>Save and reset today</button></div></section>
    <section className="admin-section"><h3>Create user</h3><form className="admin-form" onSubmit={createUser}><input placeholder="Username" value={username} onChange={(event) => setUsername(event.target.value)} required /><input type="email" placeholder="Email" value={email} onChange={(event) => setEmail(event.target.value)} required /><input type="password" minLength={12} maxLength={128} placeholder="Password" value={password} onChange={(event) => setPassword(event.target.value)} required /><button className="control-button text-button">Create</button></form></section>
    <section className="admin-section"><h3>Users</h3><form className="admin-inline" onSubmit={(event) => { event.preventDefault(); loadUsers().catch((caught) => setError(String(caught.message))); }}><input placeholder="Search username or email" value={query} onChange={(event) => setQuery(event.target.value)} /><button className="control-button text-button">Search</button></form>{passwordTarget ? <form className="admin-password-form" onSubmit={changePassword}><strong>New permanent password for {passwordTarget.username}</strong><input type="password" minLength={12} maxLength={128} autoComplete="new-password" value={replacementPassword} onChange={(event) => setReplacementPassword(event.target.value)} required autoFocus /><div><button className="control-button text-button">Save password</button><button className="link-button" type="button" onClick={() => { setPasswordTarget(null); setReplacementPassword(""); }}>Cancel</button></div></form> : null}<div className="admin-users">{users.map((user) => <div className="admin-user" key={user.id}><div><strong>{user.username}</strong><small>{user.email} · {user.role}{user.deletedAt ? " · disabled" : ""}</small></div><div>{user.deletedAt ? null : <button className="link-button" onClick={() => { setPasswordTarget(user); setReplacementPassword(""); }}>Password</button>}{user.role === "user" && !user.deletedAt ? <button className="link-button danger" onClick={() => deleteUser(user)}>Delete</button> : null}</div></div>)}</div>{nextCursor ? <button className="link-button" onClick={() => loadUsers(nextCursor, true)}>Load more</button> : null}</section>
  </div>;
}
