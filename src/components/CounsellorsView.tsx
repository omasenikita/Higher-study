import { useMemo, useState, type FormEvent } from 'react';
import { Check, Edit2, Plus, Search, ShieldCheck, X } from 'lucide-react';
import { SUPPORTED_LANGUAGES } from '../data/catalog';
import {
  adminCreateAdminAccount,
  adminCreateCounsellor,
  adminToggleAdminStatus,
  adminUpdateCounsellor,
} from '../lib/dataService';
import type {
  AccountStatus,
  AdminAccountRecord,
  CounsellorRecord,
  LanguageCode,
  VoiceSessionRecord,
} from '../types/domain';

interface CounsellorsViewProps {
  counsellors: CounsellorRecord[];
  admins: AdminAccountRecord[];
  sessions: VoiceSessionRecord[];
  currentAdminUid: string;
  onRefresh: () => Promise<void>;
  onOpenReport: (session: VoiceSessionRecord) => void;
}

export function CounsellorsView({
  counsellors,
  admins,
  sessions,
  currentAdminUid,
  onRefresh,
  onOpenReport,
}: CounsellorsViewProps) {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | AccountStatus>('all');
  const [showAddForm, setShowAddForm] = useState(false);
  const [showAdminModal, setShowAdminModal] = useState(false);
  const [editing, setEditing] = useState<CounsellorRecord | null>(null);
  const [selectedCounsellor, setSelectedCounsellor] = useState<CounsellorRecord | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  // Add/Edit Counsellor fields
  const [displayName, setDisplayName] = useState('');
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [phone, setPhone] = useState('');
  const [department, setDepartment] = useState('Admissions');
  const [langs, setLangs] = useState<LanguageCode[]>(['en', 'hi']);

  // Create Admin fields
  const [adminName, setAdminName] = useState('');
  const [adminUsername, setAdminUsername] = useState('');
  const [adminEmail, setAdminEmail] = useState('');
  const [adminPassword, setAdminPassword] = useState('');

  const pendingCount = useMemo(
    () => counsellors.filter((c) => c.status === 'pending').length,
    [counsellors]
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return counsellors.filter((c) => {
      if (statusFilter !== 'all' && c.status !== statusFilter) return false;
      if (!q) return true;
      return (
        c.displayName.toLowerCase().includes(q) ||
        c.email.toLowerCase().includes(q) ||
        c.username.toLowerCase().includes(q) ||
        c.counsellorCode.toLowerCase().includes(q)
      );
    });
  }, [counsellors, search, statusFilter]);

  const openCreate = () => {
    setEditing(null);
    setDisplayName('');
    setUsername('');
    setEmail('');
    setPassword('');
    setPhone('');
    setDepartment('Admissions');
    setLangs(['en', 'hi']);
    setNotice(null);
    setShowAddForm(true);
  };

  const openEdit = (c: CounsellorRecord) => {
    setEditing(c);
    setDisplayName(c.displayName);
    setUsername(c.username || '');
    setEmail(c.email);
    setPassword('');
    setPhone(c.phone);
    setDepartment(c.department);
    setLangs(c.assignedLanguages.length ? c.assignedLanguages : ['en']);
    setNotice(null);
    setShowAddForm(true);
  };

  const toggleLang = (code: LanguageCode) => {
    setLangs((prev) =>
      prev.includes(code) ? prev.filter((x) => x !== code) : [...prev, code]
    );
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setNotice(null);
    try {
      if (editing) {
        await adminUpdateCounsellor(editing.id, {
          displayName,
          username,
          email,
          phone,
          department,
          assignedLanguages: langs.length ? langs : ['en'],
        });
        setNotice(`Updated ${displayName}.`);
      } else {
        const result = await adminCreateCounsellor({
          displayName,
          username,
          email,
          password,
          phone,
          department,
          assignedLanguages: langs.length ? langs : ['en'],
        });
        setNotice(result.authNote || `Added counsellor ${result.record.displayName}.`);
      }
      await onRefresh();
      setShowAddForm(false);
    } catch (err) {
      setNotice(err instanceof Error ? err.message : 'Could not save counsellor.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleCreateAdmin = async (e: FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setNotice(null);
    try {
      await adminCreateAdminAccount({
        displayName: adminName,
        username: adminUsername,
        email: adminEmail,
        password: adminPassword,
      });
      setNotice(`Admin account created for ${adminName.trim()} (${adminEmail.trim()}).`);
      setAdminName('');
      setAdminUsername('');
      setAdminEmail('');
      setAdminPassword('');
      setShowAdminModal(false);
      await onRefresh();
    } catch (err) {
      setNotice(err instanceof Error ? err.message : 'Could not create Admin account.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleStatusAction = async (c: CounsellorRecord, nextStatus: AccountStatus) => {
    await adminUpdateCounsellor(c.id, { status: nextStatus });
    setNotice(
      nextStatus === 'active'
        ? `Approved / activated ${c.displayName}.`
        : `Deactivated ${c.displayName}.`
    );
    await onRefresh();
  };

  const handleToggleAdmin = async (adm: AdminAccountRecord) => {
    if (adm.uid === currentAdminUid) return;
    const next = adm.status === 'active' ? 'inactive' : 'active';
    await adminToggleAdminStatus(adm.uid, next);
    await onRefresh();
  };

  const selectedSessions = useMemo(() => {
    if (!selectedCounsellor) return [];
    return sessions.filter(
      (s) =>
        s.counsellorUid === selectedCounsellor.uid ||
        s.counsellorCode === selectedCounsellor.counsellorCode
    );
  }, [selectedCounsellor, sessions]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-ink">
            Users &amp; Counsellor Management
          </h1>
          <p className="mt-1 text-sm text-ink-muted">
            Manage registered Admins and Counsellors, approve new accounts, and inspect call activity.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => {
              setNotice(null);
              setShowAdminModal(true);
            }}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-hs-navy bg-surface border border-line hover:bg-surface-muted rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <ShieldCheck className="w-4 h-4 text-hs-primary" aria-hidden="true" />
            <span>Create Admin</span>
          </button>
          <button
            type="button"
            onClick={openCreate}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-hs-primary hover:bg-hs-primary-hover rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plus className="w-4 h-4" aria-hidden="true" />
            <span>Add Counsellor</span>
          </button>
        </div>
      </div>

      {notice && (
        <div className="p-3.5 rounded-lg bg-hs-tint border border-hs-tint-border text-hs-primary text-xs flex items-center justify-between gap-3">
          <span>{notice}</span>
          <button
            type="button"
            onClick={() => setNotice(null)}
            className="underline font-medium cursor-pointer shrink-0"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Search & Status Filter */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="relative flex-1 min-w-[240px] max-w-md">
          <Search
            className="w-4 h-4 text-ink-muted absolute left-3 top-1/2 -translate-y-1/2"
            aria-hidden="true"
          />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search counsellors by name, username, email, or ID..."
            className="w-full rounded-lg border border-line bg-surface-muted pl-10 pr-3 py-2 text-sm text-ink focus:border-hs-primary focus:bg-white focus:outline-none"
          />
        </div>

        <div className="flex items-center gap-1 p-1 bg-surface-muted border border-line rounded-lg">
          {(['all', 'pending', 'active', 'inactive'] as const).map((status) => (
            <button
              key={status}
              type="button"
              onClick={() => setStatusFilter(status)}
              className={`px-3 py-1.5 text-xs font-medium capitalize rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                statusFilter === status
                  ? 'bg-surface text-ink shadow-sm'
                  : 'text-ink-muted hover:text-ink'
              }`}
            >
              {status === 'pending' && pendingCount > 0 ? `Pending (${pendingCount})` : status}
            </button>
          ))}
        </div>
      </div>

      {/* Counsellors Table */}
      <section className="bg-surface border border-line rounded-xl overflow-hidden">
        <div className="px-6 py-3.5 border-b border-line flex items-center justify-between">
          <h2 className="text-sm font-semibold text-ink">
            Registered Counsellors ({counsellors.length})
          </h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-surface-muted text-xs font-semibold text-ink-muted border-b border-line">
              <tr>
                <th className="py-3 px-6">Counsellor</th>
                <th className="py-3 px-4">Username</th>
                <th className="py-3 px-4">Email</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4 text-right">Sessions</th>
                <th className="py-3 px-4 text-right">Avg Score</th>
                <th className="py-3 px-6 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-10 text-center text-sm text-ink-muted">
                    No counsellors match your search.
                  </td>
                </tr>
              ) : (
                filtered.map((c) => (
                  <tr key={c.id} className="hover:bg-surface-muted/60">
                    <td className="py-3.5 px-6">
                      <button
                        type="button"
                        onClick={() => setSelectedCounsellor(c)}
                        className="text-left cursor-pointer"
                      >
                        <p className="font-semibold text-ink hover:text-hs-primary">
                          {c.displayName}
                        </p>
                        <p className="text-xs text-ink-muted font-mono">{c.counsellorCode}</p>
                      </button>
                    </td>
                    <td className="py-3.5 px-4 font-mono text-xs text-ink-muted">
                      {c.username || '—'}
                    </td>
                    <td className="py-3.5 px-4 text-ink">{c.email}</td>
                    <td className="py-3.5 px-4">
                      <span
                        className={`text-xs font-semibold capitalize ${
                          c.status === 'active'
                            ? 'text-[#047857]'
                            : c.status === 'pending'
                            ? 'text-[#B45309]'
                            : 'text-[#B91C1C]'
                        }`}
                      >
                        {c.status}
                      </span>
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono tabular-nums text-ink-muted">
                      {c.totalSessions}
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono tabular-nums font-semibold text-ink">
                      {Math.round(c.averageScore)} / 100
                    </td>
                    <td className="py-3.5 px-6 text-right">
                      <div className="inline-flex items-center gap-2">
                        {c.status === 'pending' && (
                          <button
                            type="button"
                            onClick={() => handleStatusAction(c, 'active')}
                            className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold text-white bg-[#047857] hover:bg-[#065F46] rounded cursor-pointer whitespace-nowrap"
                          >
                            <Check className="w-3 h-3" aria-hidden="true" />
                            <span>Approve</span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => openEdit(c)}
                          aria-label={`Edit ${c.displayName}`}
                          className="p-1.5 text-ink-muted hover:text-ink hover:bg-surface-muted rounded cursor-pointer"
                        >
                          <Edit2 className="w-3.5 h-3.5" aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            handleStatusAction(c, c.status === 'active' ? 'inactive' : 'active')
                          }
                          className="text-xs font-semibold text-hs-primary hover:underline whitespace-nowrap cursor-pointer"
                        >
                          {c.status === 'active' ? 'Deactivate' : 'Activate'}
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Authorised Admin Accounts Table */}
      <section className="bg-surface border border-line rounded-xl overflow-hidden">
        <div className="px-6 py-3.5 border-b border-line flex items-center justify-between">
          <h2 className="text-sm font-semibold text-ink">
            Authorised Admin Accounts ({admins.length})
          </h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-surface-muted text-xs font-semibold text-ink-muted border-b border-line">
              <tr>
                <th className="py-3 px-6">Admin Name</th>
                <th className="py-3 px-4">Username</th>
                <th className="py-3 px-4">Email</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-6 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {admins.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-6 text-center text-sm text-ink-muted">
                    No admin records found.
                  </td>
                </tr>
              ) : (
                admins.map((adm) => (
                  <tr key={adm.uid}>
                    <td className="py-3 px-6 font-semibold text-ink">{adm.displayName}</td>
                    <td className="py-3 px-4 font-mono text-xs text-ink-muted">
                      {adm.username || '—'}
                    </td>
                    <td className="py-3 px-4 text-ink">{adm.email}</td>
                    <td className="py-3 px-4">
                      <span
                        className={`text-xs font-semibold capitalize ${
                          adm.status === 'active' ? 'text-[#047857]' : 'text-[#B91C1C]'
                        }`}
                      >
                        {adm.status}
                      </span>
                    </td>
                    <td className="py-3 px-6 text-right">
                      {adm.uid === currentAdminUid ? (
                        <span className="text-xs text-ink-muted">Current Admin</span>
                      ) : (
                        <button
                          type="button"
                          onClick={() => handleToggleAdmin(adm)}
                          className="text-xs font-semibold text-hs-primary hover:underline cursor-pointer"
                        >
                          {adm.status === 'active' ? 'Deactivate' : 'Activate'}
                        </button>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Individual Counsellor Drill-down */}
      {selectedCounsellor && (
        <section className="bg-surface border border-line rounded-xl p-6 space-y-4">
          <div className="flex items-start justify-between gap-4">
            <div>
              <p className="text-xs text-ink-muted font-mono">
                {selectedCounsellor.counsellorCode} · {selectedCounsellor.email}
              </p>
              <h2 className="text-lg font-semibold text-ink">
                {selectedCounsellor.displayName} — Session History
              </h2>
            </div>
            <button
              type="button"
              onClick={() => setSelectedCounsellor(null)}
              aria-label="Close counsellor history"
              className="p-1.5 text-ink-muted hover:text-ink rounded cursor-pointer"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
          {selectedSessions.length === 0 ? (
            <p className="text-sm text-ink-muted">No voice sessions logged for this counsellor yet.</p>
          ) : (
            <div className="divide-y divide-line">
              {selectedSessions.map((s) => (
                <div key={s.id} className="py-3 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <p className="text-sm font-medium text-ink">
                      {s.courseName} · {s.languageLabel}
                    </p>
                    <p className="text-xs text-ink-muted font-mono">
                      {s.sessionCode} · {new Date(s.createdAtMs).toLocaleDateString()} ·{' '}
                      {s.reportStatus}
                    </p>
                  </div>
                  <div className="flex items-center gap-4">
                    <span className="font-mono tabular-nums text-sm font-semibold text-ink">
                      {s.status === 'evaluated' ? `${s.totalScore} / 100` : '—'}
                    </span>
                    {s.status === 'evaluated' && (
                      <button
                        type="button"
                        onClick={() => onOpenReport(s)}
                        className="text-xs font-semibold text-hs-primary hover:underline cursor-pointer"
                      >
                        Open Report
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {/* Add / Edit Counsellor Modal */}
      {showAddForm && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 bg-hs-navy/60 flex items-center justify-center p-4"
        >
          <form
            onSubmit={handleSubmit}
            className="bg-surface border border-line rounded-xl w-full max-w-lg p-6 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-semibold text-ink">
                {editing ? 'Edit Counsellor' : 'Add New Counsellor'}
              </h2>
              <button
                type="button"
                onClick={() => setShowAddForm(false)}
                className="p-1.5 text-ink-muted hover:text-ink cursor-pointer"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-ink mb-1">Full Name</label>
                <input
                  required
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  className="w-full rounded-lg border border-line bg-surface-muted px-3 py-2 text-sm text-ink"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-ink mb-1">Username</label>
                <input
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="e.g. priya_hs"
                  className="w-full rounded-lg border border-line bg-surface-muted px-3 py-2 text-sm text-ink"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-ink mb-1">Email</label>
                <input
                  required
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full rounded-lg border border-line bg-surface-muted px-3 py-2 text-sm text-ink"
                />
              </div>
              {!editing && (
                <div>
                  <label className="block text-xs font-semibold text-ink mb-1">
                    Initial Password (optional)
                  </label>
                  <input
                    type="password"
                    minLength={6}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Min 6 characters"
                    className="w-full rounded-lg border border-line bg-surface-muted px-3 py-2 text-sm text-ink"
                  />
                </div>
              )}
              <div>
                <label className="block text-xs font-semibold text-ink mb-1">Phone</label>
                <input
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  className="w-full rounded-lg border border-line bg-surface-muted px-3 py-2 text-sm text-ink"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-ink mb-1">Department</label>
                <input
                  value={department}
                  onChange={(e) => setDepartment(e.target.value)}
                  className="w-full rounded-lg border border-line bg-surface-muted px-3 py-2 text-sm text-ink"
                />
              </div>
            </div>

            <div>
              <span className="block text-xs font-semibold text-ink mb-1.5">
                Assigned Languages
              </span>
              <div className="flex flex-wrap gap-2">
                {SUPPORTED_LANGUAGES.map((l) => {
                  const active = langs.includes(l.code);
                  return (
                    <button
                      key={l.code}
                      type="button"
                      onClick={() => toggleLang(l.code)}
                      className={`px-2.5 py-1 text-xs rounded-md border transition-colors cursor-pointer ${
                        active
                          ? 'bg-hs-tint border-hs-primary text-hs-primary font-semibold'
                          : 'bg-surface border-line text-ink-muted'
                      }`}
                    >
                      {l.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="pt-2 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowAddForm(false)}
                className="px-4 py-2 text-xs font-semibold text-ink-muted bg-surface-muted rounded-lg cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="px-5 py-2 text-xs font-semibold text-white bg-hs-primary hover:bg-hs-primary-hover rounded-lg cursor-pointer disabled:opacity-50"
              >
                {submitting ? 'Saving...' : editing ? 'Save Changes' : 'Create Counsellor'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Create Admin Account Modal */}
      {showAdminModal && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 bg-hs-navy/60 flex items-center justify-center p-4"
        >
          <form
            onSubmit={handleCreateAdmin}
            className="bg-surface border border-line rounded-xl w-full max-w-md p-6 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-semibold text-ink">Create Admin Account</h2>
              <button
                type="button"
                onClick={() => setShowAdminModal(false)}
                className="p-1.5 text-ink-muted hover:text-ink cursor-pointer"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>
            <p className="text-xs text-ink-muted leading-relaxed">
              Only authorised Admins can create new Admin accounts. They will need to verify their
              email address before first sign-in.
            </p>
            <div className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-ink mb-1">Full Name</label>
                <input
                  required
                  value={adminName}
                  onChange={(e) => setAdminName(e.target.value)}
                  className="w-full rounded-lg border border-line bg-surface-muted px-3 py-2 text-sm text-ink"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-ink mb-1">Username</label>
                <input
                  required
                  value={adminUsername}
                  onChange={(e) => setAdminUsername(e.target.value)}
                  placeholder="e.g. admin_rohit"
                  className="w-full rounded-lg border border-line bg-surface-muted px-3 py-2 text-sm text-ink"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-ink mb-1">Email Address</label>
                <input
                  required
                  type="email"
                  value={adminEmail}
                  onChange={(e) => setAdminEmail(e.target.value)}
                  className="w-full rounded-lg border border-line bg-surface-muted px-3 py-2 text-sm text-ink"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-ink mb-1">Password</label>
                <input
                  required
                  type="password"
                  minLength={6}
                  value={adminPassword}
                  onChange={(e) => setAdminPassword(e.target.value)}
                  placeholder="Min 6 characters"
                  className="w-full rounded-lg border border-line bg-surface-muted px-3 py-2 text-sm text-ink"
                />
              </div>
            </div>
            <div className="pt-2 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowAdminModal(false)}
                className="px-4 py-2 text-xs font-semibold text-ink-muted bg-surface-muted rounded-lg cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="px-5 py-2 text-xs font-semibold text-white bg-hs-primary hover:bg-hs-primary-hover rounded-lg cursor-pointer disabled:opacity-50"
              >
                {submitting ? 'Creating...' : 'Create Admin'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
