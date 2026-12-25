import { useState } from 'react';
import {
  AlertCircle,
  Captions,
  CaptionsOff,
  Check,
  ChevronDown,
  ChevronUp,
  Loader2,
  Mic,
  MicOff,
  PhoneCall,
  PhoneOff,
  Shuffle,
} from 'lucide-react';
import {
  CATEGORY_MAP,
  DIFFICULTY_TIERS,
  DOMAIN_KEYWORDS,
  EDUCATIONAL_CATEGORIES,
  LANGUAGE_MAP,
  SUPPORTED_LANGUAGES,
} from '../data/catalog';
import type {
  CallStatus,
  CategoryId,
  DifficultyTier,
  EducationalCategory,
  LanguageCode,
  PlatformSettings,
  StudentPersonaProfile,
  TranscriptEntry,
} from '../types/domain';
import { StudentAvatar } from './Avatar';
import { BrandLogo } from './BrandLogo';

interface VoiceAgentStudioProps {
  counsellorName: string;
  counsellorCode: string;
  categories?: EducationalCategory[];
  categoryId: CategoryId;
  courseName: string;
  language: LanguageCode;
  difficulty: DifficultyTier;
  persona: StudentPersonaProfile;
  platformSettings: PlatformSettings;
  callStatus: CallStatus;
  isMuted: boolean;
  callSeconds: number;
  micLevel: number;
  outputLevel: number;
  liveCaptionSpeaker: 'student' | 'counsellor' | null;
  liveCaptionText: string;
  transcript: TranscriptEntry[];
  coveredDomains: string[];
  consentAccepted: boolean;
  isEndingCall: boolean;
  reportBanner?: {
    status: 'generating' | 'generated' | 'failed';
    message: string;
    sessionId?: string;
  } | null;
  errorMessage: string | null;
  onCategoryChange: (catId: CategoryId) => void;
  onCourseChange: (course: string) => void;
  onLanguageChange: (lang: LanguageCode) => void;
  onDifficultyChange: (tier: DifficultyTier) => void;
  onRandomizeScenario: () => void;
  onConsentChange: (val: boolean) => void;
  onStartCall: () => void;
  onToggleMute: () => void;
  onEndCall: () => void;
  onViewLatestReport?: () => void;
  onRetryLatestReport?: () => void;
  onDismissError: () => void;
}

const WAVEFORM_WEIGHTS = [
  0.28, 0.42, 0.56, 0.72, 0.88, 0.96, 1.0, 0.92,
  0.92, 1.0, 0.96, 0.88, 0.72, 0.56, 0.42, 0.28,
];

function formatDuration(totalSeconds: number): string {
  const mins = Math.floor(totalSeconds / 60);
  const secs = totalSeconds % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function VoiceAgentStudio({
  counsellorName,
  counsellorCode,
  categories = EDUCATIONAL_CATEGORIES,
  categoryId,
  courseName,
  language,
  difficulty,
  persona,
  platformSettings,
  callStatus,
  isMuted,
  callSeconds,
  micLevel,
  outputLevel,
  liveCaptionSpeaker,
  liveCaptionText,
  transcript,
  coveredDomains,
  consentAccepted,
  isEndingCall,
  reportBanner,
  errorMessage,
  onCategoryChange,
  onCourseChange,
  onLanguageChange,
  onDifficultyChange,
  onRandomizeScenario,
  onConsentChange,
  onStartCall,
  onToggleMute,
  onEndCall,
  onViewLatestReport,
  onRetryLatestReport,
  onDismissError,
}: VoiceAgentStudioProps) {
  const [showCaptions, setShowCaptions] = useState(true);
  const [showTranscript, setShowTranscript] = useState(false);

  const isCallActive =
    callStatus === 'connecting' || callStatus === 'listening' || callStatus === 'speaking';
  const category =
    categories.find((c) => c.id === categoryId) ??
    CATEGORY_MAP[categoryId] ??
    categories[0] ??
    EDUCATIONAL_CATEGORIES[0];
  const activeLang = LANGUAGE_MAP[language] ?? SUPPORTED_LANGUAGES[0];

  const activeEnergy =
    callStatus === 'speaking'
      ? Math.max(0.18, outputLevel)
      : callStatus === 'listening' && !isMuted
      ? Math.max(0.05, micLevel)
      : 0;

  const ringScale = 1 + activeEnergy * 0.26;
  const ringOpacity =
    callStatus === 'speaking'
      ? 0.22 + activeEnergy * 0.35
      : callStatus === 'listening' && !isMuted
      ? 0.12 + activeEnergy * 0.35
      : 0;

  const ringColor = callStatus === 'speaking' ? 'bg-hs-primary' : 'bg-hs-teal';
  const barColor =
    callStatus === 'speaking'
      ? 'bg-hs-primary'
      : callStatus === 'listening' && !isMuted
      ? 'bg-hs-teal'
      : 'bg-[#CBD5E1]';

  let statusLabel = 'Ready to begin voice counselling session';
  if (isEndingCall || reportBanner?.status === 'generating')
    statusLabel = 'Ending call & automatically generating your evaluation report...';
  else if (callStatus === 'connecting') statusLabel = 'Connecting live voice agent...';
  else if (callStatus === 'speaking') statusLabel = `${persona.studentName} is speaking (${activeLang.label})`;
  else if (callStatus === 'listening' && isMuted) statusLabel = 'Microphone muted';
  else if (callStatus === 'listening') statusLabel = `Listening in ${activeLang.label} — speak naturally`;
  else if (callStatus === 'ended') statusLabel = 'Voice call completed — report processed automatically';
  else if (callStatus === 'error') statusLabel = 'Connection interrupted';

  const canStart = !platformSettings.requireConsent || consentAccepted;

  return (
    <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
      {/* Main Voice Stage */}
      <section
        aria-label="Live AI student voice stage"
        className="xl:col-span-8 bg-surface border border-line rounded-xl flex flex-col justify-between min-h-[580px] overflow-hidden"
      >
        <div className="px-6 py-3.5 bg-hs-navy text-white flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-4 min-w-0">
            <BrandLogo inverted compact />
            <div className="hidden sm:block h-6 w-px bg-white/20 shrink-0" aria-hidden="true" />
            <div className="min-w-0 text-xs">
              <p className="text-white/65 truncate">
                Counsellor:{' '}
                <span className="font-semibold text-white">{counsellorName}</span>{' '}
                <span className="font-mono text-white/60">({counsellorCode})</span>
              </p>
              <p className="text-white/65 truncate">
                Student:{' '}
                <span className="font-semibold text-white">{persona.studentName}</span> ·{' '}
                {courseName}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <span className="font-mono tabular-nums text-sm font-semibold px-2.5 py-1 rounded-md bg-white/10 text-white">
              {formatDuration(callSeconds)}
            </span>
            <button
              type="button"
              onClick={() => setShowCaptions((v) => !v)}
              aria-pressed={showCaptions}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white/85 hover:text-white hover:bg-white/10 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {showCaptions ? (
                <Captions className="w-4 h-4" aria-hidden="true" />
              ) : (
                <CaptionsOff className="w-4 h-4" aria-hidden="true" />
              )}
              <span>{showCaptions ? 'Captions On' : 'Captions Off'}</span>
            </button>
          </div>
        </div>

        <div className="px-6 py-3 border-b border-line bg-surface-muted/60 flex flex-wrap items-center justify-between gap-2 text-xs text-ink-muted">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-semibold text-hs-navy">{category.shortLabel}</span>
            <span aria-hidden="true">·</span>
            <span>{difficulty}</span>
            <span aria-hidden="true">·</span>
            <span>
              {activeLang.nativeLabel} ({activeLang.label})
            </span>
          </div>
          <span className="font-medium text-ink">{courseName}</span>
        </div>

        {/* Focal Voice Orb */}
        <div className="flex-1 flex flex-col items-center justify-center px-6 py-10 text-center">
          <div className="relative flex items-center justify-center w-44 h-44 sm:w-52 sm:h-52">
            <div
              aria-hidden="true"
              className={`absolute inset-4 rounded-full transition-transform duration-100 ${ringColor}`}
              style={{ transform: `scale(${ringScale})`, opacity: ringOpacity }}
            />
            <div
              aria-hidden="true"
              className={`absolute inset-7 rounded-full transition-transform duration-150 ${ringColor}`}
              style={{
                transform: `scale(${1 + activeEnergy * 0.14})`,
                opacity: ringOpacity * 0.7,
              }}
            />
            <div className="relative z-10 rounded-full p-1 bg-white shadow-sm border border-[#E2E6ED]">
              <StudentAvatar
                src={persona.avatarUrl}
                alt={persona.studentName}
                initials={persona.initials}
                sizeClass="w-28 h-28 sm:w-32 sm:h-32"
              />
            </div>
          </div>

          <h3 className="mt-4 text-2xl font-semibold tracking-tight text-[#141923]">
            {persona.studentName}
          </h3>
          <p className="mt-0.5 text-sm text-[#525C6C]">
            {persona.label} · Voice: {persona.voiceName}
          </p>

          {/* Symmetric Live Waveform */}
          <div aria-hidden="true" className="mt-6 h-10 flex items-center justify-center gap-1.5">
            {WAVEFORM_WEIGHTS.map((weight, idx) => {
              const heightScale =
                callStatus === 'connecting'
                  ? 0.25 + (idx % 3) * 0.15
                  : 0.16 + activeEnergy * weight * 0.92;
              return (
                <span
                  key={idx}
                  className={`w-1 h-9 rounded-full transition-transform duration-100 origin-center ${barColor}`}
                  style={{ transform: `scaleY(${Math.min(1, heightScale)})` }}
                />
              );
            })}
          </div>

          <p
            aria-live="polite"
            className={`mt-4 text-sm font-medium ${
              callStatus === 'speaking'
                ? 'text-hs-primary'
                : callStatus === 'listening' && !isMuted
                ? 'text-[#047857]'
                : callStatus === 'error'
                ? 'text-[#B91C1C]'
                : 'text-[#525C6C]'
            }`}
          >
            {statusLabel}
          </p>

          {showCaptions && (
            <div className="mt-5 max-w-xl min-h-[56px] flex items-center justify-center">
              {liveCaptionText ? (
                <p className="text-[15px] leading-relaxed text-[#334155]">
                  <span className="font-semibold text-[#141923]">
                    {liveCaptionSpeaker === 'counsellor' ? 'You: ' : `${persona.studentName}: `}
                  </span>
                  “{liveCaptionText}”
                </p>
              ) : (
                <p className="text-sm text-[#64748B] leading-relaxed max-w-md">
                  {isCallActive
                    ? 'Speak into your microphone. You may switch languages live from the right panel at any time.'
                    : 'Choose your educational category, course, and language, confirm recording consent, and start the voice call.'}
                </p>
              )}
            </div>
          )}

          {/* Privacy & Recording Consent Checkbox before call */}
          {!isCallActive && platformSettings.requireConsent && (
            <label className="mt-5 max-w-lg flex items-start gap-2.5 text-left p-3.5 rounded-lg bg-[#F8FAFC] border border-[#E2E6ED] cursor-pointer select-none">
              <input
                type="checkbox"
                checked={consentAccepted}
                onChange={(e) => onConsentChange(e.target.checked)}
                className="mt-0.5 rounded border-line accent-hs-primary"
              />
              <span className="text-xs text-[#475569] leading-relaxed">
                {platformSettings.consentNotice}
              </span>
            </label>
          )}

          {errorMessage && (
            <div
              role="alert"
              className="mt-5 max-w-lg w-full flex items-start gap-3 p-4 rounded-xl bg-[#FEF2F2] border border-[#FECACA] text-[#991B1B] text-sm text-left"
            >
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
              <div className="flex-1">
                <p className="font-medium">Session notice</p>
                <p className="mt-0.5 text-[#B91C1C]">{errorMessage}</p>
              </div>
              <button
                type="button"
                onClick={onDismissError}
                className="text-xs font-medium underline shrink-0 cursor-pointer"
              >
                Dismiss
              </button>
            </div>
          )}
          {reportBanner && (
            <div
              role="status"
              className={`mt-5 max-w-lg w-full flex flex-wrap items-center justify-between gap-3 p-4 rounded-xl border text-xs text-left ${
                reportBanner.status === 'generated'
                  ? 'bg-[#ECFDF5] border-[#A7F3D0] text-[#065F46]'
                  : reportBanner.status === 'failed'
                  ? 'bg-[#FEF2F2] border-[#FECACA] text-[#991B1B]'
                  : 'bg-hs-tint border-hs-tint-border text-hs-primary'
              }`}
            >
              <div className="flex items-center gap-2 font-medium">
                {reportBanner.status === 'generating' && (
                  <Loader2 className="w-4 h-4 animate-spin shrink-0" aria-hidden="true" />
                )}
                <span>{reportBanner.message}</span>
              </div>
              {reportBanner.status === 'generated' && onViewLatestReport && (
                <button
                  type="button"
                  onClick={onViewLatestReport}
                  className="font-semibold underline whitespace-nowrap cursor-pointer"
                >
                  View Report
                </button>
              )}
              {reportBanner.status === 'failed' && onRetryLatestReport && (
                <button
                  type="button"
                  onClick={onRetryLatestReport}
                  className="font-semibold underline whitespace-nowrap cursor-pointer"
                >
                  Retry Generation
                </button>
              )}
            </div>
          )}
        </div>

        {/* Bottom Controls — Single END CALL button automatically generates evaluation report */}
        <div className="px-6 py-5 border-t border-line flex flex-wrap items-center justify-center gap-3">
          {!isCallActive ? (
            <button
              type="button"
              onClick={onStartCall}
              disabled={isEndingCall || !canStart}
              className="inline-flex items-center justify-center gap-2 px-7 py-3.5 min-h-[48px] text-sm font-semibold text-white bg-hs-primary hover:bg-hs-primary-hover rounded-xl transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
            >
              <PhoneCall className="w-4 h-4" aria-hidden="true" />
              <span>{callStatus === 'ended' ? 'Start New Voice Call' : 'Start Call'}</span>
            </button>
          ) : (
            <>
              <button
                type="button"
                onClick={onToggleMute}
                disabled={callStatus === 'connecting' || isEndingCall}
                aria-pressed={isMuted}
                className={`inline-flex items-center justify-center gap-2 px-5 py-3.5 min-h-[48px] text-sm font-semibold rounded-xl transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50 ${
                  isMuted
                    ? 'bg-[#FEF2F2] text-[#B91C1C] border border-[#FECACA]'
                    : 'bg-surface-muted text-ink hover:bg-line'
                }`}
              >
                {isMuted ? (
                  <MicOff className="w-4 h-4" aria-hidden="true" />
                ) : (
                  <Mic className="w-4 h-4" aria-hidden="true" />
                )}
                <span>{isMuted ? 'Unmute Mic' : 'Mute Mic'}</span>
              </button>

              <button
                type="button"
                onClick={onEndCall}
                disabled={isEndingCall}
                className="inline-flex items-center justify-center gap-2 px-7 py-3.5 min-h-[48px] text-sm font-semibold text-white bg-[#DC2626] hover:bg-[#B91C1C] rounded-xl transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
              >
                {isEndingCall ? (
                  <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                ) : (
                  <PhoneOff className="w-4 h-4" aria-hidden="true" />
                )}
                <span>{isEndingCall ? 'Ending Call...' : 'End Call'}</span>
              </button>
            </>
          )}
        </div>
        {isCallActive && (
          <p className="pb-3.5 px-6 text-center text-[11px] text-ink-muted">
            Clicking <span className="font-semibold text-ink">End Call</span> automatically saves the
            transcript and generates your standardized English evaluation report.
          </p>
        )}
      </section>

      {/* Right Control Deck */}
      <aside className="xl:col-span-4 bg-white border border-[#E2E6ED] rounded-xl divide-y divide-[#E2E6ED]">
        <div className="p-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-semibold text-[#141923]">Scenario Configuration</h3>
            <button
              type="button"
              onClick={onRandomizeScenario}
              disabled={isCallActive}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-hs-primary hover:underline whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-40"
            >
              <Shuffle className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Randomise</span>
            </button>
          </div>

          <div>
            <label htmlFor="va-category" className="block text-xs font-medium text-[#525C6C] mb-1">
              Educational Category
            </label>
            <select
              id="va-category"
              value={categoryId}
              disabled={isCallActive}
              onChange={(e) => onCategoryChange(e.target.value as CategoryId)}
              className="w-full rounded-lg border border-line bg-surface-muted px-3 py-2 text-sm text-ink focus:border-hs-primary focus:bg-white focus:outline-none disabled:opacity-70"
            >
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="va-course" className="block text-xs font-medium text-[#525C6C] mb-1">
              Target Course / Exam
            </label>
            <select
              id="va-course"
              value={courseName}
              disabled={isCallActive}
              onChange={(e) => onCourseChange(e.target.value)}
              className="w-full rounded-lg border border-line bg-surface-muted px-3 py-2 text-sm text-ink focus:border-hs-primary focus:bg-white focus:outline-none disabled:opacity-70"
            >
              {category.courses.map((course) => (
                <option key={course} value={course}>
                  {course}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="va-language" className="block text-xs font-medium text-[#525C6C] mb-1">
              Conversation Language {isCallActive ? '(switch live)' : '(9 supported)'}
            </label>
            <select
              id="va-language"
              value={language}
              onChange={(e) => onLanguageChange(e.target.value as LanguageCode)}
              className="w-full rounded-lg border border-line bg-surface-muted px-3 py-2 text-sm text-ink focus:border-hs-primary focus:bg-white focus:outline-none"
            >
              {SUPPORTED_LANGUAGES.map((lang) => (
                <option key={lang.code} value={lang.code}>
                  {lang.label} — {lang.nativeLabel}
                  {lang.regionHint ? ` (${lang.regionHint})` : ''}
                </option>
              ))}
            </select>
          </div>

          <div>
            <span className="block text-xs font-medium text-[#525C6C] mb-1.5">Difficulty Level</span>
            <div className="grid grid-cols-3 gap-1 p-1 bg-[#F1F3F6] rounded-lg">
              {DIFFICULTY_TIERS.map((d) => {
                const active = d.tier === difficulty;
                return (
                  <button
                    key={d.tier}
                    type="button"
                    onClick={() => onDifficultyChange(d.tier)}
                    className={`py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      active
                        ? 'bg-white text-[#141923] shadow-sm'
                        : 'text-[#525C6C] hover:text-[#141923]'
                    }`}
                  >
                    {d.tier}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Domains Covered */}
        <div className="p-5">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-sm font-semibold text-[#141923]">Admission Topics Covered</h3>
            <span className="text-xs font-mono tabular-nums text-[#525C6C]">
              {coveredDomains.length} / {DOMAIN_KEYWORDS.length}
            </span>
          </div>
          <ul className="grid grid-cols-1 sm:grid-cols-2 gap-x-3 gap-y-2">
            {DOMAIN_KEYWORDS.map((domain) => {
              const hit = coveredDomains.includes(domain.label);
              return (
                <li key={domain.id} className="flex items-center gap-2 text-xs min-w-0">
                  <span
                    className={`w-4 h-4 rounded flex items-center justify-center shrink-0 border ${
                      hit
                        ? 'bg-[#047857] border-[#047857] text-white'
                        : 'bg-white border-[#CBD5E1] text-transparent'
                    }`}
                  >
                    <Check className="w-3 h-3" />
                  </span>
                  <span className={`truncate ${hit ? 'font-medium text-[#141923]' : 'text-[#525C6C]'}`}>
                    {domain.label}
                  </span>
                </li>
              );
            })}
          </ul>
          <p className="mt-3 text-[11px] text-[#64748B] font-mono tabular-nums">
            Target: 8–12 min · Limit: {platformSettings.maxSessionMinutes} min / {platformSettings.maxTurnsPerSession} exchanges
          </p>
        </div>

        {/* Collapsible Live Transcript */}
        <div>
          <button
            type="button"
            onClick={() => setShowTranscript((v) => !v)}
            className="w-full px-5 py-4 flex items-center justify-between text-left hover:bg-[#F8FAFC] transition-colors cursor-pointer"
          >
            <span className="text-sm font-semibold text-[#141923]">
              Original Transcript ({transcript.length})
            </span>
            {showTranscript ? (
              <ChevronUp className="w-4 h-4 text-[#525C6C]" aria-hidden="true" />
            ) : (
              <ChevronDown className="w-4 h-4 text-[#525C6C]" aria-hidden="true" />
            )}
          </button>
          {showTranscript && (
            <div className="px-5 pb-5 max-h-60 overflow-y-auto stage-scroll space-y-2.5 border-t border-[#F1F3F6] pt-3">
              {transcript.length === 0 ? (
                <p className="text-xs text-[#64748B]">
                  Live spoken speech-to-text transcript will appear here once the call starts.
                </p>
              ) : (
                transcript.map((item, idx) => (
                  <p key={idx} className="text-xs leading-relaxed text-[#475569]">
                    <strong className="text-[#141923]">
                      {item.role === 'student' ? persona.studentName : 'You'}:
                    </strong>{' '}
                    {item.text}
                  </p>
                ))
              )}
            </div>
          )}
        </div>
      </aside>
    </div>
  );
}
