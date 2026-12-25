export type LanguageCode = 'en' | 'hi' | 'mr' | 'kn' | 'ta' | 'te' | 'bn' | 'or' | 'ml';

export type CategoryId = string;

export type DifficultyTier = 'Beginner' | 'Intermediate' | 'Advanced';

export type UserRole = 'admin' | 'counsellor';

export type SessionStatus = 'ongoing' | 'completed' | 'evaluated';

export type ReportStatus =
  | 'Call In Progress'
  | 'Call Ended'
  | 'Report Generation Pending'
  | 'Report Generating'
  | 'Report Generated'
  | 'Report Generation Failed';

export type AccountStatus = 'pending' | 'active' | 'inactive';

export type PerformanceBand =
  | 'Excellent'
  | 'Very Good'
  | 'Good'
  | 'Needs Improvement'
  | 'Requires Further Training';

export type CallStatus =
  | 'idle'
  | 'connecting'
  | 'listening'
  | 'speaking'
  | 'error'
  | 'ended';

export type PortalPage =
  | 'admin_dashboard'
  | 'live_monitoring'
  | 'counsellors'
  | 'categories'
  | 'call_reports'
  | 'counsellor_dashboard'
  | 'voice_agent'
  | 'session_history'
  | 'my_reports'
  | 'performance_reports'
  | 'pdf_downloads'
  | 'profile'
  | 'settings';

export interface LanguageOption {
  code: LanguageCode;
  label: string;
  nativeLabel: string;
  regionHint?: string;
}

export interface EducationalCategory {
  id: CategoryId;
  label: string;
  shortLabel: string;
  description: string;
  courses: string[];
  sampleExams: string[];
}

export interface StudentPersonaProfile {
  id: string;
  label: string;
  studentName: string;
  trait: string;
  avatarUrl: string;
  initials: string;
  voiceName: string;
}

export interface TranscriptEntry {
  role: 'student' | 'counsellor';
  text: string;
  language: LanguageCode;
  timestamp: string;
}

export interface EvaluationCriterionScore {
  score: number;
  maxScore: number;
  rationale: string;
}

export interface QuestionReviewItem {
  question: string;
  counsellorResponse: string;
  verdict: 'Correct' | 'Partial' | 'Incorrect' | 'Missed';
  note: string;
}

export interface StandardizedEvaluationReport {
  totalScore: number;
  performanceLevel: PerformanceBand;
  criteria: {
    courseKnowledge: EvaluationCriterionScore; // /20
    collegeKnowledge: EvaluationCriterionScore; // /20
    admissionProcessKnowledge: EvaluationCriterionScore; // /20
    communicationSkills: EvaluationCriterionScore; // /15
    accuracyOfInformation: EvaluationCriterionScore; // /15
    problemSolvingSkills: EvaluationCriterionScore; // /10
  };
  executiveSummary: string;
  englishTranscriptSummary: string;
  questionByQuestionReview: QuestionReviewItem[];
  correctAnswers: string[];
  incorrectAnswers: string[];
  missingInformation: string[];
  unansweredQuestions?: string[];
  strengths: string[];
  areasForImprovement: string[];
  recommendations: string[];
  futureTrainingSuggestions: string[];
  finalRemarks?: string;
  evaluatedAt: string;
}

export interface AdminAccountRecord {
  uid: string;
  email: string;
  username?: string;
  displayName: string;
  status: 'active' | 'inactive';
  createdAtMs: number;
}

export interface CounsellorRecord {
  id: string;
  counsellorCode: string;
  uid: string;
  displayName: string;
  username: string;
  email: string;
  phone: string;
  department: string;
  role: 'counsellor';
  status: AccountStatus;
  assignedLanguages: LanguageCode[];
  totalSessions: number;
  averageScore: number;
  createdAtMs: number;
  updatedAtMs: number;
}

export interface VoiceSessionRecord {
  id: string;
  sessionCode: string;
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
  status: SessionStatus;
  reportStatus: ReportStatus;
  reportError?: string;
  reportAttempts?: number;
  callStartTimeMs: number;
  callEndTimeMs?: number;
  consentGiven: boolean;
  durationSeconds: number;
  currentTurnCount: number;
  lastCaption: string;
  transcript: TranscriptEntry[];
  coveredDomains: string[];
  totalScore: number;
  performanceLevel: PerformanceBand | string;
  englishReport?: StandardizedEvaluationReport;
  createdAtMs: number;
  updatedAtMs: number;
}

export interface PlatformSettings {
  maxSessionMinutes: number;
  maxTurnsPerSession: number;
  defaultDifficulty: DifficultyTier;
  requireConsent: boolean;
  requireCounsellorApproval: boolean;
  consentNotice: string;
}

export interface CounsellorPreferences {
  defaultLanguage: LanguageCode;
  defaultCategoryId: CategoryId;
  showCaptions: boolean;
}
