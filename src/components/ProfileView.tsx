import { useState, type FormEvent } from 'react';
import { AlertCircle, CheckCircle2, UserCheck } from 'lucide-react';
import { SUPPORTED_LANGUAGES } from '../data/catalog';
import {
  isValidUsernameFormat,
  normalizeUsername,
  updateOwnCounsellorProfile,
} from '../lib/dataService';
import type { CounsellorRecord, LanguageCode } from '../types/domain';
import { PasswordSetupCard } from './PasswordSetupCard';

interface ProfileViewProps {
  counsellor: CounsellorRecord;
  onProfileUpdated: (next: CounsellorRecord) => void;
}

export function ProfileView({ counsellor, onProfileUpdated }: ProfileViewProps) {
  const [displayName, setDisplayName] = useState(counsellor.displayName);
  const [username, setUsername] = useState(counsellor.username || '');
  const [phone, setPhone] = useState(counsellor.phone || '');
  const [department, setDepartment] = useState(counsellor.department || 'Admissions');
  const [langs, setLangs] = useState<LanguageCode[]>(
    counsellor.assignedLanguages.length ? counsellor.assignedLanguages : ['en']
  );
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [savedMsg, setSavedMsg] = useState<string | null>(null);

  const toggleLang = (code: LanguageCode) => {
    setLangs((prev) =>
      prev.includes(code) ? prev.filter((x) => x !== code) : [...prev, code]
    );
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setSavedMsg(null);

    if (displayName.trim().length < 2) {
      setError('Full name must be at least 2 characters.');
      return;
    }

    const cleanUsername = normalizeUsername(username);
    if (cleanUsername && !isValidUsernameFormat(cleanUsername)) {
      setError(
        'Username must be 3–40 characters (letters, numbers, dots, underscores, or hyphens).'
      );
      return;
    }

    setSaving(true);
    try {
      const nextLangs: LanguageCode[] = langs.length ? langs : ['en'];
      await updateOwnCounsellorProfile(counsellor.id, counsellor.uid, {
        displayName,
        username: cleanUsername || undefined,
        email: counsellor.email,
        phone,
        department,
        assignedLanguages: nextLangs,
        previousUsername: counsellor.username,
      });

      onProfileUpdated({
        ...counsellor,
        displayName: displayName.trim(),
        username: cleanUsername || counsellor.username,
        phone: phone.trim(),
        department: department.trim() || 'Admissions',
        assignedLanguages: nextLangs,
        updatedAtMs: Date.now(),
      });
      setSavedMsg('Your profile details have been updated.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save profile changes.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="max-w-3xl space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-ink">My Profile</h1>
        <p className="mt-1 text-sm text-ink-muted">
          View your account credentials and update your contact and language details.
        </p>
      </div>

      <section className="bg-surface border border-line rounded-xl p-6 grid grid-cols-2 sm:grid-cols-4 gap-4">
        <div>
          <p className="text-xs text-ink-muted">Counsellor ID</p>
          <p className="mt-1 text-sm font-mono font-semibold text-ink">
            {counsellor.counsellorCode}
          </p>
        </div>
        <div>
          <p className="text-xs text-ink-muted">Role</p>
          <p className="mt-1 text-sm font-semibold text-ink capitalize">{counsellor.role}</p>
        </div>
        <div>
          <p className="text-xs text-ink-muted">Account Status</p>
          <p className="mt-1 text-sm font-semibold text-[#047857] capitalize">
            {counsellor.status}
          </p>
        </div>
        <div>
          <p className="text-xs text-ink-muted">Completed Calls</p>
          <p className="mt-1 text-sm font-mono font-semibold tabular-nums text-ink">
            {counsellor.totalSessions}
          </p>
        </div>
      </section>

      {error && (
        <div
          role="alert"
          className="flex items-start gap-2.5 p-3.5 rounded-lg bg-[#FEF2F2] border border-[#FECACA] text-[#991B1B] text-xs"
        >
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
          <span>{error}</span>
        </div>
      )}

      {savedMsg && (
        <div className="flex items-center gap-2 p-3.5 rounded-lg bg-[#ECFDF5] border border-[#A7F3D0] text-[#065F46] text-xs font-medium">
          <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>{savedMsg}</span>
        </div>
      )}

      <form
        onSubmit={handleSubmit}
        className="bg-surface border border-line rounded-xl p-6 space-y-5"
      >
        <div className="flex items-center gap-2 text-base font-semibold text-ink">
          <UserCheck className="w-4 h-4 text-hs-primary" aria-hidden="true" />
          <span>Profile Details</span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label htmlFor="prof-name" className="block text-xs font-semibold text-ink mb-1">
              Full Name
            </label>
            <input
              id="prof-name"
              type="text"
              required
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              className="w-full rounded-lg border border-line bg-surface-muted px-3 py-2 text-sm text-ink focus:border-hs-primary focus:bg-white focus:outline-none"
            />
          </div>

          <div>
            <label htmlFor="prof-email" className="block text-xs font-semibold text-ink mb-1">
              Registered Email (read-only)
            </label>
            <input
              id="prof-email"
              type="email"
              disabled
              value={counsellor.email}
              className="w-full rounded-lg border border-line bg-surface-muted/60 px-3 py-2 text-sm text-ink-muted cursor-not-allowed"
            />
          </div>

          <div>
            <label htmlFor="prof-username" className="block text-xs font-semibold text-ink mb-1">
              Username
            </label>
            <input
              id="prof-username"
              type="text"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder="e.g. aarav_hs"
              className="w-full rounded-lg border border-line bg-surface-muted px-3 py-2 text-sm text-ink focus:border-hs-primary focus:bg-white focus:outline-none"
            />
          </div>

          <div>
            <label htmlFor="prof-phone" className="block text-xs font-semibold text-ink mb-1">
              Phone Number
            </label>
            <input
              id="prof-phone"
              type="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="+91 98XXXXXXXX"
              className="w-full rounded-lg border border-line bg-surface-muted px-3 py-2 text-sm text-ink focus:border-hs-primary focus:bg-white focus:outline-none"
            />
          </div>

          <div className="sm:col-span-2">
            <label htmlFor="prof-dept" className="block text-xs font-semibold text-ink mb-1">
              Department
            </label>
            <input
              id="prof-dept"
              type="text"
              value={department}
              onChange={(e) => setDepartment(e.target.value)}
              className="w-full rounded-lg border border-line bg-surface-muted px-3 py-2 text-sm text-ink focus:border-hs-primary focus:bg-white focus:outline-none"
            />
          </div>
        </div>

        <div>
          <span className="block text-xs font-semibold text-ink mb-2">
            Preferred Counselling Languages
          </span>
          <div className="flex flex-wrap gap-2">
            {SUPPORTED_LANGUAGES.map((l) => {
              const active = langs.includes(l.code);
              return (
                <button
                  key={l.code}
                  type="button"
                  onClick={() => toggleLang(l.code)}
                  className={`px-3 py-1.5 text-xs rounded-lg border transition-colors cursor-pointer ${
                    active
                      ? 'bg-hs-tint border-hs-primary text-hs-primary font-semibold'
                      : 'bg-surface border-line text-ink-muted hover:text-ink'
                  }`}
                >
                  {l.label} ({l.nativeLabel})
                </button>
              );
            })}
          </div>
        </div>

        <div className="pt-2">
          <button
            type="submit"
            disabled={saving}
            className="px-5 py-2.5 text-xs font-semibold text-white bg-hs-primary hover:bg-hs-primary-hover rounded-lg transition-colors cursor-pointer disabled:opacity-50"
          >
            {saving ? 'Saving...' : 'Save Changes'}
          </button>
        </div>
      </form>

      <PasswordSetupCard />
    </div>
  );
}
