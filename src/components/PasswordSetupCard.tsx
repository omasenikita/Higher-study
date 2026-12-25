import { useState, type FormEvent } from 'react';
import {
  EmailAuthProvider,
  linkWithCredential,
  updatePassword,
} from 'firebase/auth';
import { AlertCircle, CheckCircle2, Eye, EyeOff, KeyRound } from 'lucide-react';
import { auth } from '../lib/firebase';

export function PasswordSetupCard() {
  const user = auth.currentUser;
  const hasPasswordProvider = Boolean(
    user?.providerData?.some((p) => p.providerId === 'password')
  );
  const [linkedNow, setLinkedNow] = useState(hasPasswordProvider);
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  if (!user || !user.email) return null;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccess(null);

    if (newPassword.length < 6) {
      setError('Password must be at least 6 characters long.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setError('Password and Confirm Password do not match.');
      return;
    }

    const activeUser = auth.currentUser;
    if (!activeUser || !activeUser.email) {
      setError('Please sign in again before updating your password.');
      return;
    }

    setSaving(true);
    try {
      const alreadyHasPassword = activeUser.providerData.some(
        (p) => p.providerId === 'password'
      );
      if (alreadyHasPassword) {
        await updatePassword(activeUser, newPassword);
        setSuccess('Your login password has been updated.');
      } else {
        const cred = EmailAuthProvider.credential(activeUser.email, newPassword);
        await linkWithCredential(activeUser, cred);
        setLinkedNow(true);
        setSuccess(
          'Password enabled! You can now sign in using your email or username and this password.'
        );
      }
      setNewPassword('');
      setConfirmPassword('');
    } catch (err) {
      const raw = err instanceof Error ? err.message : String(err);
      if (raw.includes('requires-recent-login')) {
        setError(
          'For security, please sign out, sign back in with Google, and then set your password right away.'
        );
      } else if (raw.includes('provider-already-linked')) {
        setLinkedNow(true);
        setError('A password is already linked. Submit again to update it.');
      } else if (raw.includes('weak-password')) {
        setError('Please choose a stronger password (at least 6 characters).');
      } else if (raw.includes('operation-not-allowed')) {
        setError(
          'Email/Password sign-in must be enabled in Firebase Console > Authentication > Sign-in method.'
        );
      } else {
        setError(raw.replace(/^Firebase:\s*/i, '').slice(0, 180));
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <form
      onSubmit={handleSubmit}
      className="bg-surface border border-line rounded-xl p-6 space-y-4"
    >
      <div className="flex items-start gap-3">
        <div className="p-2 rounded-lg bg-hs-tint text-hs-primary shrink-0">
          <KeyRound className="w-4 h-4" aria-hidden="true" />
        </div>
        <div>
          <h2 className="text-base font-semibold text-ink">
            {linkedNow ? 'Change Login Password' : 'Set Email & Password Login'}
          </h2>
          <p className="mt-0.5 text-xs text-ink-muted leading-relaxed">
            {linkedNow
              ? `Update the password used for signing in with ${user.email}.`
              : `Your account (${user.email}) currently uses Google Sign-In only. Set a password here so you can also sign in using Email/Username and Password.`}
          </p>
        </div>
      </div>

      {error && (
        <div
          role="alert"
          className="flex items-start gap-2 p-3 rounded-lg bg-[#FEF2F2] border border-[#FECACA] text-[#991B1B] text-xs leading-relaxed"
        >
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
          <span>{error}</span>
        </div>
      )}

      {success && (
        <div className="flex items-start gap-2 p-3 rounded-lg bg-[#ECFDF5] border border-[#A7F3D0] text-[#065F46] text-xs leading-relaxed">
          <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
          <span>{success}</span>
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div>
          <label htmlFor="pw-setup-new" className="block text-xs font-semibold text-ink mb-1">
            New Password
          </label>
          <div className="relative">
            <input
              id="pw-setup-new"
              type={showPassword ? 'text' : 'password'}
              required
              minLength={6}
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              placeholder="Min 6 characters"
              className="w-full rounded-lg border border-line bg-surface-muted pl-3 pr-9 py-2 text-sm text-ink focus:border-hs-primary focus:bg-white focus:outline-none"
            />
            <button
              type="button"
              onClick={() => setShowPassword((v) => !v)}
              aria-label={showPassword ? 'Hide password' : 'Show password'}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-ink-muted hover:text-ink cursor-pointer"
            >
              {showPassword ? (
                <EyeOff className="w-4 h-4" aria-hidden="true" />
              ) : (
                <Eye className="w-4 h-4" aria-hidden="true" />
              )}
            </button>
          </div>
        </div>

        <div>
          <label htmlFor="pw-setup-confirm" className="block text-xs font-semibold text-ink mb-1">
            Confirm Password
          </label>
          <input
            id="pw-setup-confirm"
            type={showPassword ? 'text' : 'password'}
            required
            minLength={6}
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
            placeholder="Repeat password"
            className="w-full rounded-lg border border-line bg-surface-muted px-3 py-2 text-sm text-ink focus:border-hs-primary focus:bg-white focus:outline-none"
          />
        </div>
      </div>

      <div className="pt-1">
        <button
          type="submit"
          disabled={saving}
          className="px-5 py-2.5 text-xs font-semibold text-white bg-hs-primary hover:bg-hs-primary-hover rounded-lg transition-colors cursor-pointer disabled:opacity-50"
        >
          {saving
            ? 'Saving...'
            : linkedNow
            ? 'Update Password'
            : 'Enable Password Login'}
        </button>
      </div>
    </form>
  );
}
