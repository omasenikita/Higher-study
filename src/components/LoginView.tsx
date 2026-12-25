import { useState, type FormEvent } from 'react';
import {
  browserLocalPersistence,
  browserSessionPersistence,
  createUserWithEmailAndPassword,
  deleteUser,
  sendEmailVerification,
  sendPasswordResetEmail,
  setPersistence,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile,
} from 'firebase/auth';
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  Eye,
  EyeOff,
  Lock,
  Mail,
  ShieldCheck,
  User as UserIcon,
  UserPlus,
} from 'lucide-react';
import { HERO_CAMPUS_IMAGE } from '../data/catalog';
import {
  fetchPlatformSettings,
  isValidUsernameFormat,
  normalizeUsername,
  registerCounsellorProfileAfterAuth,
  resolveEmailByUsername,
} from '../lib/dataService';
import { auth, googleProvider } from '../lib/firebase';
import { BrandLogo } from './BrandLogo';

interface LoginViewProps {
  initialPortal?: 'counsellor' | 'admin';
  onBeforeAuth: (
    requestedPortal: 'counsellor' | 'admin',
    expectedUsername?: string
  ) => void;
  onRegisteringChange?: (registering: boolean) => void;
  externalError?: string | null;
}

type AuthScreen = 'login' | 'register' | 'reset';

export function LoginView({
  initialPortal = 'counsellor',
  onBeforeAuth,
  onRegisteringChange,
  externalError,
}: LoginViewProps) {
  const [portal, setPortal] = useState<'counsellor' | 'admin'>(initialPortal);
  const [screen, setScreen] = useState<AuthScreen>('login');

  // Login fields
  const [identifier, setIdentifier] = useState('');
  const [resetEmail, setResetEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(true);

  // Registration fields
  const [regFullName, setRegFullName] = useState('');
  const [regEmail, setRegEmail] = useState('');
  const [regUsername, setRegUsername] = useState('');
  const [regPassword, setRegPassword] = useState('');
  const [regConfirmPassword, setRegConfirmPassword] = useState('');
  const [showRegPassword, setShowRegPassword] = useState(false);
  const [showRegConfirm, setShowRegConfirm] = useState(false);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(externalError ?? null);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);
  const [imgFailed, setImgFailed] = useState(false);

  const clearFeedback = () => {
    setError(null);
    setInfoMsg(null);
  };

  const mapAuthError = (err: unknown): string => {
    const raw = err instanceof Error ? err.message : String(err);
    if (raw.includes('operation-not-allowed')) {
      return 'Email/Password authentication is not enabled yet in Firebase Console. Please use "Continue with Google" now, or enable Email/Password under Firebase Console > Authentication > Sign-in method.';
    }
    if (
      raw.includes('invalid-credential') ||
      raw.includes('wrong-password') ||
      raw.includes('user-not-found')
    ) {
      return 'Invalid username/email or password. If you previously signed in with Google, click "Continue with Google" above (and you can set a login password inside Profile/Settings), or use "Forgot Password?" to create a password.';
    }
    if (raw.includes('invalid-email')) {
      return 'Please enter a valid email address.';
    }
    if (raw.includes('user-disabled')) {
      return 'This account has been disabled. Please contact your Higher.Study administrator.';
    }
    if (raw.includes('network-request-failed')) {
      return 'Network error while contacting authentication service. Please check your internet connection and try again.';
    }
    if (raw.includes('email-already-in-use')) {
      return 'An account with this email address is already registered. Please sign in instead (or click "Forgot Password?" if you forgot your password).';
    }
    if (raw.includes('weak-password')) {
      return 'Password must be at least 6 characters long.';
    }
    if (raw.includes('popup-closed-by-user')) {
      return 'Sign-in window was closed before completing login.';
    }
    if (raw.includes('popup-blocked')) {
      return 'Popup was blocked by your browser. Please allow popups for this site and try again.';
    }
    if (raw.includes('too-many-requests')) {
      return 'Too many attempts. Please wait a moment and try again.';
    }
    return raw.replace(/^Firebase:\s*/i, '').slice(0, 220);
  };

  const applyPersistenceSafely = async () => {
    try {
      await setPersistence(
        auth,
        rememberMe ? browserLocalPersistence : browserSessionPersistence
      );
    } catch {
      // Restricted iframe or browser storage mode — continue with default in-memory persistence
    }
  };

  const handleGoogleSignIn = async () => {
    clearFeedback();
    setLoading(true);
    try {
      await applyPersistenceSafely();
      // Lock in the selected portal BEFORE Firebase triggers onAuthStateChanged
      onBeforeAuth(portal, undefined);
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      setError(mapAuthError(err));
    } finally {
      setLoading(false);
    }
  };

  const handleLoginSubmit = async (e: FormEvent) => {
    e.preventDefault();
    clearFeedback();

    const rawIdentifier = identifier.trim();

    if (!rawIdentifier) {
      setError('Please enter your registered username or email address.');
      return;
    }
    if (!password) {
      setError('Please enter your password.');
      return;
    }

    const isEmailInput = rawIdentifier.includes('@');
    if (isEmailInput && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(rawIdentifier.toLowerCase())) {
      setError('Please enter a valid email address or username.');
      return;
    }

    setLoading(true);
    try {
      await applyPersistenceSafely();

      if (isEmailInput) {
        onBeforeAuth(portal, undefined);
        await signInWithEmailAndPassword(auth, rawIdentifier.toLowerCase(), password);
      } else {
        const cleanUsername = normalizeUsername(rawIdentifier);
        if (!isValidUsernameFormat(cleanUsername)) {
          setError('Invalid username, email, or password. Please verify your registered credentials.');
          return;
        }
        const resolved = await resolveEmailByUsername(cleanUsername);
        if (!resolved.found) {
          setError('Invalid username, email, or password. Please verify your registered credentials.');
          return;
        }
        if (!resolved.email) {
          setError(
            'Please sign in with your email address once to link your username for future username logins.'
          );
          return;
        }
        onBeforeAuth(portal, cleanUsername);
        await signInWithEmailAndPassword(auth, resolved.email, password);
      }
    } catch (err) {
      setError(mapAuthError(err));
    } finally {
      setLoading(false);
    }
  };

  const handleResetSubmit = async (e: FormEvent) => {
    e.preventDefault();
    clearFeedback();
    const cleanEmail = resetEmail.trim().toLowerCase();
    if (!cleanEmail) {
      setError('Please enter your registered email address.');
      return;
    }
    setLoading(true);
    try {
      await sendPasswordResetEmail(auth, cleanEmail);
      setInfoMsg('Password reset instructions have been sent to your registered email address.');
      setScreen('login');
    } catch (err) {
      setError(mapAuthError(err));
    } finally {
      setLoading(false);
    }
  };

  const handleRegisterSubmit = async (e: FormEvent) => {
    e.preventDefault();
    clearFeedback();

    const cleanName = regFullName.trim();
    const cleanEmail = regEmail.trim().toLowerCase();
    const cleanUsername = normalizeUsername(regUsername);

    if (cleanName.length < 2) {
      setError('Please enter your full name.');
      return;
    }
    if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      setError('Please enter a valid email address.');
      return;
    }
    if (!isValidUsernameFormat(cleanUsername)) {
      setError(
        'Username must be 3–40 characters and contain only letters, numbers, dots, underscores, or hyphens.'
      );
      return;
    }
    if (regPassword.length < 6) {
      setError('Password must be at least 6 characters long.');
      return;
    }
    if (regPassword !== regConfirmPassword) {
      setError('Password and Confirm Password do not match.');
      return;
    }

    setLoading(true);
    onRegisteringChange?.(true);
    let createdUser: import('firebase/auth').User | null = null;
    try {
      const cred = await createUserWithEmailAndPassword(auth, cleanEmail, regPassword);
      createdUser = cred.user;

      await updateProfile(createdUser, { displayName: cleanName });

      const settings = await fetchPlatformSettings();
      await registerCounsellorProfileAfterAuth({
        uid: createdUser.uid,
        email: cleanEmail,
        displayName: cleanName,
        username: cleanUsername,
        requireApproval: settings.requireCounsellorApproval,
      });

      try {
        await sendEmailVerification(createdUser);
      } catch {
        // Non-blocking if email service rate-limits
      }

      // Sign out cleanly so the user returns to Login page with registered credentials
      await signOut(auth);

      setIdentifier(cleanUsername || cleanEmail);
      setPassword('');
      setRegFullName('');
      setRegEmail('');
      setRegUsername('');
      setRegPassword('');
      setRegConfirmPassword('');
      setPortal('counsellor');
      setScreen('login');
      setInfoMsg(
        settings.requireCounsellorApproval
          ? 'Registration successful! Please verify your email inbox. Your counsellor account is pending Admin approval before first login.'
          : 'Registration successful! Please check your email inbox to verify your address, then sign in with your username or email and password.'
      );
    } catch (err) {
      const msg = mapAuthError(err);
      // Roll back Auth user cleanly if username was already taken
      if (createdUser && msg.toLowerCase().includes('username')) {
        try {
          await deleteUser(createdUser);
        } catch {
          await signOut(auth).catch(() => undefined);
        }
      } else if (createdUser) {
        await signOut(auth).catch(() => undefined);
      }
      setError(msg);
    } finally {
      onRegisteringChange?.(false);
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-canvas grid grid-cols-1 lg:grid-cols-12 items-stretch">
      {/* Left Brand Editorial Panel */}
      <div className="hidden lg:flex lg:col-span-6 relative overflow-hidden bg-hs-navy flex-col justify-between p-12">
        {!imgFailed && (
          <img
            src={HERO_CAMPUS_IMAGE}
            alt="Students walking on an Indian university campus"
            referrerPolicy="no-referrer"
            onError={() => setImgFailed(true)}
            className="absolute inset-0 w-full h-full object-cover object-center opacity-45"
          />
        )}
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-t from-hs-navy via-hs-navy/75 to-hs-navy/55"
        />

        <div className="relative z-10">
          <BrandLogo inverted subtitle="Educational Counselling" />
        </div>

        <div className="relative z-10 max-w-lg space-y-4">
          <p className="text-xs font-medium text-white/80">
            AI Student Voice Counselling &amp; Admin Management System
          </p>
          <h1 className="text-4xl font-semibold tracking-tight text-white leading-tight">
            Train and evaluate education counsellors in 9 Indian languages
          </h1>
          <p className="text-[15px] text-white/85 leading-relaxed">
            Conduct live voice counselling calls with Priyanka Shahane, automatically generate
            standardized English 100-mark performance reports on call end, and download branded PDF
            evaluations.
          </p>
          <div className="pt-4 border-t border-white/20 flex flex-wrap gap-x-5 gap-y-2 text-xs text-white/80">
            <span>English</span>
            <span>हिन्दी</span>
            <span>मराठी</span>
            <span>ಕನ್ನಡ</span>
            <span>தமிழ்</span>
            <span>తెలుగు</span>
            <span>বাংলা</span>
            <span>ଓଡ଼ିଆ</span>
            <span>മലയാളം</span>
          </div>
        </div>
      </div>

      {/* Right Authentication Panel */}
      <div className="lg:col-span-6 flex items-center justify-center p-6 sm:p-10 bg-surface-muted">
        <div className="w-full max-w-md bg-surface border border-line rounded-xl p-7 sm:p-9 space-y-5 shadow-sm">
          <div className="lg:hidden mb-1">
            <BrandLogo />
          </div>

          {screen === 'register' ? (
            <>
              <div>
                <button
                  type="button"
                  onClick={() => {
                    clearFeedback();
                    setScreen('login');
                  }}
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-ink-muted hover:text-ink mb-3 cursor-pointer"
                >
                  <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Back to Login</span>
                </button>
                <h2 className="text-2xl font-semibold tracking-tight text-ink">
                  Create Counsellor Account
                </h2>
                <p className="mt-1 text-sm text-ink-muted">
                  Register with your email and a unique username to join Higher.Study.
                </p>
              </div>

              {error && (
                <div
                  role="alert"
                  className="flex items-start gap-2.5 p-3.5 rounded-lg bg-[#FEF2F2] border border-[#FECACA] text-[#991B1B] text-xs leading-relaxed"
                >
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                  <span>{error}</span>
                </div>
              )}

              <form onSubmit={handleRegisterSubmit} className="space-y-3.5">
                <div>
                  <label htmlFor="reg-name" className="block text-xs font-semibold text-ink mb-1">
                    Full Name
                  </label>
                  <input
                    id="reg-name"
                    type="text"
                    required
                    value={regFullName}
                    onChange={(e) => setRegFullName(e.target.value)}
                    placeholder="e.g. Aarav Kulkarni"
                    className="w-full rounded-lg border border-line bg-surface-muted px-3 py-2.5 text-sm text-ink focus:border-hs-primary focus:bg-white focus:outline-none focus:ring-2 focus:ring-hs-primary/15"
                  />
                </div>

                <div>
                  <label htmlFor="reg-email" className="block text-xs font-semibold text-ink mb-1">
                    Email Address
                  </label>
                  <div className="relative">
                    <Mail
                      className="w-4 h-4 text-ink-muted absolute left-3 top-1/2 -translate-y-1/2"
                      aria-hidden="true"
                    />
                    <input
                      id="reg-email"
                      type="email"
                      required
                      value={regEmail}
                      onChange={(e) => setRegEmail(e.target.value)}
                      placeholder="name@higher.study"
                      className="w-full rounded-lg border border-line bg-surface-muted pl-10 pr-3 py-2.5 text-sm text-ink focus:border-hs-primary focus:bg-white focus:outline-none focus:ring-2 focus:ring-hs-primary/15"
                    />
                  </div>
                </div>

                <div>
                  <label htmlFor="reg-username" className="block text-xs font-semibold text-ink mb-1">
                    Username
                  </label>
                  <div className="relative">
                    <UserIcon
                      className="w-4 h-4 text-ink-muted absolute left-3 top-1/2 -translate-y-1/2"
                      aria-hidden="true"
                    />
                    <input
                      id="reg-username"
                      type="text"
                      required
                      value={regUsername}
                      onChange={(e) => setRegUsername(e.target.value)}
                      placeholder="e.g. aarav_hs"
                      className="w-full rounded-lg border border-line bg-surface-muted pl-10 pr-3 py-2.5 text-sm text-ink focus:border-hs-primary focus:bg-white focus:outline-none focus:ring-2 focus:ring-hs-primary/15"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label htmlFor="reg-pass" className="block text-xs font-semibold text-ink mb-1">
                      Password
                    </label>
                    <div className="relative">
                      <input
                        id="reg-pass"
                        type={showRegPassword ? 'text' : 'password'}
                        required
                        minLength={6}
                        value={regPassword}
                        onChange={(e) => setRegPassword(e.target.value)}
                        placeholder="Min 6 chars"
                        className="w-full rounded-lg border border-line bg-surface-muted pl-3 pr-9 py-2.5 text-sm text-ink focus:border-hs-primary focus:bg-white focus:outline-none focus:ring-2 focus:ring-hs-primary/15"
                      />
                      <button
                        type="button"
                        onClick={() => setShowRegPassword((v) => !v)}
                        aria-label={showRegPassword ? 'Hide password' : 'Show password'}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 text-ink-muted hover:text-ink cursor-pointer"
                      >
                        {showRegPassword ? (
                          <EyeOff className="w-4 h-4" aria-hidden="true" />
                        ) : (
                          <Eye className="w-4 h-4" aria-hidden="true" />
                        )}
                      </button>
                    </div>
                  </div>
                  <div>
                    <label htmlFor="reg-confirm" className="block text-xs font-semibold text-ink mb-1">
                      Confirm Password
                    </label>
                    <div className="relative">
                      <input
                        id="reg-confirm"
                        type={showRegConfirm ? 'text' : 'password'}
                        required
                        minLength={6}
                        value={regConfirmPassword}
                        onChange={(e) => setRegConfirmPassword(e.target.value)}
                        placeholder="Repeat password"
                        className="w-full rounded-lg border border-line bg-surface-muted pl-3 pr-9 py-2.5 text-sm text-ink focus:border-hs-primary focus:bg-white focus:outline-none focus:ring-2 focus:ring-hs-primary/15"
                      />
                      <button
                        type="button"
                        onClick={() => setShowRegConfirm((v) => !v)}
                        aria-label={showRegConfirm ? 'Hide confirm password' : 'Show confirm password'}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 text-ink-muted hover:text-ink cursor-pointer"
                      >
                        {showRegConfirm ? (
                          <EyeOff className="w-4 h-4" aria-hidden="true" />
                        ) : (
                          <Eye className="w-4 h-4" aria-hidden="true" />
                        )}
                      </button>
                    </div>
                  </div>
                </div>

                <div className="rounded-lg bg-surface-muted border border-line px-3.5 py-2.5 flex items-start gap-2.5">
                  <ShieldCheck className="w-4 h-4 text-hs-primary shrink-0 mt-0.5" aria-hidden="true" />
                  <div className="text-xs text-ink-muted leading-relaxed">
                    <span className="font-semibold text-ink">Account Role: Counsellor.</span> Admin
                    accounts can only be created by an authorised Higher.Study Administrator.
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={loading}
                  className="w-full min-h-[46px] flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-hs-primary hover:bg-hs-primary-hover rounded-lg transition-colors cursor-pointer disabled:opacity-50"
                >
                  <UserPlus className="w-4 h-4" aria-hidden="true" />
                  <span>{loading ? 'Creating account...' : 'Register as Counsellor'}</span>
                </button>
              </form>

              <p className="text-xs text-ink-muted text-center">
                Already registered?{' '}
                <button
                  type="button"
                  onClick={() => {
                    clearFeedback();
                    setScreen('login');
                  }}
                  className="font-semibold text-hs-primary hover:underline cursor-pointer"
                >
                  Sign In
                </button>
              </p>
            </>
          ) : screen === 'reset' ? (
            <>
              <div>
                <button
                  type="button"
                  onClick={() => {
                    clearFeedback();
                    setScreen('login');
                  }}
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-ink-muted hover:text-ink mb-3 cursor-pointer"
                >
                  <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Back to Login</span>
                </button>
                <h2 className="text-2xl font-semibold tracking-tight text-ink">
                  Reset Password
                </h2>
                <p className="mt-1 text-sm text-ink-muted">
                  Enter your registered email address to receive password reset instructions.
                </p>
              </div>

              {error && (
                <div
                  role="alert"
                  className="flex items-start gap-2.5 p-3.5 rounded-lg bg-[#FEF2F2] border border-[#FECACA] text-[#991B1B] text-xs leading-relaxed"
                >
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                  <span>{error}</span>
                </div>
              )}

              <form onSubmit={handleResetSubmit} className="space-y-4">
                <div>
                  <label htmlFor="reset-email" className="block text-xs font-semibold text-ink mb-1.5">
                    Registered Email Address
                  </label>
                  <div className="relative">
                    <Mail
                      className="w-4 h-4 text-ink-muted absolute left-3 top-1/2 -translate-y-1/2"
                      aria-hidden="true"
                    />
                    <input
                      id="reset-email"
                      type="email"
                      required
                      value={resetEmail}
                      onChange={(e) => setResetEmail(e.target.value)}
                      placeholder="name@higher.study"
                      className="w-full rounded-lg border border-line bg-surface-muted pl-10 pr-3 py-2.5 text-sm text-ink focus:border-hs-primary focus:bg-white focus:outline-none focus:ring-2 focus:ring-hs-primary/15"
                    />
                  </div>
                </div>
                <button
                  type="submit"
                  disabled={loading}
                  className="w-full min-h-[44px] px-4 py-2.5 text-sm font-semibold text-white bg-hs-primary hover:bg-hs-primary-hover rounded-lg transition-colors cursor-pointer disabled:opacity-50"
                >
                  {loading ? 'Sending...' : 'Send Password Reset Email'}
                </button>
              </form>
            </>
          ) : (
            <>
              <div>
                <h2 className="text-2xl font-semibold tracking-tight text-ink">
                  {portal === 'admin' ? 'Admin Portal Sign In' : 'Counsellor Portal Sign In'}
                </h2>
                <p className="mt-1 text-sm text-ink-muted">
                  {portal === 'admin'
                    ? 'Restricted to authorised Higher.Study administrators.'
                    : 'Sign in to start voice calls with Priyanka Shahane and view your reports.'}
                </p>
              </div>

              {/* Separate Counsellor / Admin Portal Switch */}
              <div
                role="tablist"
                aria-label="Choose login portal"
                className="grid grid-cols-2 gap-1 p-1 bg-surface-muted border border-line rounded-lg"
              >
                <button
                  role="tab"
                  type="button"
                  aria-selected={portal === 'counsellor'}
                  onClick={() => {
                    setPortal('counsellor');
                    clearFeedback();
                  }}
                  className={`py-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    portal === 'counsellor'
                      ? 'bg-hs-navy text-white shadow-sm'
                      : 'text-ink-muted hover:text-ink'
                  }`}
                >
                  Counsellor Login
                </button>
                <button
                  role="tab"
                  type="button"
                  aria-selected={portal === 'admin'}
                  onClick={() => {
                    setPortal('admin');
                    clearFeedback();
                  }}
                  className={`py-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    portal === 'admin'
                      ? 'bg-hs-navy text-white shadow-sm'
                      : 'text-ink-muted hover:text-ink'
                  }`}
                >
                  Admin Login
                </button>
              </div>

              {(error || externalError) && (
                <div
                  role="alert"
                  className="flex items-start gap-2.5 p-3.5 rounded-lg bg-[#FEF2F2] border border-[#FECACA] text-[#991B1B] text-xs leading-relaxed"
                >
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                  <span>{error || externalError}</span>
                </div>
              )}

              {infoMsg && (
                <div className="flex items-start gap-2.5 p-3.5 rounded-lg bg-[#ECFDF5] border border-[#A7F3D0] text-[#065F46] text-xs leading-relaxed">
                  <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                  <span>{infoMsg}</span>
                </div>
              )}

              <form onSubmit={handleLoginSubmit} className="space-y-3.5">
                <div>
                  <label htmlFor="auth-identifier" className="block text-xs font-semibold text-ink mb-1">
                    Email or Username
                  </label>
                  <div className="relative">
                    {identifier.includes('@') ? (
                      <Mail
                        className="w-4 h-4 text-ink-muted absolute left-3 top-1/2 -translate-y-1/2"
                        aria-hidden="true"
                      />
                    ) : (
                      <UserIcon
                        className="w-4 h-4 text-ink-muted absolute left-3 top-1/2 -translate-y-1/2"
                        aria-hidden="true"
                      />
                    )}
                    <input
                      id="auth-identifier"
                      type="text"
                      autoComplete="username"
                      required
                      value={identifier}
                      onChange={(e) => setIdentifier(e.target.value)}
                      placeholder="Enter username or email"
                      className="w-full rounded-lg border border-line bg-surface-muted pl-10 pr-3 py-2.5 text-sm text-ink focus:border-hs-primary focus:bg-white focus:outline-none focus:ring-2 focus:ring-hs-primary/15"
                    />
                  </div>
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label htmlFor="auth-password" className="text-xs font-semibold text-ink">
                      Password
                    </label>
                    <button
                      type="button"
                      onClick={() => {
                        clearFeedback();
                        if (identifier.includes('@')) {
                          setResetEmail(identifier.trim().toLowerCase());
                        }
                        setScreen('reset');
                      }}
                      className="text-xs font-medium text-hs-primary hover:underline cursor-pointer"
                    >
                      Forgot Password?
                    </button>
                  </div>
                  <div className="relative">
                    <Lock
                      className="w-4 h-4 text-ink-muted absolute left-3 top-1/2 -translate-y-1/2"
                      aria-hidden="true"
                    />
                    <input
                      id="auth-password"
                      type={showPassword ? 'text' : 'password'}
                      required
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Enter your password"
                      className="w-full rounded-lg border border-line bg-surface-muted pl-10 pr-10 py-2.5 text-sm text-ink focus:border-hs-primary focus:bg-white focus:outline-none focus:ring-2 focus:ring-hs-primary/15"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((v) => !v)}
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-ink-muted hover:text-ink cursor-pointer"
                    >
                      {showPassword ? (
                        <EyeOff className="w-4 h-4" aria-hidden="true" />
                      ) : (
                        <Eye className="w-4 h-4" aria-hidden="true" />
                      )}
                    </button>
                  </div>
                </div>

                <label className="flex items-center gap-2 text-xs text-ink-muted cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={rememberMe}
                    onChange={(e) => setRememberMe(e.target.checked)}
                    className="rounded border-line accent-hs-primary"
                  />
                  <span>Remember me on this device</span>
                </label>

                <button
                  type="submit"
                  disabled={loading}
                  className="w-full min-h-[46px] px-4 py-2.5 text-sm font-semibold text-white bg-hs-primary hover:bg-hs-primary-hover rounded-lg transition-colors cursor-pointer disabled:opacity-50"
                >
                  {loading
                    ? 'Signing in...'
                    : portal === 'admin'
                    ? 'Login to Admin Panel'
                    : 'Login as Counsellor'}
                </button>
              </form>

              <div className="relative flex items-center">
                <div className="flex-grow border-t border-line" />
                <span className="shrink mx-3 text-xs text-ink-muted">or quick sign in</span>
                <div className="flex-grow border-t border-line" />
              </div>

              <button
                type="button"
                disabled={loading}
                onClick={handleGoogleSignIn}
                className="w-full min-h-[44px] flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold text-ink bg-surface border border-line hover:bg-surface-muted rounded-lg transition-colors cursor-pointer disabled:opacity-50"
              >
                <span>
                  {portal === 'admin'
                    ? 'Continue with Google as Admin'
                    : 'Continue with Google as Counsellor'}
                </span>
              </button>

              {portal === 'counsellor' && (
                <p className="text-xs text-ink-muted text-center">
                  New to Higher.Study?{' '}
                  <button
                    type="button"
                    onClick={() => {
                      clearFeedback();
                      setScreen('register');
                    }}
                    className="font-semibold text-hs-primary hover:underline cursor-pointer"
                  >
                    Create Counsellor Account
                  </button>
                </p>
              )}

              <p className="text-[11px] text-ink-muted leading-relaxed text-center">
                Protected with role-based access control. Only active, authorised accounts can sign
                in.
              </p>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
