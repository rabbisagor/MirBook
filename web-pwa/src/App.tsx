import { useEffect, useMemo, useState, type FormEvent } from "react";
import {
  onAuthStateChanged,
  signInWithPopup,
  signInWithRedirect,
  signOut,
  type User,
} from "firebase/auth";
import {
  Check,
  Cloud,
  Copy,
  Download,
  Edit3,
  LogIn,
  LogOut,
  Mail,
  Phone,
  Plus,
  Search,
  ShieldCheck,
  Smartphone,
  Trash2,
  UserPlus,
  Users,
  X,
  Zap,
  Building2,
  FileText,
} from "lucide-react";
import { auth, googleProvider, isFirebaseConfigured } from "./firebase";
import {
  addUser,
  deleteUser,
  subscribeToUsers,
  updateUser,
  updateUserRole,
  updateUserStatus,
} from "./repository";
import {
  getInitials,
  USER_ROLES,
  USER_STATUSES,
  validateDraft,
  type DirectoryUser,
  type DirectoryUserDraft,
  type UserRole,
  type UserStatus,
  type ValidationErrors,
} from "./types";

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

const EMPTY_DRAFT: DirectoryUserDraft = {
  fullName: "",
  email: "",
  role: "MEMBER",
  status: "ACTIVE",
  department: "",
  phone: "",
  notes: "",
};

export function App() {
  const [authUser, setAuthUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(!isFirebaseConfigured);
  const [authError, setAuthError] = useState<string | null>(null);
  const [authLoading, setAuthLoading] = useState(false);

  const [users, setUsers] = useState<DirectoryUser[]>([]);
  const [syncError, setSyncError] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [roleFilter, setRoleFilter] = useState<UserRole | null>(null);
  const [statusFilter, setStatusFilter] = useState<UserStatus | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const [formOpen, setFormOpen] = useState(false);
  const [editingUser, setEditingUser] = useState<DirectoryUser | null>(null);
  const [draft, setDraft] = useState<DirectoryUserDraft>(EMPTY_DRAFT);
  const [errors, setErrors] = useState<ValidationErrors>({});
  const [saving, setSaving] = useState(false);

  const [confirmDelete, setConfirmDelete] = useState<DirectoryUser | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [installEvent, setInstallEvent] = useState<BeforeInstallPromptEvent | null>(null);

  useEffect(() => {
    const handler = (e: Event) => {
      e.preventDefault();
      setInstallEvent(e as BeforeInstallPromptEvent);
    };
    window.addEventListener("beforeinstallprompt", handler);
    return () => window.removeEventListener("beforeinstallprompt", handler);
  }, []);

  useEffect(() => {
    if (!auth) {
      setAuthReady(true);
      return;
    }
    return onAuthStateChanged(auth, (user) => {
      setAuthUser(user);
      setAuthReady(true);
    });
  }, []);

  useEffect(() => {
    if (!authUser) {
      setUsers([]);
      setSelectedId(null);
      return;
    }
    setSyncError(null);
    return subscribeToUsers(
      authUser.uid,
      (list) => setUsers(list),
      (msg) => setSyncError(msg)
    );
  }, [authUser]);

  const showToast = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => {
      setToast((prev) => (prev === msg ? null : prev));
    }, 2800);
  };

  const handleInstallClick = async () => {
    if (!installEvent) return;
    await installEvent.prompt();
    const result = await installEvent.userChoice;
    if (result.outcome === "accepted") {
      showToast("Installing UserHub to your device");
    }
    setInstallEvent(null);
  };

  const handleGoogleSignIn = async () => {
    if (!auth) return;
    setAuthError(null);
    setAuthLoading(true);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err: unknown) {
      const code = (err as { code?: string })?.code;
      if (code === "auth/popup-blocked") {
        await signInWithRedirect(auth, googleProvider);
        return;
      }
      if (code !== "auth/popup-closed-by-user") {
        setAuthError((err as Error)?.message || "Google Sign-In failed");
      }
    } finally {
      setAuthLoading(false);
    }
  };

  const handleSignOut = async () => {
    if (!auth) return;
    await signOut(auth);
  };

  const filteredUsers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return users.filter((u) => {
      const matchesQ =
        !q ||
        u.fullName.toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q) ||
        u.department.toLowerCase().includes(q);
      const matchesRole = !roleFilter || u.role === roleFilter;
      const matchesStatus = !statusFilter || u.status === statusFilter;
      return matchesQ && matchesRole && matchesStatus;
    });
  }, [users, searchQuery, roleFilter, statusFilter]);

  const stats = useMemo(
    () => ({
      total: users.length,
      active: users.filter((u) => u.status === "ACTIVE").length,
      invited: users.filter((u) => u.status === "INVITED").length,
      admins: users.filter((u) => u.role === "ADMIN").length,
    }),
    [users]
  );

  const selectedUser = useMemo(
    () => users.find((u) => u.id === selectedId) || null,
    [users, selectedId]
  );

  const openAddForm = () => {
    setEditingUser(null);
    setDraft(EMPTY_DRAFT);
    setErrors({});
    setFormOpen(true);
  };

  const openEditForm = (user: DirectoryUser) => {
    setEditingUser(user);
    setDraft({
      fullName: user.fullName,
      email: user.email,
      role: user.role,
      status: user.status,
      department: user.department,
      phone: user.phone,
      notes: user.notes,
    });
    setErrors({});
    setFormOpen(true);
  };

  const handleSubmitForm = async (e: FormEvent) => {
    e.preventDefault();
    if (!authUser || saving) return;
    const nextErrors = validateDraft(draft);
    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors);
      return;
    }

    setSaving(true);
    try {
      if (editingUser) {
        await updateUser(authUser.uid, editingUser.id, draft);
        showToast("User updated");
      } else {
        await addUser(authUser.uid, draft);
        showToast("User added to directory");
      }
      setFormOpen(false);
    } catch (err: unknown) {
      showToast((err as Error)?.message || "Failed to save user");
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteConfirm = async () => {
    if (!authUser || !confirmDelete) return;
    const target = confirmDelete;
    setConfirmDelete(null);
    try {
      await deleteUser(authUser.uid, target.id);
      if (selectedId === target.id) setSelectedId(null);
      showToast("User removed from directory");
    } catch (err: unknown) {
      showToast((err as Error)?.message || "Failed to remove user");
    }
  };

  if (!authReady) {
    return (
      <div className="auth-shell">
        <p className="muted">Connecting to UserHub…</p>
      </div>
    );
  }

  if (!isFirebaseConfigured) {
    return (
      <div className="auth-shell">
        <div className="card" style={{ maxWidth: 520 }}>
          <h2>Firebase Web Config Required</h2>
          <p className="muted" style={{ lineHeight: 1.6 }}>
            Add your Firebase Web App environment variables in Vercel (see{" "}
            <code>web-pwa/.env.example</code>) and add your Vercel domain under{" "}
            <strong>Firebase Authentication → Authorized domains</strong>.
          </p>
        </div>
      </div>
    );
  }

  if (!authUser) {
    return (
      <div className="auth-shell">
        <div className="auth-grid">
          <div className="card">
            <img src="/hero.jpg" alt="Connected team directory" className="hero-img" />
            <div className="brand-row">
              <div className="brand-icon">
                <UserPlus size={20} />
              </div>
              <div>
                <h2>UserHub</h2>
                <div className="muted" style={{ fontSize: 13 }}>
                  Real-time team &amp; user directory PWA
                </div>
              </div>
            </div>
          </div>

          <div className="card">
            <h1 style={{ fontSize: 26, lineHeight: 1.25 }}>Manage your team in real time</h1>
            <p className="muted" style={{ fontSize: 14, lineHeight: 1.55, marginTop: 10 }}>
              Add members, assign roles, and sync instantly between your Android app and Vercel PWA
              using Google Sign-In and Cloud Firestore.
            </p>

            <div className="feature-list">
              <div className="feature-item">
                <div className="feature-dot">
                  <ShieldCheck size={18} />
                </div>
                <div>
                  <strong style={{ fontSize: 14 }}>Google Identity Security</strong>
                  <div className="muted" style={{ fontSize: 12 }}>
                    Owner-isolated directory gated by Firebase Auth
                  </div>
                </div>
              </div>
              <div className="feature-item">
                <div className="feature-dot">
                  <Zap size={18} />
                </div>
                <div>
                  <strong style={{ fontSize: 14 }}>Instant Android + Web Sync</strong>
                  <div className="muted" style={{ fontSize: 12 }}>
                    Live updates across devices without page reloads
                  </div>
                </div>
              </div>
              <div className="feature-item">
                <div className="feature-dot">
                  <Smartphone size={18} />
                </div>
                <div>
                  <strong style={{ fontSize: 14 }}>Installable Android PWA</strong>
                  <div className="muted" style={{ fontSize: 12 }}>
                    Install directly from Chrome onto any Android home screen
                  </div>
                </div>
              </div>
            </div>

            {authError && (
              <div className="alert-error" style={{ marginBottom: 12 }}>
                {authError}
              </div>
            )}

            <button
              type="button"
              className="btn btn-primary btn-full"
              onClick={handleGoogleSignIn}
              disabled={authLoading}
            >
              <LogIn size={18} />
              {authLoading ? "Signing in…" : "Sign in with Google"}
            </button>

            {installEvent && (
              <button
                type="button"
                className="btn btn-outline btn-full"
                style={{ marginTop: 10 }}
                onClick={handleInstallClick}
              >
                <Download size={18} />
                Install UserHub App
              </button>
            )}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div>
      <header className="topbar">
        <div className="topbar-inner">
          <div style={{ display: "flex", alignItems: "center", gap: 10, minWidth: 0 }}>
            <div className="brand-icon" style={{ width: 36, height: 36 }}>
              <Users size={18} />
            </div>
            <div style={{ minWidth: 0 }}>
              <strong style={{ fontSize: 16, display: "block" }}>UserHub</strong>
              <span
                className="muted"
                style={{
                  fontSize: 12,
                  display: "block",
                  overflow: "hidden",
                  textOverflow: "ellipsis",
                  whiteSpace: "nowrap",
                }}
              >
                {authUser.email}
              </span>
            </div>
          </div>

          <div className="topbar-actions">
            {installEvent && (
              <button type="button" className="install-pill" onClick={handleInstallClick}>
                <Download size={14} />
                Install App
              </button>
            )}
            <span className="sync-pill">
              <Cloud size={14} />
              Live Sync
            </span>
            <button
              type="button"
              className="btn btn-outline"
              style={{ minHeight: 38, padding: "0 12px" }}
              onClick={handleSignOut}
              title="Sign out"
            >
              <LogOut size={16} />
              <span className="desktop-only">Sign out</span>
            </button>
          </div>
        </div>
      </header>

      <main className="workspace">
        <section style={{ display: "flex", flexDirection: "column", gap: 12 }}>
          <div className="stats-row">
            <div className="stat-pill">
              <span className="stat-val">{stats.total}</span>
              <span className="muted">Total</span>
            </div>
            <div className="stat-pill">
              <span className="stat-val">{stats.active}</span>
              <span className="muted">Active</span>
            </div>
            <div className="stat-pill">
              <span className="stat-val">{stats.invited}</span>
              <span className="muted">Invited</span>
            </div>
            <div className="stat-pill">
              <span className="stat-val">{stats.admins}</span>
              <span className="muted">Admins</span>
            </div>
          </div>

          <div className="search-wrap">
            <Search size={18} className="search-icon" />
            <input
              type="search"
              className="input search-input"
              placeholder="Search by name, email, or team…"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
            />
            {searchQuery && (
              <button
                type="button"
                className="clear-btn"
                onClick={() => setSearchQuery("")}
                aria-label="Clear search"
              >
                <X size={16} />
              </button>
            )}
          </div>

          <div className="chips-scroll">
            {USER_STATUSES.map((s) => (
              <button
                key={s.value}
                type="button"
                className={`chip ${statusFilter === s.value ? "active" : ""}`}
                onClick={() => setStatusFilter((prev) => (prev === s.value ? null : s.value))}
              >
                {s.label}
              </button>
            ))}
            {USER_ROLES.map((r) => (
              <button
                key={r.value}
                type="button"
                className={`chip ${roleFilter === r.value ? "active" : ""}`}
                onClick={() => setRoleFilter((prev) => (prev === r.value ? null : r.value))}
              >
                {r.label}
              </button>
            ))}
          </div>

          {syncError && <div className="alert-error">{syncError}</div>}

          {users.length === 0 ? (
            <div className="card" style={{ textAlign: "center" }}>
              <img
                src="/hero.jpg"
                alt="Empty directory"
                className="hero-img"
                style={{ height: 150, marginBottom: 14 }}
              />
              <h3>Your directory is empty</h3>
              <p className="muted" style={{ fontSize: 14, margin: "8px 0 16px" }}>
                Add your first team member to sync across your Android app and Vercel PWA in real
                time.
              </p>
              <button type="button" className="btn btn-primary" onClick={openAddForm}>
                <Plus size={18} />
                Add First User
              </button>
            </div>
          ) : filteredUsers.length === 0 ? (
            <div className="card" style={{ textAlign: "center" }}>
              <h3>No matching users</h3>
              <p className="muted" style={{ fontSize: 13, margin: "8px 0 14px" }}>
                Try adjusting your search or filter chips.
              </p>
              <button
                type="button"
                className="btn btn-outline"
                onClick={() => {
                  setSearchQuery("");
                  setRoleFilter(null);
                  setStatusFilter(null);
                }}
              >
                Reset Filters
              </button>
            </div>
          ) : (
            <div className="user-list">
              {filteredUsers.map((user) => (
                <button
                  key={user.id}
                  type="button"
                  className={`user-card ${selectedId === user.id ? "selected" : ""}`}
                  onClick={() => setSelectedId(user.id)}
                >
                  <div className="avatar">
                    {getInitials(user.fullName)}
                    <span className={`status-dot ${user.status}`} />
                  </div>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div
                      style={{
                        fontWeight: 600,
                        fontSize: 15,
                        overflow: "hidden",
                        textOverflow: "ellipsis",
                        whiteSpace: "nowrap",
                      }}
                    >
                      {user.fullName}
                    </div>
                    <div
                      className="muted"
                      style={{
                        fontSize: 13,
                        overflow: "hidden",
                        textOverflow: "ellipsis",
                        whiteSpace: "nowrap",
                      }}
                    >
                      {user.email}
                    </div>
                    {user.department && (
                      <div style={{ fontSize: 12, color: "var(--primary)", marginTop: 2 }}>
                        {user.department}
                      </div>
                    )}
                  </div>
                  <div
                    style={{
                      display: "flex",
                      flexDirection: "column",
                      alignItems: "flex-end",
                      gap: 5,
                    }}
                  >
                    <span className={`badge badge-role-${user.role}`}>
                      {USER_ROLES.find((r) => r.value === user.role)?.label}
                    </span>
                    <span className={`badge badge-status-${user.status}`}>
                      {USER_STATUSES.find((s) => s.value === user.status)?.label}
                    </span>
                  </div>
                </button>
              ))}
            </div>
          )}
        </section>

        <aside className="desktop-only detail-pane">
          <div className="card">
            {selectedUser ? (
              <UserDetailPanel
                user={selectedUser}
                onCopyEmail={() => {
                  navigator.clipboard.writeText(selectedUser.email);
                  showToast("Email copied");
                }}
                onChangeStatus={async (status) => {
                  await updateUserStatus(authUser.uid, selectedUser.id, status);
                  showToast(`Status updated to ${status}`);
                }}
                onChangeRole={async (role) => {
                  await updateUserRole(authUser.uid, selectedUser.id, role);
                  showToast(`Role changed to ${role}`);
                }}
                onEdit={() => openEditForm(selectedUser)}
                onDelete={() => setConfirmDelete(selectedUser)}
              />
            ) : (
              <div style={{ textAlign: "center", padding: "48px 16px" }}>
                <Users size={36} className="muted" />
                <h3 style={{ marginTop: 12 }}>Select a user to inspect</h3>
                <p className="muted" style={{ fontSize: 13 }}>
                  Click any user on the left to manage roles, status, and contact details.
                </p>
              </div>
            )}
          </div>
        </aside>
      </main>

      <button type="button" className="fab" onClick={openAddForm}>
        <Plus size={20} />
        Add User
      </button>

      {selectedUser && (
        <div className="mobile-only">
          <div className="modal-backdrop" onClick={() => setSelectedId(null)}>
            <div className="modal-sheet" onClick={(e) => e.stopPropagation()}>
              <div style={{ display: "flex", justifyContent: "flex-end", marginBottom: 4 }}>
                <button
                  type="button"
                  className="btn btn-outline"
                  style={{ minHeight: 36, padding: "0 10px" }}
                  onClick={() => setSelectedId(null)}
                >
                  <X size={16} />
                </button>
              </div>
              <UserDetailPanel
                user={selectedUser}
                onCopyEmail={() => {
                  navigator.clipboard.writeText(selectedUser.email);
                  showToast("Email copied");
                }}
                onChangeStatus={async (status) => {
                  await updateUserStatus(authUser.uid, selectedUser.id, status);
                  showToast(`Status updated to ${status}`);
                }}
                onChangeRole={async (role) => {
                  await updateUserRole(authUser.uid, selectedUser.id, role);
                  showToast(`Role changed to ${role}`);
                }}
                onEdit={() => openEditForm(selectedUser)}
                onDelete={() => setConfirmDelete(selectedUser)}
              />
            </div>
          </div>
        </div>
      )}

      {formOpen && (
        <div className="modal-backdrop" onClick={() => !saving && setFormOpen(false)}>
          <div className="modal-sheet" onClick={(e) => e.stopPropagation()}>
            <h2 style={{ marginBottom: 14 }}>{editingUser ? "Edit User" : "Add User"}</h2>
            <form onSubmit={handleSubmitForm} style={{ display: "flex", flexDirection: "column", gap: 12 }}>
              <div className="field">
                <label className="field-label">Full Name *</label>
                <input
                  className="input"
                  value={draft.fullName}
                  onChange={(e) => setDraft({ ...draft, fullName: e.target.value })}
                  placeholder="Nadia Rahman"
                />
                {errors.fullName && <span className="field-error">{errors.fullName}</span>}
              </div>

              <div className="field">
                <label className="field-label">Email Address *</label>
                <input
                  type="email"
                  className="input"
                  value={draft.email}
                  onChange={(e) => setDraft({ ...draft, email: e.target.value })}
                  placeholder="nadia@userhub.dev"
                />
                {errors.email && <span className="field-error">{errors.email}</span>}
              </div>

              <div className="field">
                <label className="field-label">Role</label>
                <div className="chips-scroll">
                  {USER_ROLES.map((r) => (
                    <button
                      key={r.value}
                      type="button"
                      className={`chip ${draft.role === r.value ? "active" : ""}`}
                      onClick={() => setDraft({ ...draft, role: r.value })}
                    >
                      {r.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="field">
                <label className="field-label">Status</label>
                <div className="chips-scroll">
                  {USER_STATUSES.map((s) => (
                    <button
                      key={s.value}
                      type="button"
                      className={`chip ${draft.status === s.value ? "active" : ""}`}
                      onClick={() => setDraft({ ...draft, status: s.value })}
                    >
                      {s.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="field">
                <label className="field-label">Department / Team</label>
                <input
                  className="input"
                  value={draft.department}
                  onChange={(e) => setDraft({ ...draft, department: e.target.value })}
                  placeholder="Product Design"
                />
                {errors.department && <span className="field-error">{errors.department}</span>}
              </div>

              <div className="field">
                <label className="field-label">Phone Number</label>
                <input
                  type="tel"
                  className="input"
                  value={draft.phone}
                  onChange={(e) => setDraft({ ...draft, phone: e.target.value })}
                  placeholder="+1 555-0142"
                />
                {errors.phone && <span className="field-error">{errors.phone}</span>}
              </div>

              <div className="field">
                <label className="field-label">Notes</label>
                <textarea
                  className="input"
                  rows={2}
                  value={draft.notes}
                  onChange={(e) => setDraft({ ...draft, notes: e.target.value })}
                  placeholder="Team notes…"
                />
                {errors.notes && <span className="field-error">{errors.notes}</span>}
              </div>

              <div style={{ display: "flex", justifyContent: "flex-end", gap: 10, marginTop: 6 }}>
                <button
                  type="button"
                  className="btn btn-outline"
                  disabled={saving}
                  onClick={() => setFormOpen(false)}
                >
                  Cancel
                </button>
                <button type="submit" className="btn btn-primary" disabled={saving}>
                  {saving ? "Saving…" : editingUser ? "Save Changes" : "Create User"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {confirmDelete && (
        <div className="modal-backdrop" onClick={() => setConfirmDelete(null)}>
          <div className="modal-sheet" style={{ maxWidth: 420 }} onClick={(e) => e.stopPropagation()}>
            <h3>Remove {confirmDelete.fullName}?</h3>
            <p className="muted" style={{ fontSize: 14, lineHeight: 1.5 }}>
              This will permanently remove {confirmDelete.email} from your live Firestore directory.
            </p>
            <div style={{ display: "flex", justifyContent: "flex-end", gap: 10, marginTop: 16 }}>
              <button type="button" className="btn btn-outline" onClick={() => setConfirmDelete(null)}>
                Cancel
              </button>
              <button type="button" className="btn btn-danger" onClick={handleDeleteConfirm}>
                Remove
              </button>
            </div>
          </div>
        </div>
      )}

      {toast && <div className="toast">{toast}</div>}
    </div>
  );
}

function UserDetailPanel({
  user,
  onCopyEmail,
  onChangeStatus,
  onChangeRole,
  onEdit,
  onDelete,
}: {
  user: DirectoryUser;
  onCopyEmail: () => void;
  onChangeStatus: (status: UserStatus) => void;
  onChangeRole: (role: UserRole) => void;
  onEdit: () => void;
  onDelete: () => void;
}) {
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
        <div className="avatar lg">
          {getInitials(user.fullName)}
          <span className={`status-dot ${user.status}`} />
        </div>
        <div style={{ minWidth: 0 }}>
          <h2 style={{ fontSize: 20 }}>{user.fullName}</h2>
          <div style={{ display: "flex", gap: 6, marginTop: 6 }}>
            <span className={`badge badge-role-${user.role}`}>
              {USER_ROLES.find((r) => r.value === user.role)?.label}
            </span>
            <span className={`badge badge-status-${user.status}`}>
              {USER_STATUSES.find((s) => s.value === user.status)?.label}
            </span>
          </div>
        </div>
      </div>

      <div style={{ display: "flex", flexDirection: "column", gap: 10, borderTop: "1px solid var(--border)", paddingTop: 14 }}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 10, minWidth: 0 }}>
            <Mail size={16} className="muted" />
            <span style={{ fontSize: 14, overflow: "hidden", textOverflow: "ellipsis" }}>{user.email}</span>
          </div>
          <button
            type="button"
            className="btn btn-outline"
            style={{ minHeight: 36, padding: "0 10px" }}
            onClick={onCopyEmail}
            title="Copy email"
          >
            <Copy size={14} />
          </button>
        </div>

        {user.department && (
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <Building2 size={16} className="muted" />
            <span style={{ fontSize: 14 }}>{user.department}</span>
          </div>
        )}
        {user.phone && (
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <Phone size={16} className="muted" />
            <span style={{ fontSize: 14 }}>{user.phone}</span>
          </div>
        )}
        {user.notes && (
          <div style={{ display: "flex", alignItems: "flex-start", gap: 10 }}>
            <FileText size={16} className="muted" style={{ marginTop: 2 }} />
            <span style={{ fontSize: 14 }}>{user.notes}</span>
          </div>
        )}
      </div>

      <div>
        <div className="field-label" style={{ marginBottom: 6 }}>Quick Status</div>
        <div className="chips-scroll">
          {USER_STATUSES.map((s) => (
            <button
              key={s.value}
              type="button"
              className={`chip ${user.status === s.value ? "active" : ""}`}
              onClick={() => user.status !== s.value && onChangeStatus(s.value)}
            >
              {user.status === s.value && <Check size={14} />}
              {s.label}
            </button>
          ))}
        </div>
      </div>

      <div>
        <div className="field-label" style={{ marginBottom: 6 }}>Workspace Role</div>
        <div className="chips-scroll">
          {USER_ROLES.map((r) => (
            <button
              key={r.value}
              type="button"
              className={`chip ${user.role === r.value ? "active" : ""}`}
              onClick={() => user.role !== r.value && onChangeRole(r.value)}
            >
              {user.role === r.value && <Check size={14} />}
              {r.label}
            </button>
          ))}
        </div>
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10, paddingTop: 4 }}>
        <button type="button" className="btn btn-danger-outline" onClick={onDelete}>
          <Trash2 size={16} />
          Remove
        </button>
        <button type="button" className="btn btn-primary" onClick={onEdit}>
          <Edit3 size={16} />
          Edit Details
        </button>
      </div>
    </div>
  );
}
