import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  onAuthStateChanged,
  reload,
  sendEmailVerification,
  signOut,
  type User,
} from 'firebase/auth';
import {
  Activity,
  AlertCircle,
  BarChart3,
  CheckCircle2,
  ClipboardList,
  Clock,
  FileDown,
  FileText,
  FolderPlus,
  History,
  LayoutDashboard,
  Loader2,
  LogOut,
  Menu,
  Mic,
  Settings,
  ShieldAlert,
  UserCircle,
  Users,
  X,
} from 'lucide-react';
import { AdminDashboardView } from './components/AdminDashboardView';
import { BrandLogo } from './components/BrandLogo';
import { CallReportsView } from './components/CallReportsView';
import { CategoriesView } from './components/CategoriesView';
import { CounsellorDashboardView } from './components/CounsellorDashboardView';
import { CounsellorsView } from './components/CounsellorsView';
import { LiveMonitoringView } from './components/LiveMonitoringView';
import { LoginView } from './components/LoginView';
import { PdfDownloadsView } from './components/PdfDownloadsView';
import { PdfPreviewModal } from './components/PdfPreviewModal';
import { PerformanceReportView } from './components/PerformanceReportView';
import { ProfileView } from './components/ProfileView';
import { SessionHistoryView } from './components/SessionHistoryView';
import { SettingsView } from './components/SettingsView';
import { VoiceAgentStudio } from './components/VoiceAgentStudio';
import {
  CATEGORY_MAP,
  detectDomainsFromText,
  EDUCATIONAL_CATEGORIES,
  LANGUAGE_MAP,
  pickRandomScenario,
  STUDENT_PERSONAS,
} from './data/catalog';
import {
  checkIsAdminUser,
  createOngoingVoiceSession,
  DEFAULT_PLATFORM_SETTINGS,
  ensureCounsellorProfile,
  fetchAdminProfile,
  fetchAllAdmins,
  fetchAllCategories,
  fetchAllCounsellors,
  fetchAllSessionsForAdmin,
  fetchCounsellorPreferences,
  fetchCounsellorSessions,
  fetchPlatformSettings,
  normalizeUsername,
  saveEvaluatedSession,
  syncUsernameEmailIfMissing,
  updateOngoingVoiceSession,
  updateSessionReportStatus,
} from './lib/dataService';
import { auth, testConnection } from './lib/firebase';
import { LiveVoiceClient } from './lib/liveVoiceClient';
import type {
  AdminAccountRecord,
  CallStatus,
  CategoryId,
  CounsellorPreferences,
  CounsellorRecord,
  DifficultyTier,
  EducationalCategory,
  LanguageCode,
  PlatformSettings,
  PortalPage,
  StandardizedEvaluationReport,
  StudentPersonaProfile,
  TranscriptEntry,
  VoiceSessionRecord,
} from './types/domain';

const DEFAULT_PREFERENCES: CounsellorPreferences = {
  defaultLanguage: 'en',
  defaultCategoryId: 'science_medical',
  showCaptions: true,
};

const PAGE_TITLES: Record<PortalPage, string> = {
  admin_dashboard: 'Admin Dashboard',
  live_monitoring: 'Live Monitoring',
  call_reports: 'Call Reports',
  counsellors: 'Users & Counsellors',
  categories: 'Categories & Courses',
  counsellor_dashboard: 'Counsellor Dashboard',
  voice_agent: 'AI Voice Agent',
  my_reports: 'My Call Reports',
  session_history: 'Session History',
  performance_reports: 'Performance Report',
  pdf_downloads: 'PDF Downloads',
  profile: 'My Profile',
  settings: 'Settings',
};

function formatTimeNow(): string {
  return new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

function readableError(err: unknown): string {
  if (err instanceof Error) {
    try {
      const parsed = JSON.parse(err.message);
      if (parsed?.error) return String(parsed.error);
    } catch {
      // Plain error message
    }
    return err.message;
  }
  return 'An unexpected error occurred.';
}

const PORTAL_STORAGE_KEY = 'higher_study_portal_mode';

function readStoredPortal(): 'counsellor' | 'admin' | null {
  try {
    const val = window.sessionStorage.getItem(PORTAL_STORAGE_KEY);
    return val === 'counsellor' || val === 'admin' ? val : null;
  } catch {
    return null;
  }
}

function writeStoredPortal(portal: 'counsellor' | 'admin' | null): void {
  try {
    if (portal) window.sessionStorage.setItem(PORTAL_STORAGE_KEY, portal);
    else window.sessionStorage.removeItem(PORTAL_STORAGE_KEY);
  } catch {
    // Ignore storage unavailability
  }
}

interface ReportNotification {
  status: 'generating' | 'generated' | 'failed';
  message: string;
  sessionId?: string;
  sessionRecord?: VoiceSessionRecord;
}

export default function App() {
  // Auth & Role Gate
  const [authReady, setAuthReady] = useState(false);
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [requestedPortal, setRequestedPortal] = useState<'counsellor' | 'admin' | null>(() =>
    readStoredPortal()
  );
  const [isAdmin, setIsAdmin] = useState(false);
  const [adminAccessDenied, setAdminAccessDenied] = useState(false);
  const [counsellorProfile, setCounsellorProfile] = useState<CounsellorRecord | null>(null);
  const [authError, setAuthError] = useState<string | null>(null);
  const [loadingWorkspace, setLoadingWorkspace] = useState(false);
  const [workspaceError, setWorkspaceError] = useState<string | null>(null);
  const [verificationNotice, setVerificationNotice] = useState<string | null>(null);

  // Navigation & Responsive Drawer
  const [activePage, setActivePage] = useState<PortalPage>('counsellor_dashboard');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  // Platform Data
  const [platformSettings, setPlatformSettings] = useState<PlatformSettings>(
    DEFAULT_PLATFORM_SETTINGS
  );
  const [categories, setCategories] = useState<EducationalCategory[]>(EDUCATIONAL_CATEGORIES);
  const [preferences, setPreferences] = useState<CounsellorPreferences>(DEFAULT_PREFERENCES);
  const [admins, setAdmins] = useState<AdminAccountRecord[]>([]);
  const [counsellors, setCounsellors] = useState<CounsellorRecord[]>([]);
  const [sessions, setSessions] = useState<VoiceSessionRecord[]>([]);
  const [selectedReportSession, setSelectedReportSession] = useState<VoiceSessionRecord | null>(
    null
  );

  // PDF Preview Modal State
  const [previewSession, setPreviewSession] = useState<VoiceSessionRecord | null>(null);
  const [showCombinedPdf, setShowCombinedPdf] = useState(false);

  // Background Report Pipeline Notifications & Retry Tracking
  const [reportNotification, setReportNotification] = useState<ReportNotification | null>(null);
  const [retryingIds, setRetryingIds] = useState<Set<string>>(() => new Set());
  const [lastFailedSessionId, setLastFailedSessionId] = useState<string | null>(null);

  // AI Voice Agent State
  const [categoryId, setCategoryId] = useState<CategoryId>('science_medical');
  const [courseName, setCourseName] = useState<string>(EDUCATIONAL_CATEGORIES[0].courses[0]);
  const [language, setLanguage] = useState<LanguageCode>('en');
  const [difficulty, setDifficulty] = useState<DifficultyTier>('Intermediate');
  const [persona, setPersona] = useState<StudentPersonaProfile>(STUDENT_PERSONAS[0]);
  const [consentAccepted, setConsentAccepted] = useState(false);

  const [callStatus, setCallStatus] = useState<CallStatus>('idle');
  const [isMuted, setIsMuted] = useState(false);
  const [callSeconds, setCallSeconds] = useState(0);
  const [micLevel, setMicLevel] = useState(0);
  const [outputLevel, setOutputLevel] = useState(0);
  const [liveCaptionSpeaker, setLiveCaptionSpeaker] = useState<'student' | 'counsellor' | null>(
    null
  );
  const [liveCaptionText, setLiveCaptionText] = useState('');
  const [transcript, setTranscript] = useState<TranscriptEntry[]>([]);
  const [coveredDomains, setCoveredDomains] = useState<string[]>([]);
  const [isEndingCall, setIsEndingCall] = useState(false);
  const [voiceError, setVoiceError] = useState<string | null>(null);

  // Refs for live WebSocket callbacks, duplicate guard & username verification
  const requestedPortalRef = useRef<'counsellor' | 'admin' | null>(readStoredPortal());
  const expectedUsernameRef = useRef<string | undefined>(undefined);
  const isRegisteringRef = useRef(false);
  const endingSessionIdsRef = useRef<Set<string>>(new Set());
  const voiceClientRef = useRef<LiveVoiceClient | null>(null);
  const timerRef = useRef<number | null>(null);
  const activeSessionMetaRef = useRef<{
    sessionId: string;
    sessionCode: string;
    callStartTimeMs: number;
  } | null>(null);
  const transcriptRef = useRef<TranscriptEntry[]>([]);
  const coveredDomainsRef = useRef<string[]>([]);
  const callSecondsRef = useRef<number>(0);
  const callStatusRef = useRef<CallStatus>('idle');
  const languageRef = useRef<LanguageCode>('en');
  const difficultyRef = useRef<DifficultyTier>('Intermediate');
  const lastSyncMsRef = useRef<number>(0);
  const syncTimerRef = useRef<number | null>(null);
  const limitReachedRef = useRef<boolean>(false);

  requestedPortalRef.current = requestedPortal;
  transcriptRef.current = transcript;
  coveredDomainsRef.current = coveredDomains;
  callSecondsRef.current = callSeconds;
  callStatusRef.current = callStatus;
  languageRef.current = language;
  difficultyRef.current = difficulty;

  // Connectivity smoke check once on mount + cleanup on unmount
  useEffect(() => {
    void testConnection();
    return () => {
      if (timerRef.current) window.clearInterval(timerRef.current);
      if (syncTimerRef.current) window.clearTimeout(syncTimerRef.current);
      voiceClientRef.current?.stop();
    };
  }, []);

  const stopTimer = useCallback(() => {
    if (timerRef.current) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  const clearPendingSync = useCallback(() => {
    if (syncTimerRef.current) {
      window.clearTimeout(syncTimerRef.current);
      syncTimerRef.current = null;
    }
  }, []);

  const pushOngoingSnapshot = useCallback(async (statusOverride?: 'ongoing' | 'completed') => {
    const meta = activeSessionMetaRef.current;
    if (!meta) return;
    const items = transcriptRef.current;
    const last = items.length ? items[items.length - 1].text : '';
    lastSyncMsRef.current = Date.now();
    try {
      await updateOngoingVoiceSession(meta.sessionId, {
        language: languageRef.current,
        languageLabel: (LANGUAGE_MAP[languageRef.current] ?? LANGUAGE_MAP.en).label,
        difficulty: difficultyRef.current,
        status: statusOverride ?? 'ongoing',
        reportStatus: statusOverride === 'completed' ? 'Call Ended' : 'Call In Progress',
        durationSeconds: callSecondsRef.current,
        currentTurnCount: items.length,
        lastCaption: last.slice(-480),
        transcript: items,
        coveredDomains: coveredDomainsRef.current,
      });
    } catch {
      // Non-blocking background sync
    }
  }, []);

  const scheduleThrottledSync = useCallback(
    (forceImmediate = false) => {
      if (!activeSessionMetaRef.current) return;
      const elapsed = Date.now() - lastSyncMsRef.current;
      if (forceImmediate || elapsed >= 3000) {
        clearPendingSync();
        void pushOngoingSnapshot();
      } else if (!syncTimerRef.current) {
        syncTimerRef.current = window.setTimeout(() => {
          syncTimerRef.current = null;
          void pushOngoingSnapshot();
        }, Math.max(400, 3000 - elapsed));
      }
    },
    [clearPendingSync, pushOngoingSnapshot]
  );

  const stopVoiceClient = useCallback(() => {
    stopTimer();
    clearPendingSync();
    voiceClientRef.current?.stop();
    voiceClientRef.current = null;
  }, [clearPendingSync, stopTimer]);

  const startTimer = useCallback(() => {
    stopTimer();
    timerRef.current = window.setInterval(() => {
      setCallSeconds((prev) => {
        const next = prev + 1;
        callSecondsRef.current = next;
        return next;
      });
    }, 1000);
  }, [stopTimer]);

  const refreshAdminData = useCallback(async () => {
    const [allCounsellors, allSessions, allAdmins] = await Promise.all([
      fetchAllCounsellors(),
      fetchAllSessionsForAdmin(),
      fetchAllAdmins().catch(() => [] as AdminAccountRecord[]),
    ]);
    setCounsellors(allCounsellors);
    setSessions(allSessions);
    setAdmins(allAdmins);
  }, []);

  const refreshCounsellorData = useCallback(async (uid: string) => {
    const ownSessions = await fetchCounsellorSessions(uid);
    setSessions(ownSessions);
  }, []);

  const handleRefresh = useCallback(async () => {
    if (!currentUser) return;
    if (isAdmin) {
      await refreshAdminData();
    } else {
      await refreshCounsellorData(currentUser.uid);
    }
  }, [currentUser, isAdmin, refreshAdminData, refreshCounsellorData]);

  // Core Automatic Evaluation Runner (navigation-safe, duplicate-safe, retry-safe)
  const runEvaluationPipeline = useCallback(
    async (params: {
      sessionId: string;
      sessionCode: string;
      counsellorDocId: string;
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
      callStartTimeMs: number;
      callEndTimeMs: number;
      durationSeconds: number;
      transcript: TranscriptEntry[];
      coveredDomains: string[];
      attemptNumber: number;
    }) => {
      // Strict duplicate prevention lock per sessionId
      if (endingSessionIdsRef.current.has(params.sessionId)) {
        return;
      }
      endingSessionIdsRef.current.add(params.sessionId);

      setRetryingIds((prev) => new Set(prev).add(params.sessionId));
      setLastFailedSessionId(null);
      setReportNotification({
        status: 'generating',
        sessionId: params.sessionId,
        message: `Generating evaluation report for ${params.sessionCode}...`,
      });

      const cleanTranscript = params.transcript.filter((m) => m.text.trim().length > 0);
      const counsellorTurns = cleanTranscript.filter((m) => m.role === 'counsellor').length;

      try {
        // 1. Persist call end + transcript + pending state immediately
        await updateOngoingVoiceSession(params.sessionId, {
          language: params.language,
          languageLabel: params.languageLabel,
          difficulty: params.difficulty,
          status: 'completed',
          reportStatus: 'Report Generation Pending',
          reportError: '',
          reportAttempts: params.attemptNumber,
          callEndTimeMs: params.callEndTimeMs,
          durationSeconds: params.durationSeconds,
          currentTurnCount: cleanTranscript.length,
          lastCaption: cleanTranscript[cleanTranscript.length - 1]?.text.slice(-480) || '',
          transcript: cleanTranscript,
          coveredDomains: params.coveredDomains,
        });

        if (counsellorTurns === 0) {
          throw new Error(
            'No counsellor speech was recorded during this call, so an evaluation score cannot be calculated.'
          );
        }

        // 2. Move to Report Generating
        await updateSessionReportStatus(params.sessionId, {
          reportStatus: 'Report Generating',
          reportError: '',
          reportAttempts: params.attemptNumber,
          callEndTimeMs: params.callEndTimeMs,
        });

        // 3. Call backend AI evaluation endpoint
        const response = await fetch('/api/roleplay/evaluate', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            messages: cleanTranscript.map((m) => ({
              role: m.role,
              text: m.text,
              language: m.language,
            })),
            categoryLabel: params.categoryLabel,
            courseName: params.courseName,
            languageLabel: params.languageLabel,
            difficulty: params.difficulty,
            personaLabel: params.personaLabel,
          }),
        });

        const data = await response.json();
        if (!response.ok) {
          throw new Error(data?.error || `Evaluation failed with status ${response.status}.`);
        }

        const report = data as StandardizedEvaluationReport;

        // 4. Save finalized report ONCE (Firestore rules + pre-check prevent duplicates)
        await saveEvaluatedSession(params.sessionId, params.counsellorDocId, {
          durationSeconds: params.durationSeconds,
          callEndTimeMs: params.callEndTimeMs,
          reportAttempts: params.attemptNumber,
          transcript: cleanTranscript,
          coveredDomains: params.coveredDomains,
          report,
        });

        const fallbackRecord: VoiceSessionRecord = {
          id: params.sessionId,
          sessionCode: params.sessionCode,
          counsellorUid: params.counsellorUid,
          counsellorCode: params.counsellorCode,
          counsellorName: params.counsellorName,
          categoryId: params.categoryId,
          categoryLabel: params.categoryLabel,
          courseName: params.courseName,
          language: params.language,
          languageLabel: params.languageLabel,
          difficulty: params.difficulty,
          studentName: params.studentName,
          personaLabel: params.personaLabel,
          voiceName: params.voiceName,
          status: 'evaluated',
          reportStatus: 'Report Generated',
          reportAttempts: params.attemptNumber,
          callStartTimeMs: params.callStartTimeMs,
          callEndTimeMs: params.callEndTimeMs,
          consentGiven: true,
          durationSeconds: params.durationSeconds,
          currentTurnCount: cleanTranscript.length,
          lastCaption: cleanTranscript[cleanTranscript.length - 1]?.text || '',
          transcript: cleanTranscript,
          coveredDomains: params.coveredDomains,
          totalScore: report.totalScore,
          performanceLevel: report.performanceLevel,
          englishReport: report,
          createdAtMs: params.callStartTimeMs,
          updatedAtMs: Date.now(),
        };

        // Refresh records silently so both dashboards stay current
        let resolvedRecord = fallbackRecord;
        if (currentUser) {
          try {
            const latestList = isAdmin
              ? await fetchAllSessionsForAdmin()
              : await fetchCounsellorSessions(currentUser.uid);
            setSessions(latestList);
            resolvedRecord = latestList.find((s) => s.id === params.sessionId) ?? fallbackRecord;
          } catch {
            // Keep fallback record ready for viewing
          }
        }

        setSelectedReportSession(resolvedRecord);
        setReportNotification({
          status: 'generated',
          sessionId: params.sessionId,
          sessionRecord: resolvedRecord,
          message: `Report generated for ${params.sessionCode} — Score: ${report.totalScore}/100 (${report.performanceLevel}).`,
        });
      } catch (err) {
        const errMsg = readableError(err);
        setLastFailedSessionId(params.sessionId);
        try {
          await updateSessionReportStatus(params.sessionId, {
            reportStatus: 'Report Generation Failed',
            reportError: errMsg,
            reportAttempts: params.attemptNumber,
            callEndTimeMs: params.callEndTimeMs,
          });
        } catch {
          // Safe to surface UI error even if DB update is transient
        }
        await handleRefresh().catch(() => undefined);
        setReportNotification({
          status: 'failed',
          sessionId: params.sessionId,
          message: `Report generation failed for ${params.sessionCode}: ${errMsg}`,
        });
      } finally {
        endingSessionIdsRef.current.delete(params.sessionId);
        setRetryingIds((prev) => {
          const next = new Set(prev);
          next.delete(params.sessionId);
          return next;
        });
      }
    },
    [currentUser, handleRefresh, isAdmin]
  );

  const handleEndCall = useCallback(async () => {
    const meta = activeSessionMetaRef.current;
    if (isEndingCall || (meta && endingSessionIdsRef.current.has(meta.sessionId))) {
      return;
    }

    setIsEndingCall(true);
    setVoiceError(null);
    stopVoiceClient();
    setCallStatus('ended');

    const snapshot = [...transcriptRef.current];
    const domainsSnapshot = [...coveredDomainsRef.current];
    const finalDuration = callSecondsRef.current;
    const callEndTimeMs = Date.now();
    const activeCat =
      categories.find((c) => c.id === categoryId) ??
      CATEGORY_MAP[categoryId] ??
      categories[0] ??
      EDUCATIONAL_CATEGORIES[0];
    const activeLang = LANGUAGE_MAP[languageRef.current] ?? LANGUAGE_MAP.en;

    // Clear active meta immediately so subsequent taps can't re-end the same call
    activeSessionMetaRef.current = null;
    setIsEndingCall(false);

    if (!meta || !currentUser || !counsellorProfile) {
      return;
    }

    // Fire automatic evaluation independently of active page navigation
    void runEvaluationPipeline({
      sessionId: meta.sessionId,
      sessionCode: meta.sessionCode,
      counsellorDocId: counsellorProfile.id,
      counsellorUid: currentUser.uid,
      counsellorCode: counsellorProfile.counsellorCode,
      counsellorName: counsellorProfile.displayName,
      categoryId: activeCat.id,
      categoryLabel: activeCat.label,
      courseName,
      language: activeLang.code,
      languageLabel: activeLang.label,
      difficulty: difficultyRef.current,
      studentName: persona.studentName,
      personaLabel: persona.label,
      voiceName: persona.voiceName,
      callStartTimeMs: meta.callStartTimeMs,
      callEndTimeMs,
      durationSeconds: finalDuration,
      transcript: snapshot,
      coveredDomains: domainsSnapshot,
      attemptNumber: 1,
    });
  }, [
    categories,
    categoryId,
    counsellorProfile,
    courseName,
    currentUser,
    isEndingCall,
    persona.label,
    persona.studentName,
    persona.voiceName,
    runEvaluationPipeline,
    stopVoiceClient,
  ]);

  const handleRetryReport = useCallback(
    (session: VoiceSessionRecord) => {
      if (endingSessionIdsRef.current.has(session.id)) return;
      if (session.status === 'evaluated' && session.reportStatus === 'Report Generated') return;
      const counsellorDocId =
        isAdmin
          ? counsellors.find((c) => c.uid === session.counsellorUid)?.id || session.counsellorUid
          : counsellorProfile?.id || session.counsellorUid;

      void runEvaluationPipeline({
        sessionId: session.id,
        sessionCode: session.sessionCode,
        counsellorDocId,
        counsellorUid: session.counsellorUid,
        counsellorCode: session.counsellorCode,
        counsellorName: session.counsellorName,
        categoryId: session.categoryId,
        categoryLabel: session.categoryLabel,
        courseName: session.courseName,
        language: session.language,
        languageLabel: session.languageLabel,
        difficulty: session.difficulty,
        studentName: session.studentName,
        personaLabel: session.personaLabel,
        voiceName: session.voiceName,
        callStartTimeMs: session.callStartTimeMs || session.createdAtMs,
        callEndTimeMs: session.callEndTimeMs || Date.now(),
        durationSeconds: session.durationSeconds,
        transcript: session.transcript,
        coveredDomains: session.coveredDomains,
        attemptNumber: (session.reportAttempts || 1) + 1,
      });
    },
    [counsellorProfile, counsellors, isAdmin, runEvaluationPipeline]
  );

  // Enforce soft max session duration — auto-ends call and auto-generates report
  useEffect(() => {
    const isActive =
      callStatus === 'connecting' || callStatus === 'listening' || callStatus === 'speaking';
    if (!isActive || limitReachedRef.current) return;
    const maxSec = Math.max(60, platformSettings.maxSessionMinutes * 60);
    if (callSeconds >= maxSec) {
      limitReachedRef.current = true;
      setVoiceError(
        `Session time limit (${platformSettings.maxSessionMinutes} min) reached. Ending call and generating your report automatically.`
      );
      void handleEndCall();
    }
  }, [callSeconds, callStatus, handleEndCall, platformSettings.maxSessionMinutes]);

  // Enforce soft max exchanges limit — auto-ends call and auto-generates report
  useEffect(() => {
    const isActive = callStatus === 'listening' || callStatus === 'speaking';
    if (!isActive || limitReachedRef.current) return;
    if (transcript.length >= platformSettings.maxTurnsPerSession * 2) {
      limitReachedRef.current = true;
      setVoiceError(
        `Configured exchange limit (${platformSettings.maxTurnsPerSession} exchanges) reached. Ending call and generating your report automatically.`
      );
      void handleEndCall();
    }
  }, [callStatus, handleEndCall, platformSettings.maxTurnsPerSession, transcript.length]);

  const bootstrapSignedInUser = useCallback(
    async (user: User, portalChoice: 'counsellor' | 'admin' | null) => {
      setLoadingWorkspace(true);
      setWorkspaceError(null);
      setAdminAccessDenied(false);

      const expectedUsername = expectedUsernameRef.current;
      expectedUsernameRef.current = undefined;

      try {
        const [settingsData, prefsData, categoriesData] = await Promise.all([
          fetchPlatformSettings(),
          fetchCounsellorPreferences(user.uid),
          fetchAllCategories(),
        ]);
        setPlatformSettings(settingsData);
        setCategories(categoriesData);
        setPreferences(prefsData);
        setLanguage(prefsData.defaultLanguage);
        const resolvedCat =
          categoriesData.find((c) => c.id === prefsData.defaultCategoryId) ??
          CATEGORY_MAP[prefsData.defaultCategoryId] ??
          categoriesData[0] ??
          EDUCATIONAL_CATEGORIES[0];
        setCategoryId(resolvedCat.id);
        setCourseName(resolvedCat.courses[0] || 'General Counselling');
        setDifficulty(settingsData.defaultDifficulty);

        if (!user.emailVerified) {
          setIsAdmin(false);
          setCounsellorProfile(null);
          return;
        }

        // Ensure the ID token reflects the verified email claim before Firestore writes
        try {
          const tokenResult = await user.getIdTokenResult();
          if (!tokenResult.claims.email_verified) {
            await user.getIdToken(true);
          }
        } catch {
          // Proceed safely if token is already valid
        }

        // Strict portal separation
        let openAsAdmin = false;
        if (portalChoice === 'counsellor') {
          openAsAdmin = false;
        } else if (portalChoice === 'admin') {
          const userIsAdmin = await checkIsAdminUser(user.uid, user.email, user.emailVerified);
          if (!userIsAdmin) {
            setIsAdmin(false);
            setCounsellorProfile(null);
            setSessions([]);
            setCounsellors([]);
            setAdminAccessDenied(true);
            return;
          }
          openAsAdmin = true;
        } else {
          openAsAdmin = await checkIsAdminUser(user.uid, user.email, user.emailVerified);
        }

        if (openAsAdmin) {
          const adminDoc = await fetchAdminProfile(user.uid);
          // Verify username when user signed in via Email + Username + Password form
          if (expectedUsername && adminDoc?.username) {
            if (normalizeUsername(adminDoc.username) !== normalizeUsername(expectedUsername)) {
              writeStoredPortal(null);
              setAuthError('Invalid email, username, or password. Please verify your registered credentials.');
              await signOut(auth);
              return;
            }
          }

          if (adminDoc?.username && user.email) {
            void syncUsernameEmailIfMissing(adminDoc.username, user.uid, user.email);
          }

          setIsAdmin(true);
          writeStoredPortal('admin');
          setRequestedPortal('admin');
          requestedPortalRef.current = 'admin';
          const adminSelf: CounsellorRecord = {
            id: user.uid,
            counsellorCode: 'ADMIN',
            uid: user.uid,
            displayName: adminDoc?.displayName || user.displayName || 'Administrator',
            username: adminDoc?.username || '',
            email: (user.email || '').toLowerCase(),
            phone: '',
            department: 'Administration',
            role: 'counsellor',
            status: 'active',
            assignedLanguages: ['en', 'hi', 'mr', 'kn', 'ta', 'te', 'bn', 'or', 'ml'],
            totalSessions: 0,
            averageScore: 0,
            createdAtMs: Date.now(),
            updatedAtMs: Date.now(),
          };
          setCounsellorProfile(adminSelf);
          await refreshAdminData();
          setActivePage('admin_dashboard');
        } else {
          const profile = await ensureCounsellorProfile({
            uid: user.uid,
            email: user.email || '',
            displayName: user.displayName,
            requireApproval: settingsData.requireCounsellorApproval,
          });

          // Verify username when user signed in via Email + Username + Password form
          if (expectedUsername && profile.username) {
            if (normalizeUsername(profile.username) !== normalizeUsername(expectedUsername)) {
              writeStoredPortal(null);
              setAuthError('Invalid email, username, or password. Please verify your registered credentials.');
              await signOut(auth);
              return;
            }
          }

          if (profile.username && user.email) {
            void syncUsernameEmailIfMissing(profile.username, user.uid, user.email);
          }

          setIsAdmin(false);
          writeStoredPortal('counsellor');
          setRequestedPortal('counsellor');
          requestedPortalRef.current = 'counsellor';
          setCounsellors([]);
          setAdmins([]);
          setCounsellorProfile(profile);
          if (profile.status === 'active') {
            await refreshCounsellorData(user.uid);
          } else {
            setSessions([]);
          }
          setActivePage('counsellor_dashboard');
        }
      } catch (err) {
        setWorkspaceError(readableError(err));
      } finally {
        setLoadingWorkspace(false);
      }
    },
    [refreshAdminData, refreshCounsellorData]
  );

  // Firebase Auth listener
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (user) => {
      if (isRegisteringRef.current) {
        return;
      }
      setCurrentUser(user);
      setAuthReady(true);
      if (user) {
        setAuthError(null);
        void bootstrapSignedInUser(user, requestedPortalRef.current);
      } else {
        stopVoiceClient();
        activeSessionMetaRef.current = null;
        setIsAdmin(false);
        setAdminAccessDenied(false);
        setCounsellorProfile(null);
        setAdmins([]);
        setCounsellors([]);
        setSessions([]);
        setSelectedReportSession(null);
        setPreviewSession(null);
        setShowCombinedPdf(false);
        setTranscript([]);
        setCoveredDomains([]);
        setCallStatus('idle');
      }
    });
    return unsubscribe;
  }, [bootstrapSignedInUser, stopVoiceClient]);

  const handleLogout = async () => {
    stopVoiceClient();
    activeSessionMetaRef.current = null;
    expectedUsernameRef.current = undefined;
    writeStoredPortal(null);
    setRequestedPortal(null);
    requestedPortalRef.current = null;
    setAdminAccessDenied(false);
    setMobileMenuOpen(false);
    await signOut(auth);
  };

  const appendTranscriptFragment = useCallback(
    (role: 'student' | 'counsellor', fragment: string) => {
      if (!fragment.trim()) return;

      setTranscript((prev) => {
        const last = prev[prev.length - 1];
        let next: TranscriptEntry[];
        if (last && last.role === role) {
          const needsSpace =
            last.text.length > 0 &&
            !/\s$/.test(last.text) &&
            !/^\s/.test(fragment) &&
            !/^[.,!?;:']/.test(fragment);
          const merged = `${last.text}${needsSpace ? ' ' : ''}${fragment}`;
          next = [...prev.slice(0, -1), { ...last, text: merged }];
          setLiveCaptionSpeaker(role);
          setLiveCaptionText(merged.slice(-220));
        } else {
          const created: TranscriptEntry = {
            role,
            text: fragment.trimStart(),
            language: languageRef.current,
            timestamp: formatTimeNow(),
          };
          next = [...prev, created];
          setLiveCaptionSpeaker(role);
          setLiveCaptionText(created.text.slice(-220));
        }
        transcriptRef.current = next;
        return next;
      });

      const found = detectDomainsFromText(fragment);
      if (found.length > 0) {
        setCoveredDomains((prev) => {
          const merged = Array.from(new Set([...prev, ...found]));
          coveredDomainsRef.current = merged;
          return merged;
        });
      }

      scheduleThrottledSync(false);
    },
    [scheduleThrottledSync]
  );

  const handleCategoryChange = (nextCatId: CategoryId) => {
    setCategoryId(nextCatId);
    const cat =
      categories.find((c) => c.id === nextCatId) ??
      CATEGORY_MAP[nextCatId] ??
      categories[0] ??
      EDUCATIONAL_CATEGORIES[0];
    setCourseName(cat.courses[0] || 'General Counselling');
  };

  const handleLanguageChange = (nextLang: LanguageCode) => {
    setLanguage(nextLang);
    languageRef.current = nextLang;
    voiceClientRef.current?.updateContext({ language: nextLang });
    if (activeSessionMetaRef.current) {
      scheduleThrottledSync(true);
    }
  };

  const handleDifficultyChange = (nextTier: DifficultyTier) => {
    setDifficulty(nextTier);
    difficultyRef.current = nextTier;
    voiceClientRef.current?.updateContext({ difficulty: nextTier });
    if (activeSessionMetaRef.current) {
      scheduleThrottledSync(true);
    }
  };

  const handleRandomizeScenario = () => {
    const picked = pickRandomScenario(categories);
    setCategoryId(picked.categoryId);
    setCourseName(picked.courseName);
    setDifficulty(picked.difficulty);
    setPersona(picked.persona);
  };

  const handleQuickStartVoice = (
    targetCat: CategoryId,
    targetCourse: string,
    targetLang: LanguageCode
  ) => {
    setCategoryId(targetCat);
    setCourseName(targetCourse);
    setLanguage(targetLang);
    setVoiceError(null);
    setActivePage('voice_agent');
  };

  const handleStartCall = async () => {
    if (!currentUser || !counsellorProfile) return;
    if (platformSettings.requireConsent && !consentAccepted) {
      setVoiceError('Please confirm the recording and transcript consent notice before starting.');
      return;
    }

    stopVoiceClient();
    limitReachedRef.current = false;
    setVoiceError(null);
    setReportNotification(null);
    setLastFailedSessionId(null);
    setIsMuted(false);
    setCallSeconds(0);
    callSecondsRef.current = 0;
    setTranscript([]);
    transcriptRef.current = [];
    setCoveredDomains([]);
    coveredDomainsRef.current = [];
    setLiveCaptionSpeaker(null);
    setLiveCaptionText('');
    setCallStatus('connecting');

    const activeCat =
      categories.find((c) => c.id === categoryId) ??
      CATEGORY_MAP[categoryId] ??
      categories[0] ??
      EDUCATIONAL_CATEGORIES[0];
    const activeLang = LANGUAGE_MAP[language] ?? LANGUAGE_MAP.en;

    const sessionPayload = {
      counsellorUid: currentUser.uid,
      counsellorCode: counsellorProfile.counsellorCode,
      counsellorName: counsellorProfile.displayName,
      categoryId: activeCat.id,
      categoryLabel: activeCat.label,
      courseName,
      language,
      languageLabel: activeLang.label,
      difficulty,
      studentName: persona.studentName,
      personaLabel: persona.label,
      voiceName: persona.voiceName,
    };

    try {
      const created = await createOngoingVoiceSession(sessionPayload);
      activeSessionMetaRef.current = created;
    } catch (firstErr) {
      const firstMsg = readableError(firstErr);
      if (firstMsg.toLowerCase().includes('permission')) {
        try {
          // Refresh Auth ID token once in case email verification or approval just completed
          await currentUser.getIdToken(true);
          const created = await createOngoingVoiceSession(sessionPayload);
          activeSessionMetaRef.current = created;
        } catch (retryErr) {
          setVoiceError(`Could not register session in database: ${readableError(retryErr)}`);
          setCallStatus('error');
          return;
        }
      } else {
        setVoiceError(`Could not register session in database: ${firstMsg}`);
        setCallStatus('error');
        return;
      }
    }

    const client = new LiveVoiceClient({
      onReady: () => {
        setCallStatus('listening');
        startTimer();
      },
      onInputTranscript: (text) => {
        appendTranscriptFragment('counsellor', text);
      },
      onOutputTranscript: (text) => {
        appendTranscriptFragment('student', text);
      },
      onTurnComplete: () => {
        if (callStatusRef.current === 'speaking') {
          setCallStatus('listening');
        }
        scheduleThrottledSync(true);
      },
      onInterrupted: () => {
        setCallStatus('listening');
      },
      onMicLevel: setMicLevel,
      onOutputLevel: setOutputLevel,
      onSpeakingChange: (speaking) => {
        if (callStatusRef.current === 'ended' || callStatusRef.current === 'error') return;
        setCallStatus(speaking ? 'speaking' : 'listening');
      },
      onError: (msg) => {
        setVoiceError(msg);
        setCallStatus('error');
        stopTimer();
      },
      onClosed: () => {
        stopTimer();
        setCallStatus((prev) => (prev === 'error' ? 'error' : 'ended'));
      },
    });

    voiceClientRef.current = client;

    await client.start({
      categoryLabel: activeCat.label,
      courseName,
      language,
      difficulty,
      personaLabel: persona.label,
      personaTrait: persona.trait,
      studentName: persona.studentName,
      voiceName: persona.voiceName,
      maxTurns: platformSettings.maxTurnsPerSession,
    });
  };

  const handleToggleMute = () => {
    setIsMuted((prev) => {
      const next = !prev;
      voiceClientRef.current?.setMuted(next);
      return next;
    });
  };

  const navItems = useMemo<
    Array<{ id: PortalPage; label: string; icon: typeof LayoutDashboard }>
  >(() => {
    if (isAdmin) {
      return [
        { id: 'admin_dashboard', label: 'Admin Dashboard', icon: LayoutDashboard },
        { id: 'live_monitoring', label: 'Live Monitoring', icon: Activity },
        { id: 'call_reports', label: 'Call Reports', icon: ClipboardList },
        { id: 'counsellors', label: 'Users & Counsellors', icon: Users },
        { id: 'categories', label: 'Categories & Courses', icon: FolderPlus },
        { id: 'voice_agent', label: 'AI Voice Agent', icon: Mic },
        { id: 'session_history', label: 'Session History', icon: History },
        { id: 'performance_reports', label: 'Report Detail', icon: BarChart3 },
        { id: 'pdf_downloads', label: 'PDF Downloads', icon: FileDown },
        { id: 'settings', label: 'Settings', icon: Settings },
      ];
    }
    return [
      { id: 'counsellor_dashboard', label: 'Counsellor Dashboard', icon: LayoutDashboard },
      { id: 'voice_agent', label: 'AI Voice Agent', icon: Mic },
      { id: 'my_reports', label: 'My Call Reports', icon: ClipboardList },
      { id: 'session_history', label: 'Session History', icon: History },
      { id: 'performance_reports', label: 'Report Detail', icon: FileText },
      { id: 'pdf_downloads', label: 'PDF Downloads', icon: FileDown },
      { id: 'profile', label: 'My Profile', icon: UserCircle },
      { id: 'settings', label: 'Settings', icon: Settings },
    ];
  }, [isAdmin]);

  const isCallOngoing =
    callStatus === 'connecting' || callStatus === 'listening' || callStatus === 'speaking';

  const pendingReportBanner = reportNotification
    ? {
        status: reportNotification.status,
        message: reportNotification.message,
        sessionId: reportNotification.sessionId,
      }
    : null;

  const failedSessionForBanner = lastFailedSessionId
    ? sessions.find((s) => s.id === lastFailedSessionId)
    : undefined;

  // 1. Auth readiness gate
  if (!authReady) {
    return (
      <div className="min-h-screen bg-canvas flex items-center justify-center p-6">
        <div className="text-center space-y-3">
          <BrandLogo />
          <p className="text-sm text-ink-muted">Initializing Higher.Study workspace...</p>
        </div>
      </div>
    );
  }

  // 2. Signed out -> Dedicated LoginView (with Registration)
  if (!currentUser) {
    return (
      <LoginView
        initialPortal={requestedPortal ?? 'counsellor'}
        externalError={authError}
        onRegisteringChange={(registering) => {
          isRegisteringRef.current = registering;
        }}
        onBeforeAuth={(portal, expectedUsername) => {
          writeStoredPortal(portal);
          setRequestedPortal(portal);
          requestedPortalRef.current = portal;
          expectedUsernameRef.current = expectedUsername;
          setAuthError(null);
        }}
      />
    );
  }

  // 3. Loading role & initial workspace data
  if (loadingWorkspace && !counsellorProfile && !workspaceError) {
    return (
      <div className="min-h-screen bg-canvas flex items-center justify-center p-6">
        <div className="text-center space-y-3">
          <BrandLogo />
          <p className="text-sm text-ink-muted">Loading your workspace and permissions...</p>
        </div>
      </div>
    );
  }

  // 4. Unverified email notice
  if (!currentUser.emailVerified) {
    return (
      <div className="min-h-screen bg-canvas flex items-center justify-center p-6">
        <div className="max-w-md w-full bg-surface border border-line rounded-xl p-8 text-center space-y-4">
          <ShieldAlert className="w-8 h-8 text-[#B45309] mx-auto" aria-hidden="true" />
          <h1 className="text-xl font-semibold text-ink">Email verification required</h1>
          <p className="text-sm text-ink-muted leading-relaxed">
            Your account ({currentUser.email}) must verify its email address before accessing
            Higher.Study records. Click the verification link sent to your inbox, then refresh
            below.
          </p>
          {verificationNotice && (
            <p className="text-xs text-[#047857] bg-[#ECFDF5] border border-[#A7F3D0] rounded-lg p-2.5">
              {verificationNotice}
            </p>
          )}
          <div className="flex flex-wrap justify-center gap-2.5 pt-1">
            <button
              type="button"
              onClick={async () => {
                try {
                  await reload(currentUser);
                  if (auth.currentUser?.emailVerified) {
                    await auth.currentUser.getIdToken(true);
                    setCurrentUser(auth.currentUser);
                    void bootstrapSignedInUser(auth.currentUser, requestedPortalRef.current);
                  } else {
                    setVerificationNotice(
                      'Not verified yet. Please click the link in your email inbox first.'
                    );
                  }
                } catch {
                  setVerificationNotice('Could not refresh status. Please try again.');
                }
              }}
              className="px-4 py-2 text-xs font-semibold text-white bg-hs-primary hover:bg-hs-primary-hover rounded-lg cursor-pointer"
            >
              I&apos;ve Verified — Continue
            </button>
            <button
              type="button"
              onClick={async () => {
                try {
                  await sendEmailVerification(currentUser);
                  setVerificationNotice('A new verification email has been sent.');
                } catch {
                  setVerificationNotice('Please wait a moment before requesting another email.');
                }
              }}
              className="px-4 py-2 text-xs font-semibold text-ink bg-surface-muted hover:bg-line rounded-lg cursor-pointer"
            >
              Resend Email
            </button>
            <button
              type="button"
              onClick={handleLogout}
              className="px-4 py-2 text-xs font-semibold text-ink-muted hover:text-ink cursor-pointer"
            >
              Sign Out
            </button>
          </div>
        </div>
      </div>
    );
  }

  // 5. Explicit Admin Access Denied guard
  if (adminAccessDenied && !isAdmin) {
    return (
      <div className="min-h-screen bg-canvas flex items-center justify-center p-6">
        <div className="max-w-md w-full bg-surface border border-line rounded-xl p-8 text-center space-y-4">
          <ShieldAlert className="w-8 h-8 text-[#B91C1C] mx-auto" aria-hidden="true" />
          <h1 className="text-xl font-semibold text-ink">Admin access denied</h1>
          <p className="text-sm text-ink-muted leading-relaxed">
            The account <span className="font-medium text-ink">{currentUser.email}</span> is not
            authorised for the Higher.Study Admin Portal.
          </p>
          <div className="flex flex-wrap justify-center gap-2.5 pt-2">
            <button
              type="button"
              onClick={() => {
                writeStoredPortal('counsellor');
                setRequestedPortal('counsellor');
                requestedPortalRef.current = 'counsellor';
                setAdminAccessDenied(false);
                void bootstrapSignedInUser(currentUser, 'counsellor');
              }}
              className="px-4 py-2 text-xs font-semibold text-white bg-hs-primary hover:bg-hs-primary-hover rounded-lg cursor-pointer"
            >
              Open Counsellor Portal
            </button>
            <button
              type="button"
              onClick={handleLogout}
              className="px-4 py-2 text-xs font-semibold text-ink bg-surface-muted hover:bg-line rounded-lg cursor-pointer"
            >
              Sign Out
            </button>
          </div>
        </div>
      </div>
    );
  }

  // 6. Pending Admin Approval Gate
  if (!isAdmin && counsellorProfile?.status === 'pending') {
    return (
      <div className="min-h-screen bg-canvas flex items-center justify-center p-6">
        <div className="max-w-md w-full bg-surface border border-line rounded-xl p-8 text-center space-y-4">
          <Clock className="w-8 h-8 text-[#B45309] mx-auto" aria-hidden="true" />
          <h1 className="text-xl font-semibold text-ink">Account pending Admin approval</h1>
          <p className="text-sm text-ink-muted leading-relaxed">
            Your counsellor account ({counsellorProfile.counsellorCode}) is registered and awaiting
            approval from a Higher.Study Administrator. You will be able to log in and start voice
            calls once activated.
          </p>
          <button
            type="button"
            onClick={handleLogout}
            className="px-5 py-2.5 text-sm font-semibold text-white bg-hs-primary hover:bg-hs-primary-hover rounded-lg cursor-pointer"
          >
            Sign Out
          </button>
        </div>
      </div>
    );
  }

  // 7. Deactivated Counsellor Account guard
  if (!isAdmin && counsellorProfile?.status === 'inactive') {
    return (
      <div className="min-h-screen bg-canvas flex items-center justify-center p-6">
        <div className="max-w-md w-full bg-surface border border-line rounded-xl p-8 text-center space-y-4">
          <ShieldAlert className="w-8 h-8 text-[#B91C1C] mx-auto" aria-hidden="true" />
          <h1 className="text-xl font-semibold text-ink">Account deactivated</h1>
          <p className="text-sm text-ink-muted leading-relaxed">
            Your counsellor profile ({counsellorProfile.counsellorCode}) is currently inactive.
            Please contact your Higher.Study administrator to restore access.
          </p>
          <button
            type="button"
            onClick={handleLogout}
            className="px-5 py-2.5 text-sm font-semibold text-white bg-hs-primary hover:bg-hs-primary-hover rounded-lg cursor-pointer"
          >
            Sign Out
          </button>
        </div>
      </div>
    );
  }

  const renderSidebarContent = () => (
    <div className="flex-1 min-h-0 flex flex-col bg-hs-navy text-white overflow-hidden">
      <div className="shrink-0 h-18 px-5 border-b border-hs-navy-border flex items-center justify-between">
        <BrandLogo
          inverted
          compact
          subtitle={isAdmin ? 'Admin Portal' : 'Counsellor Portal'}
        />
        <button
          type="button"
          onClick={() => setMobileMenuOpen(false)}
          aria-label="Close navigation menu"
          className="lg:hidden p-1.5 text-white/70 hover:text-white rounded-lg cursor-pointer"
        >
          <X className="w-5 h-5" aria-hidden="true" />
        </button>
      </div>

      <nav
        aria-label="Workspace navigation"
        className="flex-1 min-h-0 overflow-y-auto overscroll-contain px-3 py-4 space-y-1 sidebar-scroll"
      >
        {navItems.map((item) => {
          const Icon = item.icon;
          const active = activePage === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                setActivePage(item.id);
                setMobileMenuOpen(false);
              }}
              className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-lg text-sm font-medium transition-colors whitespace-nowrap cursor-pointer ${
                active
                  ? 'bg-hs-primary text-white shadow-sm'
                  : 'text-white/75 hover:bg-hs-navy-hover hover:text-white'
              }`}
            >
              <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span className="truncate">{item.label}</span>
            </button>
          );
        })}
      </nav>

      <div className="shrink-0 p-4 border-t border-hs-navy-border space-y-3 bg-hs-navy">
        <div className="px-1">
          <p className="text-sm font-semibold text-white truncate">
            {counsellorProfile?.displayName || currentUser.displayName || 'User'}
          </p>
          <p className="text-xs text-white/60 truncate">{currentUser.email}</p>
        </div>
        <button
          type="button"
          onClick={handleLogout}
          className="w-full flex items-center justify-center gap-2 px-3 py-2 text-xs font-semibold text-white/85 bg-hs-navy-hover hover:bg-white/15 rounded-lg transition-colors cursor-pointer"
        >
          <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Sign Out</span>
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-canvas text-ink flex">
      {/* Desktop Fixed Brand-Coloured Sidebar */}
      <aside className="hidden lg:flex lg:flex-col w-64 shrink-0 border-r border-hs-navy-border sticky top-0 h-screen overflow-hidden">
        {renderSidebarContent()}
      </aside>

      {/* Mobile Slide-Over Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-40 lg:hidden flex">
          <div
            className="fixed inset-0 bg-hs-navy/60 backdrop-blur-xs"
            onClick={() => setMobileMenuOpen(false)}
            aria-hidden="true"
          />
          <aside className="relative z-50 w-64 max-w-[82vw] h-[100dvh] flex flex-col shadow-2xl overflow-hidden">
            {renderSidebarContent()}
          </aside>
        </div>
      )}

      {/* Main Content Shell */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="sticky top-0 z-30 h-16 bg-surface/95 backdrop-blur border-b border-line px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open navigation menu"
              className="lg:hidden p-2 -ml-2 text-ink-muted hover:text-ink rounded-lg cursor-pointer"
            >
              <Menu className="w-5 h-5" aria-hidden="true" />
            </button>
            <span className="text-xs font-semibold text-hs-navy hidden sm:inline whitespace-nowrap">
              Higher.Study
            </span>
            <span className="text-xs text-[#CBD5E1] hidden sm:inline" aria-hidden="true">
              /
            </span>
            <h2 className="text-sm font-semibold text-ink truncate">
              {PAGE_TITLES[activePage]}
            </h2>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            {isCallOngoing && activePage !== 'voice_agent' && (
              <button
                type="button"
                onClick={() => setActivePage('voice_agent')}
                className="px-3 py-1.5 text-xs font-semibold text-hs-teal bg-[#F0FDFA] border border-[#99F6E4] rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
              >
                Return to Live Call
              </button>
            )}
            {activePage !== 'voice_agent' && (
              <button
                type="button"
                onClick={() => setActivePage('voice_agent')}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-hs-primary hover:bg-hs-primary-hover rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Mic className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Start Voice Call</span>
              </button>
            )}
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-[1380px] w-full mx-auto">
          {/* Global Report Generation Status Banner (persists across page navigation) */}
          {reportNotification && activePage !== 'voice_agent' && (
            <div
              role="status"
              className={`mb-5 p-4 rounded-xl border text-sm flex flex-wrap items-center justify-between gap-3 ${
                reportNotification.status === 'generated'
                  ? 'bg-[#ECFDF5] border-[#A7F3D0] text-[#065F46]'
                  : reportNotification.status === 'failed'
                  ? 'bg-[#FEF2F2] border-[#FECACA] text-[#991B1B]'
                  : 'bg-hs-tint border-hs-tint-border text-hs-primary'
              }`}
            >
              <div className="flex items-center gap-2.5">
                {reportNotification.status === 'generating' && (
                  <Loader2 className="w-4 h-4 animate-spin shrink-0" aria-hidden="true" />
                )}
                {reportNotification.status === 'generated' && (
                  <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
                )}
                {reportNotification.status === 'failed' && (
                  <AlertCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
                )}
                <span className="font-medium text-xs sm:text-sm">{reportNotification.message}</span>
              </div>
              <div className="flex items-center gap-3 shrink-0">
                {reportNotification.status === 'generated' && reportNotification.sessionRecord && (
                  <>
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedReportSession(reportNotification.sessionRecord!);
                        setActivePage('performance_reports');
                      }}
                      className="text-xs font-semibold underline cursor-pointer"
                    >
                      View Report
                    </button>
                    <button
                      type="button"
                      onClick={() => setPreviewSession(reportNotification.sessionRecord!)}
                      className="text-xs font-semibold underline cursor-pointer"
                    >
                      Download PDF
                    </button>
                  </>
                )}
                {reportNotification.status === 'failed' && failedSessionForBanner && (
                  <button
                    type="button"
                    onClick={() => handleRetryReport(failedSessionForBanner)}
                    className="text-xs font-semibold underline cursor-pointer"
                  >
                    Retry
                  </button>
                )}
                {reportNotification.status !== 'generating' && (
                  <button
                    type="button"
                    onClick={() => setReportNotification(null)}
                    className="text-xs opacity-75 hover:opacity-100 cursor-pointer"
                  >
                    Dismiss
                  </button>
                )}
              </div>
            </div>
          )}

          {workspaceError && (
            <div
              role="alert"
              className="mb-6 p-4 rounded-xl bg-[#FEF2F2] border border-[#FECACA] text-[#991B1B] text-sm flex items-center justify-between gap-3"
            >
              <span>{workspaceError}</span>
              <button
                type="button"
                onClick={() => setWorkspaceError(null)}
                className="text-xs font-semibold underline shrink-0 cursor-pointer"
              >
                Dismiss
              </button>
            </div>
          )}

          {activePage === 'admin_dashboard' && isAdmin && (
            <AdminDashboardView
              counsellors={counsellors}
              sessions={sessions}
              categories={categories}
              loading={loadingWorkspace}
              onDownloadCombinedPdf={() => setShowCombinedPdf(true)}
              onOpenReport={(s) => {
                setSelectedReportSession(s);
                setActivePage('performance_reports');
              }}
              onNavigateLive={() => setActivePage('live_monitoring')}
            />
          )}

          {activePage === 'live_monitoring' && isAdmin && <LiveMonitoringView />}

          {activePage === 'call_reports' && isAdmin && (
            <CallReportsView
              isAdmin
              sessions={sessions}
              counsellors={counsellors}
              admins={admins}
              retryingIds={retryingIds}
              onOpenReport={(s) => {
                setSelectedReportSession(s);
                setActivePage('performance_reports');
              }}
              onPreviewPdf={(s) => setPreviewSession(s)}
              onRetryReport={handleRetryReport}
              onRefresh={handleRefresh}
            />
          )}

          {activePage === 'counsellors' && isAdmin && (
            <CounsellorsView
              counsellors={counsellors}
              admins={admins}
              sessions={sessions}
              currentAdminUid={currentUser.uid}
              onRefresh={refreshAdminData}
              onOpenReport={(s) => {
                setSelectedReportSession(s);
                setActivePage('performance_reports');
              }}
            />
          )}

          {activePage === 'categories' && isAdmin && (
            <CategoriesView
              categories={categories}
              onCategoriesChange={(next) => {
                setCategories(next);
                const stillExists = next.find((c) => c.id === categoryId);
                if (!stillExists && next.length > 0) {
                  setCategoryId(next[0].id);
                  setCourseName(next[0].courses[0] || 'General Counselling');
                } else if (stillExists && !stillExists.courses.includes(courseName)) {
                  setCourseName(stillExists.courses[0] || 'General Counselling');
                }
              }}
            />
          )}

          {activePage === 'counsellor_dashboard' && counsellorProfile && (
            <CounsellorDashboardView
              counsellor={counsellorProfile}
              sessions={sessions}
              categories={categories}
              onQuickStartVoice={handleQuickStartVoice}
              onOpenReport={(s) => {
                setSelectedReportSession(s);
                setActivePage('performance_reports');
              }}
              onPreviewPdf={(s) => setPreviewSession(s)}
              onOpenVoiceAgent={() => setActivePage('voice_agent')}
            />
          )}

          {activePage === 'voice_agent' && (
            <VoiceAgentStudio
              counsellorName={counsellorProfile?.displayName || currentUser.displayName || 'Counsellor'}
              counsellorCode={counsellorProfile?.counsellorCode || 'HS'}
              categories={categories}
              categoryId={categoryId}
              courseName={courseName}
              language={language}
              difficulty={difficulty}
              persona={persona}
              platformSettings={platformSettings}
              callStatus={callStatus}
              isMuted={isMuted}
              callSeconds={callSeconds}
              micLevel={micLevel}
              outputLevel={outputLevel}
              liveCaptionSpeaker={liveCaptionSpeaker}
              liveCaptionText={liveCaptionText}
              transcript={transcript}
              coveredDomains={coveredDomains}
              consentAccepted={consentAccepted}
              isEndingCall={isEndingCall}
              reportBanner={pendingReportBanner}
              errorMessage={voiceError}
              onCategoryChange={handleCategoryChange}
              onCourseChange={setCourseName}
              onLanguageChange={handleLanguageChange}
              onDifficultyChange={handleDifficultyChange}
              onRandomizeScenario={handleRandomizeScenario}
              onConsentChange={setConsentAccepted}
              onStartCall={handleStartCall}
              onToggleMute={handleToggleMute}
              onEndCall={() => {
                void handleEndCall();
              }}
              onViewLatestReport={() => {
                if (reportNotification?.sessionRecord) {
                  setSelectedReportSession(reportNotification.sessionRecord);
                  setActivePage('performance_reports');
                }
              }}
              onRetryLatestReport={
                failedSessionForBanner
                  ? () => handleRetryReport(failedSessionForBanner)
                  : undefined
              }
              onDismissError={() => setVoiceError(null)}
            />
          )}

          {activePage === 'my_reports' && !isAdmin && (
            <CallReportsView
              isAdmin={false}
              sessions={sessions}
              retryingIds={retryingIds}
              onOpenReport={(s) => {
                setSelectedReportSession(s);
                setActivePage('performance_reports');
              }}
              onPreviewPdf={(s) => setPreviewSession(s)}
              onRetryReport={handleRetryReport}
              onRefresh={handleRefresh}
            />
          )}

          {activePage === 'session_history' && (
            <SessionHistoryView
              sessions={sessions}
              isAdmin={isAdmin}
              onOpenReport={(s) => {
                setSelectedReportSession(s);
                setActivePage('performance_reports');
              }}
              onPreviewPdf={(s) => setPreviewSession(s)}
              onRefresh={handleRefresh}
            />
          )}

          {activePage === 'performance_reports' && (
            <PerformanceReportView
              session={selectedReportSession}
              onPreviewPdf={(s) => setPreviewSession(s)}
              onStartVoiceAgent={() => setActivePage('voice_agent')}
            />
          )}

          {activePage === 'pdf_downloads' && (
            <PdfDownloadsView
              sessions={sessions}
              isAdmin={isAdmin}
              onPreviewIndividual={(s) => setPreviewSession(s)}
              onPreviewCombined={() => setShowCombinedPdf(true)}
            />
          )}

          {activePage === 'profile' && !isAdmin && counsellorProfile && (
            <ProfileView
              counsellor={counsellorProfile}
              onProfileUpdated={(next) => setCounsellorProfile(next)}
            />
          )}

          {activePage === 'settings' && (
            <SettingsView
              isAdmin={isAdmin}
              userUid={currentUser.uid}
              categories={categories}
              platformSettings={platformSettings}
              preferences={preferences}
              onPlatformSettingsSaved={(next) => setPlatformSettings(next)}
              onPreferencesSaved={(next) => setPreferences(next)}
            />
          )}
        </main>

        <footer className="border-t border-line bg-surface px-4 sm:px-6 lg:px-8 py-3.5 flex flex-wrap items-center justify-between gap-2 text-xs text-ink-muted">
          <span>
            © {new Date().getFullYear()} <strong className="text-hs-navy">Higher.Study</strong> — AI
            Student Voice Counselling &amp; Evaluation Platform
          </span>
          <span className="font-mono text-[11px] text-ink-muted">
            9 Indian Languages · Auto Report Generation on End Call
          </span>
        </footer>
      </div>

      {/* PDF Preview / Print / Download Modal */}
      {(previewSession || showCombinedPdf) && (
        <PdfPreviewModal
          session={previewSession}
          combinedData={showCombinedPdf ? { counsellors, sessions } : null}
          onClose={() => {
            setPreviewSession(null);
            setShowCombinedPdf(false);
          }}
        />
      )}
    </div>
  );
}
