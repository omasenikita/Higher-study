import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  type DocumentData,
} from 'firebase/firestore';
import {
  createUserWithEmailAndPassword,
  sendEmailVerification,
  signOut as secondarySignOut,
} from 'firebase/auth';
import {
  BOOTSTRAP_ADMIN_EMAIL,
  EDUCATIONAL_CATEGORIES,
  generateShortCode,
} from '../data/catalog';
import type {
  AccountStatus,
  AdminAccountRecord,
  CategoryId,
  CounsellorPreferences,
  CounsellorRecord,
  DifficultyTier,
  EducationalCategory,
  LanguageCode,
  PlatformSettings,
  ReportStatus,
  StandardizedEvaluationReport,
  TranscriptEntry,
  VoiceSessionRecord,
} from '../types/domain';
import { db, getSecondaryAuth, handleFirestoreError, OperationType } from './firebase';

function toMillis(val: unknown): number {
  if (val instanceof Timestamp) return val.toMillis();
  if (typeof val === 'number') return val;
  if (typeof val === 'string') return Date.parse(val) || Date.now();
  return Date.now();
}

export function normalizeUsername(raw: string): string {
  return raw.trim().toLowerCase();
}

export function isValidUsernameFormat(raw: string): boolean {
  return /^[a-zA-Z0-9_.-]{3,40}$/.test(raw.trim());
}

function mapAdminDoc(id: string, data: DocumentData): AdminAccountRecord {
  return {
    uid: String(data.uid || id),
    email: String(data.email || ''),
    username: data.username ? String(data.username) : '',
    displayName: String(data.displayName || 'Administrator'),
    status: data.status === 'inactive' ? 'inactive' : 'active',
    createdAtMs: toMillis(data.createdAt),
  };
}

function mapCounsellorDoc(id: string, data: DocumentData): CounsellorRecord {
  const rawStatus = String(data.status || 'active');
  const status: AccountStatus =
    rawStatus === 'inactive' ? 'inactive' : rawStatus === 'pending' ? 'pending' : 'active';
  return {
    id,
    counsellorCode: String(data.counsellorCode || id),
    uid: String(data.uid || ''),
    displayName: String(data.displayName || 'Counsellor'),
    username: data.username ? String(data.username) : '',
    email: String(data.email || ''),
    phone: String(data.phone || ''),
    department: String(data.department || 'Admissions'),
    role: 'counsellor',
    status,
    assignedLanguages: Array.isArray(data.assignedLanguages)
      ? (data.assignedLanguages.slice(0, 9) as LanguageCode[])
      : ['en'],
    totalSessions: Number(data.totalSessions) || 0,
    averageScore: Number(data.averageScore) || 0,
    createdAtMs: toMillis(data.createdAt),
    updatedAtMs: toMillis(data.updatedAt),
  };
}

function inferReportStatus(data: DocumentData): ReportStatus {
  const allowed: ReportStatus[] = [
    'Call In Progress',
    'Call Ended',
    'Report Generation Pending',
    'Report Generating',
    'Report Generated',
    'Report Generation Failed',
  ];
  if (typeof data.reportStatus === 'string' && allowed.includes(data.reportStatus as ReportStatus)) {
    return data.reportStatus as ReportStatus;
  }
  if (data.status === 'evaluated' || data.englishReport) return 'Report Generated';
  if (data.status === 'ongoing') return 'Call In Progress';
  return 'Call Ended';
}

function mapSessionDoc(id: string, data: DocumentData): VoiceSessionRecord {
  const createdMs = toMillis(data.createdAt);
  const callStartTimeMs =
    typeof data.callStartTimeMs === 'number' && data.callStartTimeMs > 0
      ? data.callStartTimeMs
      : createdMs;
  const callEndTimeMs =
    typeof data.callEndTimeMs === 'number' && data.callEndTimeMs > 0
      ? data.callEndTimeMs
      : undefined;

  return {
    id,
    sessionCode: String(data.sessionCode || id),
    counsellorUid: String(data.counsellorUid || ''),
    counsellorCode: String(data.counsellorCode || ''),
    counsellorName: String(data.counsellorName || 'Counsellor'),
    categoryId: (data.categoryId || 'science_medical') as CategoryId,
    categoryLabel: String(data.categoryLabel || ''),
    courseName: String(data.courseName || ''),
    language: (data.language || 'en') as LanguageCode,
    languageLabel: String(data.languageLabel || 'English'),
    difficulty: (data.difficulty || 'Intermediate') as DifficultyTier,
    studentName: String(data.studentName || 'Priyanka Shahane'),
    personaLabel: String(data.personaLabel || 'Curious Student'),
    voiceName: String(data.voiceName || 'Kore'),
    status: (data.status || 'completed') as VoiceSessionRecord['status'],
    reportStatus: inferReportStatus(data),
    reportError: data.reportError ? String(data.reportError) : undefined,
    reportAttempts: typeof data.reportAttempts === 'number' ? data.reportAttempts : 0,
    callStartTimeMs,
    callEndTimeMs,
    consentGiven: Boolean(data.consentGiven),
    durationSeconds: Number(data.durationSeconds) || 0,
    currentTurnCount: Number(data.currentTurnCount) || 0,
    lastCaption: String(data.lastCaption || ''),
    transcript: Array.isArray(data.transcript) ? (data.transcript as TranscriptEntry[]) : [],
    coveredDomains: Array.isArray(data.coveredDomains) ? (data.coveredDomains as string[]) : [],
    totalScore: Number(data.totalScore) || 0,
    performanceLevel: String(data.performanceLevel || 'Pending'),
    englishReport: data.englishReport as StandardizedEvaluationReport | undefined,
    createdAtMs: createdMs,
    updatedAtMs: toMillis(data.updatedAt),
  };
}

export async function resolveEmailByUsername(
  username: string
): Promise<{ found: boolean; email: string | null }> {
  const normalized = normalizeUsername(username);
  if (!isValidUsernameFormat(normalized)) {
    return { found: false, email: null };
  }
  try {
    const snap = await getDoc(doc(db, 'usernames', normalized));
    if (!snap.exists()) return { found: false, email: null };
    const rawEmail = snap.data().email;
    const email = typeof rawEmail === 'string' && rawEmail.includes('@')
      ? rawEmail.trim().toLowerCase()
      : null;
    return { found: true, email };
  } catch {
    return { found: false, email: null };
  }
}

export async function claimUsername(
  username: string,
  uid: string,
  email?: string
): Promise<void> {
  const normalized = normalizeUsername(username);
  if (!isValidUsernameFormat(normalized)) {
    throw new Error('Username must be 3–40 characters (letters, numbers, dots, underscores, or hyphens).');
  }
  const cleanEmail = email ? email.trim().toLowerCase().slice(0, 200) : '';
  const ref = doc(db, 'usernames', normalized);
  const existing = await getDoc(ref);
  if (existing.exists()) {
    const data = existing.data();
    const owner = String(data.uid || '');
    if (owner && owner !== uid) {
      throw new Error('That username is already registered. Please choose another username.');
    }
    if (cleanEmail && String(data.email || '').toLowerCase() !== cleanEmail) {
      try {
        await updateDoc(ref, { email: cleanEmail });
      } catch {
        // Non-blocking backfill for pre-existing username docs
      }
    }
    return;
  }
  const payload: Record<string, unknown> = {
    uid,
    createdAt: serverTimestamp(),
  };
  if (cleanEmail) payload.email = cleanEmail;
  await setDoc(ref, payload);
}

export async function syncUsernameEmailIfMissing(
  username: string,
  uid: string,
  email: string | null
): Promise<void> {
  const normalized = normalizeUsername(username || '');
  const cleanEmail = (email || '').trim().toLowerCase().slice(0, 200);
  if (!normalized || !cleanEmail || !isValidUsernameFormat(normalized)) return;
  try {
    const ref = doc(db, 'usernames', normalized);
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      await setDoc(ref, {
        uid,
        email: cleanEmail,
        createdAt: serverTimestamp(),
      });
      return;
    }
    const data = snap.data();
    if (String(data.uid || '') === uid && String(data.email || '').toLowerCase() !== cleanEmail) {
      await updateDoc(ref, { email: cleanEmail });
    }
  } catch {
    // Non-blocking background sync
  }
}

export async function releaseUsername(username: string): Promise<void> {
  const normalized = normalizeUsername(username);
  if (!normalized || !isValidUsernameFormat(normalized)) return;
  try {
    await deleteDoc(doc(db, 'usernames', normalized));
  } catch {
    // Non-blocking cleanup
  }
}

export async function checkIsAdminUser(
  uid: string,
  email: string | null,
  emailVerified: boolean
): Promise<boolean> {
  if (!emailVerified) return false;
  if (email && email.toLowerCase() === BOOTSTRAP_ADMIN_EMAIL.toLowerCase()) {
    try {
      const ref = doc(db, 'admins', uid);
      const snap = await getDoc(ref);
      if (!snap.exists()) {
        await setDoc(ref, {
          uid,
          email: email.toLowerCase(),
          displayName: 'Higher.Study Administrator',
          status: 'active',
          createdAt: serverTimestamp(),
        });
      }
    } catch {
      // Safe to continue if doc already exists
    }
    return true;
  }
  try {
    const snap = await getDoc(doc(db, 'admins', uid));
    if (!snap.exists()) return false;
    return snap.data().status !== 'inactive';
  } catch {
    return false;
  }
}

export async function fetchAdminProfile(uid: string): Promise<AdminAccountRecord | null> {
  try {
    const snap = await getDoc(doc(db, 'admins', uid));
    if (!snap.exists()) return null;
    return mapAdminDoc(snap.id, snap.data());
  } catch {
    return null;
  }
}

export async function fetchAllAdmins(): Promise<AdminAccountRecord[]> {
  try {
    const q = query(collection(db, 'admins'), limit(100));
    const snap = await getDocs(q);
    return snap.docs.map((d) => mapAdminDoc(d.id, d.data()));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'admins');
  }
}

export async function adminCreateAdminAccount(input: {
  displayName: string;
  username: string;
  email: string;
  password: string;
}): Promise<{ record: AdminAccountRecord; authNote?: string }> {
  const email = input.email.trim().toLowerCase();
  const normalizedUsername = normalizeUsername(input.username);
  if (!isValidUsernameFormat(normalizedUsername)) {
    throw new Error('Username must be 3–40 characters (letters, numbers, dots, underscores, or hyphens).');
  }
  if (input.password.trim().length < 6) {
    throw new Error('Password must be at least 6 characters long.');
  }

  let linkedUid = '';
  let authNote: string | undefined;

  try {
    const secondaryAuth = getSecondaryAuth();
    const cred = await createUserWithEmailAndPassword(secondaryAuth, email, input.password.trim());
    linkedUid = cred.user.uid;
    try {
      await sendEmailVerification(cred.user);
      authNote = 'Admin account created. Ask the admin to click the verification link sent to their email before first password login.';
    } catch {
      authNote = 'Admin account created. Email verification may be required before first login.';
    }
    await secondarySignOut(secondaryAuth);
  } catch (err) {
    const raw = err instanceof Error ? err.message : String(err);
    if (raw.includes('operation-not-allowed')) {
      throw new Error(
        'Email/Password sign-up is not enabled yet in Firebase Console. Enable Email/Password under Authentication > Sign-in method to create password-based Admin accounts.'
      );
    }
    throw new Error(raw.replace(/^Firebase:\s*/i, '').slice(0, 180));
  }

  try {
    await claimUsername(normalizedUsername, linkedUid, email);
  } catch (err) {
    throw new Error(err instanceof Error ? err.message : 'Username already taken.');
  }

  const payload = {
    uid: linkedUid,
    email,
    username: normalizedUsername,
    displayName: input.displayName.trim().slice(0, 120),
    status: 'active' as const,
    createdAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, 'admins', linkedUid), payload);
    const snap = await getDoc(doc(db, 'admins', linkedUid));
    return { record: mapAdminDoc(snap.id, snap.data()!), authNote };
  } catch (err) {
    await releaseUsername(normalizedUsername);
    handleFirestoreError(err, OperationType.CREATE, `admins/${linkedUid}`);
  }
}

export async function adminToggleAdminStatus(uid: string, status: 'active' | 'inactive'): Promise<void> {
  try {
    await updateDoc(doc(db, 'admins', uid), { status });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `admins/${uid}`);
  }
}

export async function registerCounsellorProfileAfterAuth(input: {
  uid: string;
  email: string;
  displayName: string;
  username: string;
  requireApproval: boolean;
}): Promise<CounsellorRecord> {
  const normalizedUsername = normalizeUsername(input.username);
  await claimUsername(normalizedUsername, input.uid, input.email);

  const initialStatus: AccountStatus = input.requireApproval ? 'pending' : 'active';
  const payload = {
    counsellorCode: generateShortCode('HS'),
    uid: input.uid,
    displayName: input.displayName.trim().slice(0, 120),
    username: normalizedUsername,
    email: input.email.trim().slice(0, 200),
    phone: '',
    department: 'Admissions',
    role: 'counsellor' as const,
    status: initialStatus,
    assignedLanguages: ['en', 'hi'],
    totalSessions: 0,
    averageScore: 0,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, 'counsellors', input.uid), payload);
    const created = await getDoc(doc(db, 'counsellors', input.uid));
    return mapCounsellorDoc(created.id, created.data()!);
  } catch (err) {
    await releaseUsername(normalizedUsername);
    handleFirestoreError(err, OperationType.CREATE, `counsellors/${input.uid}`);
  }
}

export async function ensureCounsellorProfile(user: {
  uid: string;
  email: string;
  displayName: string | null;
  requireApproval?: boolean;
}): Promise<CounsellorRecord> {
  const exactEmail = user.email.trim();
  const normalizedEmail = exactEmail.toLowerCase();
  const path = 'counsellors';

  // 1. Check direct UID doc
  try {
    const directSnap = await getDoc(doc(db, path, user.uid));
    if (directSnap.exists()) {
      return mapCounsellorDoc(directSnap.id, directSnap.data());
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, `${path}/${user.uid}`);
  }

  // 2. Check if Admin pre-created an invite matching verified email
  try {
    const q = query(collection(db, path), where('email', '==', normalizedEmail), limit(1));
    const snap = await getDocs(q);
    if (!snap.empty) {
      const existingDoc = snap.docs[0];
      const existingData = existingDoc.data();
      if (!existingData.uid) {
        await updateDoc(doc(db, path, existingDoc.id), {
          uid: user.uid,
          displayName: (
            existingData.displayName ||
            user.displayName ||
            normalizedEmail.split('@')[0]
          ).slice(0, 120),
          updatedAt: serverTimestamp(),
        });
        const refreshed = await getDoc(doc(db, path, existingDoc.id));
        if (refreshed.exists()) return mapCounsellorDoc(refreshed.id, refreshed.data());
      }
      return mapCounsellorDoc(existingDoc.id, existingData);
    }
  } catch {
    // Proceed to direct UID profile creation
  }

  // 3. Auto-register counsellor profile keyed by Auth UID
  const initialStatus: AccountStatus = user.requireApproval ? 'pending' : 'active';
  const payload = {
    counsellorCode: generateShortCode('HS'),
    uid: user.uid,
    displayName: (user.displayName || normalizedEmail.split('@')[0] || 'Counsellor').slice(0, 120),
    username: '',
    email: normalizedEmail.slice(0, 200),
    phone: '',
    department: 'Admissions',
    role: 'counsellor' as const,
    status: initialStatus,
    assignedLanguages: ['en', 'hi'],
    totalSessions: 0,
    averageScore: 0,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, path, user.uid), payload);
    const created = await getDoc(doc(db, path, user.uid));
    return mapCounsellorDoc(created.id, created.data()!);
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `${path}/${user.uid}`);
  }
}

export async function updateOwnCounsellorProfile(
  counsellorDocId: string,
  uid: string,
  patch: {
    displayName: string;
    username?: string;
    email?: string;
    phone: string;
    department: string;
    assignedLanguages: LanguageCode[];
    previousUsername?: string;
  }
): Promise<void> {
  const clean: Record<string, unknown> = {
    displayName: patch.displayName.trim().slice(0, 120),
    phone: patch.phone.trim().slice(0, 30),
    department: patch.department.trim().slice(0, 100) || 'Admissions',
    assignedLanguages: patch.assignedLanguages.slice(0, 9),
    updatedAt: serverTimestamp(),
  };

  if (patch.username !== undefined) {
    const nextUsername = normalizeUsername(patch.username);
    const prevUsername = normalizeUsername(patch.previousUsername || '');
    if (nextUsername && nextUsername !== prevUsername) {
      await claimUsername(nextUsername, uid, patch.email);
      clean.username = nextUsername;
      if (prevUsername) {
        await releaseUsername(prevUsername);
      }
    }
  }

  try {
    await updateDoc(doc(db, 'counsellors', counsellorDocId), clean);
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `counsellors/${counsellorDocId}`);
  }
}

export async function updateAdminOwnUsername(
  uid: string,
  username: string,
  email?: string
): Promise<void> {
  const normalized = normalizeUsername(username);
  await claimUsername(normalized, uid, email);
  try {
    await updateDoc(doc(db, 'admins', uid), { username: normalized });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `admins/${uid}`);
  }
}

export async function fetchAllCounsellors(): Promise<CounsellorRecord[]> {
  const path = 'counsellors';
  try {
    const q = query(collection(db, path), orderBy('createdAt', 'desc'), limit(200));
    const snap = await getDocs(q);
    return snap.docs.map((d) => mapCounsellorDoc(d.id, d.data()));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function adminCreateCounsellor(input: {
  displayName: string;
  username?: string;
  email: string;
  password?: string;
  phone: string;
  department: string;
  assignedLanguages: LanguageCode[];
}): Promise<{ record: CounsellorRecord; authCreated: boolean; authNote?: string }> {
  const email = input.email.trim().toLowerCase();
  const normalizedUsername = input.username ? normalizeUsername(input.username) : '';
  let linkedUid = '';
  let authCreated = false;
  let authNote: string | undefined;

  if (normalizedUsername && !isValidUsernameFormat(normalizedUsername)) {
    throw new Error('Username must be 3–40 characters (letters, numbers, dots, underscores, or hyphens).');
  }

  if (input.password && input.password.trim().length >= 6) {
    try {
      const secondaryAuth = getSecondaryAuth();
      const cred = await createUserWithEmailAndPassword(secondaryAuth, email, input.password.trim());
      linkedUid = cred.user.uid;
      authCreated = true;
      try {
        await sendEmailVerification(cred.user);
        authNote = 'Counsellor account created! A verification link has been sent to their email for first login.';
      } catch {
        authNote = 'Counsellor account created. They may need to verify their email on first login.';
      }
      await secondarySignOut(secondaryAuth);
    } catch (err) {
      const raw = err instanceof Error ? err.message : String(err);
      if (raw.includes('operation-not-allowed')) {
        authNote =
          'Profile saved! To enable direct email/password sign-in, turn on Email/Password under Firebase Console > Authentication > Sign-in method.';
      } else {
        authNote = `Profile saved. Password login setup note: ${raw.slice(0, 120)}`;
      }
    }
  }

  const docId = linkedUid || `c-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
  if (normalizedUsername) {
    await claimUsername(normalizedUsername, linkedUid || docId, email);
  }

  const payload = {
    counsellorCode: generateShortCode('HS'),
    uid: linkedUid,
    displayName: input.displayName.trim().slice(0, 120),
    username: normalizedUsername,
    email: email.slice(0, 200),
    phone: input.phone.trim().slice(0, 30),
    department: input.department.trim().slice(0, 100) || 'Admissions',
    role: 'counsellor' as const,
    status: 'active' as const,
    assignedLanguages: input.assignedLanguages.slice(0, 9),
    totalSessions: 0,
    averageScore: 0,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, 'counsellors', docId), payload);
    const snap = await getDoc(doc(db, 'counsellors', docId));
    return { record: mapCounsellorDoc(snap.id, snap.data()!), authCreated, authNote };
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `counsellors/${docId}`);
  }
}

export async function adminUpdateCounsellor(
  counsellorId: string,
  patch: Partial<{
    displayName: string;
    username: string;
    email: string;
    phone: string;
    department: string;
    status: AccountStatus;
    assignedLanguages: LanguageCode[];
  }>
): Promise<void> {
  const clean: Record<string, unknown> = { updatedAt: serverTimestamp() };
  if (patch.displayName !== undefined) clean.displayName = patch.displayName.trim().slice(0, 120);
  if (patch.username !== undefined) clean.username = normalizeUsername(patch.username).slice(0, 40);
  if (patch.email !== undefined) clean.email = patch.email.trim().toLowerCase().slice(0, 200);
  if (patch.phone !== undefined) clean.phone = patch.phone.trim().slice(0, 30);
  if (patch.department !== undefined) clean.department = patch.department.trim().slice(0, 100);
  if (patch.status !== undefined) clean.status = patch.status;
  if (patch.assignedLanguages !== undefined) clean.assignedLanguages = patch.assignedLanguages.slice(0, 9);

  // Keep username lookup index synchronized when admin edits username or email
  if (patch.username !== undefined || patch.email !== undefined) {
    try {
      const existingSnap = await getDoc(doc(db, 'counsellors', counsellorId));
      if (existingSnap.exists()) {
        const existingData = existingSnap.data();
        const prevUsername = normalizeUsername(String(existingData.username || ''));
        const nextUsername =
          patch.username !== undefined ? normalizeUsername(patch.username) : prevUsername;
        const nextEmail =
          patch.email !== undefined
            ? patch.email.trim().toLowerCase()
            : String(existingData.email || '').trim().toLowerCase();
        const ownerUid = String(existingData.uid || counsellorId);
        if (nextUsername && nextEmail) {
          await claimUsername(nextUsername, ownerUid, nextEmail);
        }
        if (prevUsername && prevUsername !== nextUsername) {
          await releaseUsername(prevUsername);
        }
      }
    } catch (err) {
      if (err instanceof Error && err.message.toLowerCase().includes('username')) {
        throw err;
      }
    }
  }

  try {
    await updateDoc(doc(db, 'counsellors', counsellorId), clean);
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `counsellors/${counsellorId}`);
  }
}

export async function createOngoingVoiceSession(input: {
  counsellorUid: string;
  counsellorCode: string;
  counsellorName: string;
  categoryId: CategoryId;
  categoryLabel: string;
  courseName: string;
  language: LanguageCode;
  languageLabel: string;
  difficulty: DifficultyTier;
  studentName: string;
  personaLabel: string;
  voiceName: string;
}): Promise<{ sessionId: string; sessionCode: string; callStartTimeMs: number }> {
  const sessionId = `s-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
  const sessionCode = generateShortCode('SES');
  const callStartTimeMs = Math.max(0, Math.round(Date.now()));
  const cleanCounsellorName = (input.counsellorName || '').trim().slice(0, 120) || 'Counsellor';
  const cleanCourseName = (input.courseName || '').trim().slice(0, 120) || 'General Counselling';
  const payload = {
    sessionCode,
    counsellorUid: input.counsellorUid,
    counsellorCode: (input.counsellorCode || 'HS').trim().slice(0, 40),
    counsellorName: cleanCounsellorName,
    categoryId: input.categoryId,
    categoryLabel: (input.categoryLabel || '').trim().slice(0, 80),
    courseName: cleanCourseName,
    language: input.language,
    languageLabel: (input.languageLabel || 'English').trim().slice(0, 60),
    difficulty: input.difficulty,
    studentName: (input.studentName || 'Priyanka Shahane').trim().slice(0, 80),
    personaLabel: (input.personaLabel || 'Curious Student').trim().slice(0, 80),
    voiceName: (input.voiceName || 'Kore').trim().slice(0, 40),
    status: 'ongoing' as const,
    reportStatus: 'Call In Progress' as ReportStatus,
    reportAttempts: 0,
    callStartTimeMs,
    consentGiven: true,
    durationSeconds: 0,
    currentTurnCount: 0,
    lastCaption: '',
    transcript: [],
    coveredDomains: [],
    totalScore: 0,
    performanceLevel: 'In Progress',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, 'sessions', sessionId), payload);
    return { sessionId, sessionCode, callStartTimeMs };
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `sessions/${sessionId}`);
  }
}

export async function updateOngoingVoiceSession(
  sessionId: string,
  patch: {
    language?: LanguageCode;
    languageLabel?: string;
    difficulty?: DifficultyTier;
    status?: 'ongoing' | 'completed';
    reportStatus?: ReportStatus;
    reportError?: string;
    reportAttempts?: number;
    callEndTimeMs?: number;
    durationSeconds: number;
    currentTurnCount: number;
    lastCaption: string;
    transcript: TranscriptEntry[];
    coveredDomains: string[];
  }
): Promise<void> {
  const boundedTranscript = patch.transcript.slice(-80).map((t) => ({
    role: t.role,
    text: t.text.slice(0, 1200),
    language: t.language,
    timestamp: t.timestamp.slice(0, 30),
  }));

  const payload: Record<string, unknown> = {
    durationSeconds: Math.max(0, Math.min(14400, Math.round(patch.durationSeconds))),
    currentTurnCount: Math.max(0, Math.min(200, Math.round(patch.currentTurnCount))),
    lastCaption: patch.lastCaption.slice(0, 500),
    transcript: boundedTranscript,
    coveredDomains: patch.coveredDomains.slice(0, 12),
    updatedAt: serverTimestamp(),
  };
  if (patch.language) payload.language = patch.language;
  if (patch.languageLabel) payload.languageLabel = patch.languageLabel.slice(0, 60);
  if (patch.difficulty) payload.difficulty = patch.difficulty;
  if (patch.status) payload.status = patch.status;
  if (patch.reportStatus) payload.reportStatus = patch.reportStatus;
  if (patch.reportError !== undefined) payload.reportError = patch.reportError.slice(0, 500);
  if (patch.reportAttempts !== undefined) {
    payload.reportAttempts = Math.max(0, Math.min(20, Math.round(patch.reportAttempts)));
  }
  if (patch.callEndTimeMs !== undefined) {
    payload.callEndTimeMs = Math.max(0, Math.round(patch.callEndTimeMs));
  }

  try {
    await updateDoc(doc(db, 'sessions', sessionId), payload);
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `sessions/${sessionId}`);
  }
}

export async function updateSessionReportStatus(
  sessionId: string,
  patch: {
    reportStatus: ReportStatus;
    reportError?: string;
    reportAttempts?: number;
    callEndTimeMs?: number;
  }
): Promise<void> {
  const payload: Record<string, unknown> = {
    status: 'completed',
    reportStatus: patch.reportStatus,
    updatedAt: serverTimestamp(),
  };
  if (patch.reportError !== undefined) payload.reportError = patch.reportError.slice(0, 500);
  if (patch.reportAttempts !== undefined) {
    payload.reportAttempts = Math.max(0, Math.min(20, Math.round(patch.reportAttempts)));
  }
  if (patch.callEndTimeMs !== undefined) {
    payload.callEndTimeMs = Math.max(0, Math.round(patch.callEndTimeMs));
  }
  try {
    await updateDoc(doc(db, 'sessions', sessionId), payload);
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `sessions/${sessionId}`);
  }
}

export async function saveEvaluatedSession(
  sessionId: string,
  counsellorId: string,
  payload: {
    durationSeconds: number;
    callEndTimeMs: number;
    reportAttempts: number;
    transcript: TranscriptEntry[];
    coveredDomains: string[];
    report: StandardizedEvaluationReport;
  }
): Promise<boolean> {
  // Duplicate guard: verify report has not already been generated
  try {
    const existingSnap = await getDoc(doc(db, 'sessions', sessionId));
    if (existingSnap.exists()) {
      const existingData = existingSnap.data();
      if (existingData.status === 'evaluated' && existingData.reportStatus === 'Report Generated') {
        return false; // Already finalized once; do not duplicate
      }
    }
  } catch {
    // Proceed with atomic rule-enforced update
  }

  const boundedTranscript = payload.transcript.slice(-80).map((t) => ({
    role: t.role,
    text: t.text.slice(0, 1200),
    language: t.language,
    timestamp: t.timestamp.slice(0, 30),
  }));

  const lastCaption = boundedTranscript.length
    ? boundedTranscript[boundedTranscript.length - 1].text.slice(0, 500)
    : '';

  try {
    await updateDoc(doc(db, 'sessions', sessionId), {
      status: 'evaluated',
      reportStatus: 'Report Generated',
      reportError: '',
      reportAttempts: Math.max(1, Math.min(20, Math.round(payload.reportAttempts))),
      callEndTimeMs: Math.max(0, Math.round(payload.callEndTimeMs)),
      durationSeconds: Math.max(0, Math.min(14400, Math.round(payload.durationSeconds))),
      currentTurnCount: boundedTranscript.length,
      lastCaption,
      transcript: boundedTranscript,
      coveredDomains: payload.coveredDomains.slice(0, 12),
      totalScore: Math.max(0, Math.min(100, Math.round(payload.report.totalScore))),
      performanceLevel: payload.report.performanceLevel.slice(0, 40),
      englishReport: payload.report,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `sessions/${sessionId}`);
  }

  // Recalculate counsellor summary stats safely (non-blocking)
  try {
    const cSnap = await getDoc(doc(db, 'counsellors', counsellorId));
    if (cSnap.exists()) {
      const prevCount = Number(cSnap.data().totalSessions) || 0;
      const prevAvg = Number(cSnap.data().averageScore) || 0;
      const nextCount = prevCount + 1;
      const nextAvg = Number(
        ((prevAvg * prevCount + payload.report.totalScore) / nextCount).toFixed(1)
      );
      await updateDoc(doc(db, 'counsellors', counsellorId), {
        totalSessions: nextCount,
        averageScore: nextAvg,
        updatedAt: serverTimestamp(),
      });
    }
  } catch {
    // Non-blocking stat refresh
  }

  return true;
}

export async function fetchCounsellorSessions(uid: string): Promise<VoiceSessionRecord[]> {
  try {
    const q = query(
      collection(db, 'sessions'),
      where('counsellorUid', '==', uid),
      orderBy('createdAt', 'desc'),
      limit(100)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => mapSessionDoc(d.id, d.data()));
  } catch {
    try {
      const qFallback = query(
        collection(db, 'sessions'),
        where('counsellorUid', '==', uid),
        limit(100)
      );
      const snap = await getDocs(qFallback);
      return snap.docs
        .map((d) => mapSessionDoc(d.id, d.data()))
        .sort((a, b) => b.createdAtMs - a.createdAtMs);
    } catch (innerErr) {
      handleFirestoreError(innerErr, OperationType.LIST, 'sessions');
    }
  }
}

export async function fetchAllSessionsForAdmin(): Promise<VoiceSessionRecord[]> {
  try {
    const q = query(collection(db, 'sessions'), orderBy('createdAt', 'desc'), limit(200));
    const snap = await getDocs(q);
    return snap.docs.map((d) => mapSessionDoc(d.id, d.data()));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'sessions');
  }
}

export async function adminDeleteSession(sessionId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'sessions', sessionId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `sessions/${sessionId}`);
  }
}

export const DEFAULT_PLATFORM_SETTINGS: PlatformSettings = {
  maxSessionMinutes: 15,
  maxTurnsPerSession: 30,
  defaultDifficulty: 'Intermediate',
  requireConsent: true,
  requireCounsellorApproval: false,
  consentNotice:
    'This training call captures your spoken audio transcript and session metrics solely for Higher.Study counsellor evaluation and quality training.',
};

export async function fetchPlatformSettings(): Promise<PlatformSettings> {
  try {
    const snap = await getDoc(doc(db, 'appSettings', 'global'));
    if (!snap.exists()) return DEFAULT_PLATFORM_SETTINGS;
    const d = snap.data();
    return {
      maxSessionMinutes: Number(d.maxSessionMinutes) || 15,
      maxTurnsPerSession: Number(d.maxTurnsPerSession) || 30,
      defaultDifficulty: (d.defaultDifficulty || 'Intermediate') as DifficultyTier,
      requireConsent: Boolean(d.requireConsent),
      requireCounsellorApproval: Boolean(d.requireCounsellorApproval),
      consentNotice: String(d.consentNotice || DEFAULT_PLATFORM_SETTINGS.consentNotice),
    };
  } catch {
    return DEFAULT_PLATFORM_SETTINGS;
  }
}

export async function savePlatformSettings(settings: PlatformSettings): Promise<void> {
  try {
    await setDoc(doc(db, 'appSettings', 'global'), {
      maxSessionMinutes: Math.max(1, Math.min(120, Math.round(settings.maxSessionMinutes))),
      maxTurnsPerSession: Math.max(2, Math.min(80, Math.round(settings.maxTurnsPerSession))),
      defaultDifficulty: settings.defaultDifficulty,
      requireConsent: settings.requireConsent,
      requireCounsellorApproval: Boolean(settings.requireCounsellorApproval),
      consentNotice: settings.consentNotice.slice(0, 600),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, 'appSettings/global');
  }
}

export async function fetchCounsellorPreferences(uid: string): Promise<CounsellorPreferences> {
  const defaults: CounsellorPreferences = {
    defaultLanguage: 'en',
    defaultCategoryId: 'science_medical',
    showCaptions: true,
  };
  try {
    const snap = await getDoc(doc(db, 'counsellorSettings', uid));
    if (!snap.exists()) return defaults;
    const d = snap.data();
    return {
      defaultLanguage: (d.defaultLanguage || 'en') as LanguageCode,
      defaultCategoryId: (d.defaultCategoryId || 'science_medical') as CategoryId,
      showCaptions: d.showCaptions !== false,
    };
  } catch {
    return defaults;
  }
}

export async function saveCounsellorPreferences(
  uid: string,
  prefs: CounsellorPreferences
): Promise<void> {
  try {
    await setDoc(doc(db, 'counsellorSettings', uid), {
      uid,
      defaultLanguage: prefs.defaultLanguage,
      defaultCategoryId: prefs.defaultCategoryId,
      showCaptions: prefs.showCaptions,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `counsellorSettings/${uid}`);
  }
}

export function slugifyCategoryId(label: string): string {
  const slug = label
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 60);
  if (slug.length >= 2) return slug;
  return `cat_${Date.now().toString(36)}`;
}

export function mergeWithDefaultCategories(
  stored: Array<EducationalCategory & { isDefault?: boolean }>
): EducationalCategory[] {
  const overrideMap = new Map<string, EducationalCategory>();
  const customList: EducationalCategory[] = [];
  const defaultIds = new Set(EDUCATIONAL_CATEGORIES.map((c) => c.id));

  for (const item of stored) {
    if (defaultIds.has(item.id)) {
      overrideMap.set(item.id, item);
    } else {
      customList.push(item);
    }
  }

  const mergedDefaults = EDUCATIONAL_CATEGORIES.map((def) => overrideMap.get(def.id) ?? def);
  return [...mergedDefaults, ...customList];
}

export async function fetchAllCategories(): Promise<EducationalCategory[]> {
  try {
    const q = query(collection(db, 'categories'), limit(100));
    const snap = await getDocs(q);
    if (snap.empty) return EDUCATIONAL_CATEGORIES;
    const stored: EducationalCategory[] = snap.docs
      .map((d) => {
        const data = d.data();
        const courses = Array.isArray(data.courses)
          ? data.courses.map((c) => String(c).trim()).filter(Boolean).slice(0, 80)
          : [];
        if (courses.length === 0) return null;
        return {
          id: String(data.id || d.id),
          label: String(data.label || d.id).slice(0, 80),
          shortLabel: String(data.shortLabel || data.label || d.id).slice(0, 40),
          description: String(data.description || '').slice(0, 240),
          courses,
          sampleExams: Array.isArray(data.sampleExams)
            ? data.sampleExams.map((e) => String(e).trim()).filter(Boolean).slice(0, 30)
            : [],
        };
      })
      .filter((x): x is EducationalCategory => x !== null);
    return mergeWithDefaultCategories(stored);
  } catch {
    return EDUCATIONAL_CATEGORIES;
  }
}

export async function saveCategoryRecord(
  category: EducationalCategory,
  isDefault: boolean
): Promise<EducationalCategory> {
  const cleanId = slugifyCategoryId(category.id || category.label);
  const cleanLabel = category.label.trim().slice(0, 80);
  if (cleanLabel.length < 2) {
    throw new Error('Category name must be at least 2 characters.');
  }
  const cleanShortLabel = (category.shortLabel.trim() || cleanLabel).slice(0, 40);
  const cleanDescription = category.description.trim().slice(0, 240);
  const cleanCourses = Array.from(
    new Set(
      category.courses
        .map((c) => c.trim().slice(0, 80))
        .filter(Boolean)
    )
  ).slice(0, 80);
  if (cleanCourses.length === 0) {
    throw new Error('Please add at least one course to this category.');
  }
  const cleanExams = Array.from(
    new Set(
      category.sampleExams
        .map((e) => e.trim().slice(0, 60))
        .filter(Boolean)
    )
  ).slice(0, 30);

  const normalized: EducationalCategory = {
    id: cleanId,
    label: cleanLabel,
    shortLabel: cleanShortLabel,
    description: cleanDescription,
    courses: cleanCourses,
    sampleExams: cleanExams,
  };

  try {
    await setDoc(doc(db, 'categories', cleanId), {
      ...normalized,
      isDefault,
      updatedAt: serverTimestamp(),
    });
    return normalized;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `categories/${cleanId}`);
  }
}

export async function deleteCategoryRecord(categoryId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'categories', categoryId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `categories/${categoryId}`);
  }
}

export { mapSessionDoc };
