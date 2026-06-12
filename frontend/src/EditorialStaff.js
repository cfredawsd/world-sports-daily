/* Editorial Staff Command Center
 * ============================================================================
 * Single-shared-account auth screen + Command Center hub + dashboards.
 * Auth token lives in sessionStorage (cleared on tab close / logout).
 * Newspaper convention used throughout: editions, desks, beats, bureaus.
 * Public site users never see any of this — guarded by /api/editor/* auth.
 */

import { useCallback, useEffect, useMemo, useState } from "react";
import axios from "axios";

const BACKEND_URL = process.env.REACT_APP_BACKEND_URL;
const API = `${BACKEND_URL}/api`;
const TOKEN_KEY = "wsd_editor_token";

/* ─── token helpers ───────────────────────────────────────────────────── */
export const getEditorToken = () => {
  try { return sessionStorage.getItem(TOKEN_KEY); } catch { return null; }
};
const setToken = (t) => { try { sessionStorage.setItem(TOKEN_KEY, t); } catch { /* noop */ } };
const clearToken = () => { try { sessionStorage.removeItem(TOKEN_KEY); } catch { /* noop */ } };
const authHeaders = () => {
  const t = getEditorToken();
  return t ? { Authorization: `Bearer ${t}` } : {};
};

/* ─── LOGIN SCREEN ────────────────────────────────────────────────────── */
export function EditorLoginView({ onBack, onSignedIn }) {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const submit = async (e) => {
    e.preventDefault();
    setLoading(true);
    setError("");
    try {
      const r = await axios.post(`${API}/editor/login`, { username, password });
      setToken(r.data.token);
      onSignedIn();
    } catch (err) {
      const d = err.response?.data?.detail;
      setError(typeof d === "string" ? d : "Sign-in failed. Try again.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="editor-shell" data-testid="editor-login-view">
      <button className="editor-back" onClick={onBack} data-testid="editor-back">← Back to the front page</button>
      <div className="editor-login-card">
        <div className="editor-login-eyebrow">Editorial Staff</div>
        <h1 className="editor-login-title">Newsroom Sign-In</h1>
        <p className="editor-login-sub">Restricted to editorial staff only. All actions are logged.</p>
        <form onSubmit={submit} className="editor-login-form" data-testid="editor-login-form">
          <label>
            <span>Username</span>
            <input
              type="text"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              autoComplete="username"
              data-testid="editor-username"
              required
            />
          </label>
          <label>
            <span>Password</span>
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoComplete="current-password"
              data-testid="editor-password"
              required
            />
          </label>
          {error && <div className="editor-login-error" data-testid="editor-login-error">{error}</div>}
          <button type="submit" className="editor-login-btn" disabled={loading} data-testid="editor-login-submit">
            {loading ? "Signing in…" : "Sign in to the desk"}
          </button>
        </form>
      </div>
    </div>
  );
}

/* ─── COMMAND CENTER HUB ──────────────────────────────────────────────── */
export function CommandCenterView({ username, onBack, onLogout, onOpen }) {
  const modules = [
    { id: "sources", title: "Master Source Dashboard", status: "ready",
      desc: "All RSS feeds. Add, edit, enable, disable, live-preview before saving.",
      eyebrow: "Wire Desk" },
    { id: "articles", title: "Articles Inbox", status: "next",
      desc: "Pin, hide, archive or hero an individual headline. Per-sport filters.",
      eyebrow: "Copy Desk" },
    { id: "templates", title: "Templates Library", status: "next",
      desc: "9 page-layout blueprints. Sections pick a template; AI fills the zones.",
      eyebrow: "Page Design" },
    { id: "pages", title: "Pages Manager", status: "next",
      desc: "Sections → front page + sub-pages (results, standings, calendars).",
      eyebrow: "Bureau Chiefs" },
    { id: "events", title: "Featured Events", status: "next",
      desc: "Edit the GTWS / UTMB / IRONMAN / TdF event panels live.",
      eyebrow: "Special Sections" },
    { id: "adpartners", title: "AdPartner Inbox", status: "next",
      desc: "Read submitted AdPartner applications, mark as contacted.",
      eyebrow: "Sales Desk" },
  ];
  return (
    <div className="editor-shell" data-testid="command-center-view">
      <div className="cc-topbar">
        <button className="editor-back" onClick={onBack} data-testid="cc-back">← Back to the front page</button>
        <div className="cc-user">
          Signed in as <strong>{username || "Editorial Staff"}</strong>
          <button className="cc-logout" onClick={onLogout} data-testid="cc-logout">Sign out</button>
        </div>
      </div>
      <header className="cc-header">
        <div className="cc-eyebrow">The Newsroom — Command Center</div>
        <h1 className="cc-title">Editorial Staff Dashboard</h1>
        <p className="cc-sub">From here you steer the river of headlines. Pick a desk to begin.</p>
      </header>
      <div className="cc-grid">
        {modules.map((m) => (
          <button
            key={m.id}
            type="button"
            className={`cc-card cc-card-${m.status}`}
            onClick={() => m.status === "ready" && onOpen(m.id)}
            disabled={m.status !== "ready"}
            data-testid={`cc-card-${m.id}`}
          >
            <div className="cc-card-eyebrow">{m.eyebrow}</div>
            <div className="cc-card-title">{m.title}</div>
            <div className="cc-card-desc">{m.desc}</div>
            <div className="cc-card-status">
              {m.status === "ready" ? "Open desk →" : "Next session"}
            </div>
          </button>
        ))}
      </div>
    </div>
  );
}

/* ─── MASTER SOURCE DASHBOARD ─────────────────────────────────────────── */
export function SourcesDashboardView({ onBack, onLogout, username, categories }) {
  const [items, setItems] = useState([]);
  const [stats, setStats] = useState(null);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState({ enabled: "all", category: "all", q: "" });
  const [showAdd, setShowAdd] = useState(false);
  const [editing, setEditing] = useState(null); // source being edited
  const [testResult, setTestResult] = useState(null);
  const [toast, setToast] = useState("");

  const showToast = (m) => { setToast(m); setTimeout(() => setToast(""), 2500); };

  const reload = useCallback(async () => {
    setLoading(true);
    try {
      const params = {};
      if (filter.enabled !== "all") params.enabled = filter.enabled;
      if (filter.category !== "all") params.category = filter.category;
      if (filter.q) params.q = filter.q;
      const [list, st] = await Promise.all([
        axios.get(`${API}/editor/sources`, { headers: authHeaders(), params }),
        axios.get(`${API}/editor/sources/stats`, { headers: authHeaders() }),
      ]);
      setItems(list.data);
      setStats(st.data);
    } catch (e) {
      showToast("Failed to load sources.");
    } finally {
      setLoading(false);
    }
  }, [filter]);

  useEffect(() => { reload(); }, [reload]);

  const toggleOne = async (id) => {
    try {
      await axios.post(`${API}/editor/sources/${id}/toggle`, {}, { headers: authHeaders() });
      reload();
      showToast("Updated.");
    } catch { showToast("Toggle failed."); }
  };
  const deleteOne = async (id, name) => {
    if (!window.confirm(`Delete feed "${name}"? This cannot be undone (you can re-add later).`)) return;
    try {
      await axios.delete(`${API}/editor/sources/${id}`, { headers: authHeaders() });
      reload();
      showToast("Deleted.");
    } catch { showToast("Delete failed."); }
  };
  const testOne = async (id) => {
    setTestResult({ id, loading: true });
    try {
      const r = await axios.post(`${API}/editor/sources/${id}/test`, {}, { headers: authHeaders() });
      setTestResult({ id, ...r.data });
    } catch { setTestResult({ id, ok: false, status: "Test failed", items: [] }); }
  };

  return (
    <div className="editor-shell" data-testid="sources-dashboard-view">
      <div className="cc-topbar">
        <button className="editor-back" onClick={onBack} data-testid="src-back-to-cc">← Command Center</button>
        <div className="cc-user">
          Signed in as <strong>{username || "Editorial Staff"}</strong>
          <button className="cc-logout" onClick={onLogout} data-testid="src-logout">Sign out</button>
        </div>
      </div>
      <header className="cc-header">
        <div className="cc-eyebrow">Wire Desk · 24/7</div>
        <h1 className="cc-title">Master Source Dashboard</h1>
        {stats && (
          <p className="cc-sub">
            <strong>{stats.total}</strong> feeds configured ·
            {" "}<strong>{stats.enabled}</strong> enabled ·
            {" "}{stats.by_type.direct} direct ·
            {" "}{stats.by_type.google_news} Google News ·
            {" "}{stats.by_type.catchall} catch-all
          </p>
        )}
      </header>

      <div className="src-controls">
        <input
          type="search"
          placeholder="Search by name…"
          value={filter.q}
          onChange={(e) => setFilter((f) => ({ ...f, q: e.target.value }))}
          data-testid="src-search"
        />
        <select value={filter.category} onChange={(e) => setFilter((f) => ({ ...f, category: e.target.value }))} data-testid="src-filter-category">
          <option value="all">All sports</option>
          {(categories || []).map((c) => <option key={c} value={c}>{c}</option>)}
        </select>
        <select value={filter.enabled} onChange={(e) => setFilter((f) => ({ ...f, enabled: e.target.value }))} data-testid="src-filter-enabled">
          <option value="all">Enabled + disabled</option>
          <option value="true">Enabled only</option>
          <option value="false">Disabled only</option>
        </select>
        <button className="src-add-btn" onClick={() => setShowAdd(true)} data-testid="src-add-new">+ Add new source</button>
      </div>

      {loading ? (
        <div className="src-empty">Loading the wire…</div>
      ) : items.length === 0 ? (
        <div className="src-empty">No feeds match. Try widening the filter.</div>
      ) : (
        <table className="src-table" data-testid="src-table">
          <thead>
            <tr>
              <th>On</th>
              <th>Type</th>
              <th>Name</th>
              <th>Sport</th>
              <th>Tag</th>
              <th>Last fetch</th>
              <th>Items</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            {items.map((s) => (
              <tr key={s.id} className={s.enabled ? "" : "src-row-off"} data-testid={`src-row-${s.id}`}>
                <td>
                  <button
                    onClick={() => toggleOne(s.id)}
                    className={`src-toggle ${s.enabled ? "on" : "off"}`}
                    title={s.enabled ? "Click to disable" : "Click to enable"}
                    data-testid={`src-toggle-${s.id}`}
                  >{s.enabled ? "ON" : "OFF"}</button>
                </td>
                <td><span className={`src-type-pill src-type-${s.type}`}>{
                  s.type === "google_news" ? "Google News" : s.type === "catchall" ? "Catch-all" : "Direct"
                }</span></td>
                <td className="src-name"><div>{s.name}</div><div className="src-url">{s.url}</div></td>
                <td>{s.category}</td>
                <td>{s.tag}</td>
                <td className="src-time">{s.last_fetched_at ? new Date(s.last_fetched_at).toLocaleString() : "—"}</td>
                <td className={s.last_count > 0 ? "src-ok" : s.last_count === 0 ? "src-warn" : ""}>
                  {s.last_count == null ? "—" : s.last_count}
                </td>
                <td className="src-actions">
                  <button onClick={() => testOne(s.id)} data-testid={`src-test-${s.id}`}>Test</button>
                  <button onClick={() => setEditing(s)} data-testid={`src-edit-${s.id}`}>Edit</button>
                  <button className="src-danger" onClick={() => deleteOne(s.id, s.name)} data-testid={`src-delete-${s.id}`}>Delete</button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}

      {testResult && (
        <TestPreviewModal result={testResult} onClose={() => setTestResult(null)} />
      )}

      {showAdd && (
        <AddSourceModal
          categories={categories}
          onClose={() => setShowAdd(false)}
          onCreated={() => { setShowAdd(false); reload(); showToast("Feed added."); }}
        />
      )}

      {editing && (
        <EditSourceModal
          source={editing}
          categories={categories}
          onClose={() => setEditing(null)}
          onSaved={() => { setEditing(null); reload(); showToast("Feed updated."); }}
        />
      )}

      {toast && <div className="src-toast" data-testid="src-toast">{toast}</div>}
    </div>
  );
}

/* ─── ADD SOURCE MODAL (with Google News query builder + live preview) ── */
function AddSourceModal({ categories, onClose, onCreated }) {
  const [tab, setTab] = useState("direct"); // 'direct' | 'google'
  const [form, setForm] = useState({ name: "", url: "", category: "soccer", tag: "", notes: "" });
  const [gnQuery, setGnQuery] = useState("");
  const [preview, setPreview] = useState(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");

  const buildGoogleQuery = async () => {
    if (!gnQuery.trim()) return;
    setBusy(true); setErr("");
    try {
      const r = await axios.post(`${API}/editor/sources/google-news-query`,
        { query: gnQuery.trim() },
        { headers: authHeaders() });
      setForm((f) => ({ ...f, url: r.data.url, name: f.name || `Google News · ${gnQuery.trim()}` }));
      setPreview(r.data.preview);
    } catch (e) {
      setErr("Google News query failed. Try a simpler phrase.");
    } finally { setBusy(false); }
  };

  const previewDirect = async () => {
    if (!form.url.trim()) return;
    setBusy(true); setErr(""); setPreview(null);
    try {
      const r = await axios.post(`${API}/editor/sources/preview`,
        { url: form.url.trim() },
        { headers: authHeaders() });
      setPreview(r.data);
    } catch (e) {
      setErr("Preview failed. Is the URL a valid RSS feed?");
    } finally { setBusy(false); }
  };

  const save = async () => {
    if (!form.name || !form.url || !form.tag) { setErr("Name, URL and tag are required."); return; }
    setBusy(true); setErr("");
    try {
      await axios.post(`${API}/editor/sources`, form, { headers: authHeaders() });
      onCreated();
    } catch (e) {
      const d = e.response?.data?.detail;
      setErr(typeof d === "string" ? d : "Save failed.");
    } finally { setBusy(false); }
  };

  return (
    <div className="src-modal-backdrop" onClick={onClose} data-testid="add-source-modal">
      <div className="src-modal" onClick={(e) => e.stopPropagation()}>
        <div className="src-modal-head">
          <h2>Add new source</h2>
          <button onClick={onClose} className="src-modal-close" data-testid="add-modal-close">✕</button>
        </div>

        <div className="src-tabs">
          <button className={tab === "direct" ? "active" : ""} onClick={() => setTab("direct")} data-testid="add-tab-direct">Direct RSS URL</button>
          <button className={tab === "google" ? "active" : ""} onClick={() => setTab("google")} data-testid="add-tab-google">Google News query</button>
        </div>

        {tab === "google" ? (
          <div className="src-form-row">
            <label>
              <span>Search phrase</span>
              <input
                type="text"
                value={gnQuery}
                onChange={(e) => setGnQuery(e.target.value)}
                placeholder="e.g. Tour de France stage, IPL cricket, MLB scores"
                data-testid="gn-query-input"
              />
            </label>
            <button type="button" onClick={buildGoogleQuery} disabled={busy || !gnQuery.trim()} data-testid="gn-build-btn">
              {busy ? "Building…" : "Build & preview"}
            </button>
          </div>
        ) : (
          <div className="src-form-row">
            <label>
              <span>RSS feed URL</span>
              <input
                type="url"
                value={form.url}
                onChange={(e) => setForm((f) => ({ ...f, url: e.target.value }))}
                placeholder="https://example.com/rss/sports.xml"
                data-testid="add-direct-url"
              />
            </label>
            <button type="button" onClick={previewDirect} disabled={busy || !form.url} data-testid="add-direct-preview">
              {busy ? "Fetching…" : "Preview"}
            </button>
          </div>
        )}

        {preview && (
          <div className={`src-preview-box ${preview.ok ? "ok" : "bad"}`} data-testid="add-preview-box">
            <div className="src-preview-status">{preview.ok ? "✓" : "✗"} {preview.status}</div>
            <ul>
              {preview.items.map((it, i) => (
                <li key={i}><strong>{it.title}</strong> {it.publisher ? `· ${it.publisher}` : ""}</li>
              ))}
            </ul>
          </div>
        )}

        <div className="src-form-grid">
          <label>
            <span>Display name</span>
            <input value={form.name} onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))} placeholder="e.g. ESPN Tennis" data-testid="add-name" />
          </label>
          <label>
            <span>Sport</span>
            <select value={form.category} onChange={(e) => setForm((f) => ({ ...f, category: e.target.value }))} data-testid="add-category">
              {(categories || []).map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
          </label>
          <label>
            <span>Tag (short chip text)</span>
            <input value={form.tag} onChange={(e) => setForm((f) => ({ ...f, tag: e.target.value }))} placeholder="e.g. ATP, NFL, IPL" data-testid="add-tag" />
          </label>
          <label className="src-form-wide">
            <span>URL (auto-filled from Google query)</span>
            <input value={form.url} onChange={(e) => setForm((f) => ({ ...f, url: e.target.value }))} data-testid="add-url-field" />
          </label>
          <label className="src-form-wide">
            <span>Notes (optional, editor-only)</span>
            <textarea value={form.notes || ""} onChange={(e) => setForm((f) => ({ ...f, notes: e.target.value }))} data-testid="add-notes" />
          </label>
        </div>

        {err && <div className="src-form-error" data-testid="add-error">{err}</div>}

        <div className="src-modal-foot">
          <button onClick={onClose} className="src-btn-ghost">Cancel</button>
          <button onClick={save} disabled={busy} className="src-btn-primary" data-testid="add-save">
            {busy ? "Saving…" : "Save source"}
          </button>
        </div>
      </div>
    </div>
  );
}

/* ─── EDIT SOURCE MODAL ───────────────────────────────────────────────── */
function EditSourceModal({ source, categories, onClose, onSaved }) {
  const [form, setForm] = useState({
    name: source.name, url: source.url, category: source.category,
    tag: source.tag, enabled: source.enabled, notes: source.notes || "",
  });
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");

  const save = async () => {
    setBusy(true); setErr("");
    try {
      await axios.patch(`${API}/editor/sources/${source.id}`, form, { headers: authHeaders() });
      onSaved();
    } catch (e) {
      const d = e.response?.data?.detail;
      setErr(typeof d === "string" ? d : "Save failed.");
    } finally { setBusy(false); }
  };

  return (
    <div className="src-modal-backdrop" onClick={onClose} data-testid="edit-source-modal">
      <div className="src-modal" onClick={(e) => e.stopPropagation()}>
        <div className="src-modal-head">
          <h2>Edit feed</h2>
          <button onClick={onClose} className="src-modal-close" data-testid="edit-modal-close">✕</button>
        </div>
        <div className="src-form-grid">
          <label>
            <span>Display name</span>
            <input value={form.name} onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))} data-testid="edit-name" />
          </label>
          <label>
            <span>Sport</span>
            <select value={form.category} onChange={(e) => setForm((f) => ({ ...f, category: e.target.value }))} data-testid="edit-category">
              {(categories || []).map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
          </label>
          <label>
            <span>Tag</span>
            <input value={form.tag} onChange={(e) => setForm((f) => ({ ...f, tag: e.target.value }))} data-testid="edit-tag" />
          </label>
          <label>
            <span>Enabled?</span>
            <select value={form.enabled ? "yes" : "no"} onChange={(e) => setForm((f) => ({ ...f, enabled: e.target.value === "yes" }))} data-testid="edit-enabled">
              <option value="yes">Yes — fetching</option>
              <option value="no">No — paused</option>
            </select>
          </label>
          <label className="src-form-wide">
            <span>URL</span>
            <input value={form.url} onChange={(e) => setForm((f) => ({ ...f, url: e.target.value }))} data-testid="edit-url" />
          </label>
          <label className="src-form-wide">
            <span>Notes</span>
            <textarea value={form.notes || ""} onChange={(e) => setForm((f) => ({ ...f, notes: e.target.value }))} data-testid="edit-notes" />
          </label>
        </div>
        {err && <div className="src-form-error" data-testid="edit-error">{err}</div>}
        <div className="src-modal-foot">
          <button onClick={onClose} className="src-btn-ghost">Cancel</button>
          <button onClick={save} disabled={busy} className="src-btn-primary" data-testid="edit-save">
            {busy ? "Saving…" : "Save changes"}
          </button>
        </div>
      </div>
    </div>
  );
}

/* ─── TEST PREVIEW MODAL (inline test of an existing source) ─────────── */
function TestPreviewModal({ result, onClose }) {
  return (
    <div className="src-modal-backdrop" onClick={onClose} data-testid="test-preview-modal">
      <div className="src-modal src-modal-narrow" onClick={(e) => e.stopPropagation()}>
        <div className="src-modal-head">
          <h2>Live test</h2>
          <button onClick={onClose} className="src-modal-close" data-testid="test-close">✕</button>
        </div>
        {result.loading ? (
          <div className="src-preview-box">Fetching feed…</div>
        ) : (
          <div className={`src-preview-box ${result.ok ? "ok" : "bad"}`}>
            <div className="src-preview-status">{result.ok ? "✓" : "✗"} {result.status}</div>
            <ul>
              {(result.items || []).map((it, i) => (
                <li key={i}>
                  <strong>{it.title}</strong>
                  {it.publisher ? ` · ${it.publisher}` : ""}
                  {it.link && <div className="src-preview-link"><a href={it.link} target="_blank" rel="noopener noreferrer">{it.link}</a></div>}
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </div>
  );
}
