import { useMemo } from 'react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { ArrowRight, Download, PhoneCall } from 'lucide-react';
import { EDUCATIONAL_CATEGORIES, getPerformanceStyle, SUPPORTED_LANGUAGES } from '../data/catalog';
import type {
  CategoryId,
  CounsellorRecord,
  EducationalCategory,
  LanguageCode,
  VoiceSessionRecord,
} from '../types/domain';

interface CounsellorDashboardViewProps {
  counsellor: CounsellorRecord;
  sessions: VoiceSessionRecord[];
  categories?: EducationalCategory[];
  onQuickStartVoice: (categoryId: CategoryId, course: string, lang: LanguageCode) => void;
  onOpenReport: (session: VoiceSessionRecord) => void;
  onPreviewPdf: (session: VoiceSessionRecord) => void;
  onOpenVoiceAgent: () => void;
}

export function CounsellorDashboardView({
  counsellor,
  sessions,
  categories = EDUCATIONAL_CATEGORIES,
  onQuickStartVoice,
  onOpenReport,
  onPreviewPdf,
  onOpenVoiceAgent,
}: CounsellorDashboardViewProps) {
  const evaluated = useMemo(
    () => sessions.filter((s) => s.status === 'evaluated'),
    [sessions]
  );

  const avgScore = useMemo(() => {
    if (evaluated.length === 0) return 0;
    return Math.round(evaluated.reduce((sum, s) => sum + s.totalScore, 0) / evaluated.length);
  }, [evaluated]);

  const bestScore = useMemo(
    () => (evaluated.length ? Math.max(...evaluated.map((s) => s.totalScore)) : 0),
    [evaluated]
  );

  const chartData = useMemo(
    () =>
      [...evaluated]
        .sort((a, b) => a.createdAtMs - b.createdAtMs)
        .slice(-12)
        .map((s) => ({
          label: new Date(s.createdAtMs).toLocaleDateString(undefined, {
            month: 'short',
            day: 'numeric',
          }),
          score: s.totalScore,
        })),
    [evaluated]
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs font-mono text-[#525C6C] mb-1">
            {counsellor.counsellorCode} · {counsellor.department}
          </p>
          <h1 className="text-2xl font-semibold tracking-tight text-[#141923]">
            Welcome back, {counsellor.displayName}
          </h1>
        </div>
        <button
          type="button"
          onClick={onOpenVoiceAgent}
          className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-hs-primary hover:bg-hs-primary-hover rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <PhoneCall className="w-4 h-4" aria-hidden="true" />
          <span>Call Priyanka Shahane</span>
        </button>
      </div>

      {/* KPI Strip */}
      <section className="bg-white border border-[#E2E6ED] rounded-xl grid grid-cols-1 sm:grid-cols-3 divide-y sm:divide-y-0 sm:divide-x divide-[#E2E6ED]">
        <div className="p-6">
          <p className="text-xs text-[#525C6C]">My Completed Sessions</p>
          <p className="mt-1 text-3xl font-mono font-semibold tabular-nums text-[#141923]">
            {evaluated.length}
          </p>
        </div>
        <div className="p-6">
          <p className="text-xs text-[#525C6C]">Average Performance Score</p>
          <p className="mt-1 text-3xl font-mono font-semibold tabular-nums text-[#141923]">
            {avgScore}
            <span className="text-sm font-normal text-[#64748B]"> / 100</span>
          </p>
        </div>
        <div className="p-6">
          <p className="text-xs text-[#525C6C]">Best Session Score</p>
          <p className="mt-1 text-3xl font-mono font-semibold tabular-nums text-[#047857]">
            {bestScore}
            <span className="text-sm font-normal text-[#64748B]"> / 100</span>
          </p>
        </div>
      </section>

      {/* Quick Launch Categories */}
      <section className="space-y-3">
        <h2 className="text-base font-semibold text-[#141923]">Start by educational category</h2>
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
          {categories.map((cat) => {
            const defaultLang = (counsellor.assignedLanguages[0] || 'en') as LanguageCode;
            const firstCourse = cat.courses[0] || 'General Counselling';
            return (
              <div
                key={cat.id}
                className="bg-white border border-[#E2E6ED] rounded-xl p-5 flex flex-col justify-between"
              >
                <div>
                  <h3 className="text-base font-semibold text-[#141923]">{cat.label}</h3>
                  <p className="mt-1 text-xs text-[#525C6C] leading-relaxed">{cat.description}</p>
                  <p className="mt-2.5 text-[11px] text-[#64748B]">
                    {cat.courses.slice(0, 5).join(', ')}
                    {cat.courses.length > 5 ? '...' : ''}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onQuickStartVoice(cat.id, firstCourse, defaultLang)}
                  className="mt-4 inline-flex items-center gap-1.5 text-xs font-semibold text-hs-primary hover:underline cursor-pointer"
                >
                  <span>Practice {firstCourse}</span>
                  <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              </div>
            );
          })}
        </div>
      </section>

      {/* Progress Chart & Language Pills */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <section className="lg:col-span-8 bg-white border border-[#E2E6ED] rounded-xl p-6">
          <h2 className="text-base font-semibold text-[#141923]">My score progression</h2>
          <p className="text-xs text-[#525C6C] mb-4">Evaluated voice sessions out of 100.</p>
          {chartData.length === 0 ? (
            <div className="h-52 flex items-center justify-center text-sm text-[#64748B]">
              Complete your first voice counselling session to see your progress curve.
            </div>
          ) : (
            <div className="h-56 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={chartData} margin={{ top: 8, right: 16, left: -12, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E6ED" />
                  <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#525C6C' }} />
                  <YAxis domain={[0, 100]} tick={{ fontSize: 11, fill: '#525C6C' }} />
                  <Tooltip />
                  <Area
                    type="monotone"
                    dataKey="score"
                    name="Score"
                    stroke="#D94E2A"
                    fill="#D94E2A"
                    fillOpacity={0.14}
                    strokeWidth={2}
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          )}
        </section>

        <section className="lg:col-span-4 bg-white border border-[#E2E6ED] rounded-xl p-6">
          <h2 className="text-base font-semibold text-[#141923]">Supported Voice Languages</h2>
          <p className="text-xs text-[#525C6C] mt-1 mb-4">
            Start a call in any of the 9 languages with automatic English evaluation.
          </p>
          <div className="grid grid-cols-3 gap-2">
            {SUPPORTED_LANGUAGES.map((lang) => (
              <button
                key={lang.code}
                type="button"
                onClick={() => onQuickStartVoice('science_medical', 'MBBS', lang.code)}
                className="p-2.5 rounded-lg border border-line hover:border-hs-primary hover:bg-hs-tint text-center transition-colors cursor-pointer"
              >
                <p className="text-sm font-semibold text-[#141923] leading-tight">
                  {lang.nativeLabel}
                </p>
                <p className="text-[11px] text-[#64748B] mt-0.5">{lang.label}</p>
              </button>
            ))}
          </div>
        </section>
      </div>

      {/* Recent Reports */}
      {sessions.length > 0 && (
        <section className="bg-white border border-[#E2E6ED] rounded-xl overflow-hidden">
          <div className="px-6 py-4 border-b border-[#E2E6ED]">
            <h2 className="text-base font-semibold text-[#141923]">Recent sessions</h2>
          </div>
          <div className="divide-y divide-[#F1F3F6]">
            {sessions.slice(0, 6).map((s) => {
              const style = getPerformanceStyle(s.performanceLevel);
              return (
                <div key={s.id} className="px-6 py-4 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <p className="text-sm font-semibold text-[#141923]">
                      {s.courseName} · {s.languageLabel}
                    </p>
                    <p className="text-xs text-[#64748B] font-mono">
                      {s.sessionCode} · {new Date(s.createdAtMs).toLocaleDateString()} · {s.difficulty}
                    </p>
                  </div>
                  <div className="flex items-center gap-3">
                    {s.status === 'evaluated' ? (
                      <>
                        <span className={`font-mono tabular-nums text-sm font-semibold ${style.text}`}>
                          {s.totalScore} / 100
                        </span>
                        <button
                          type="button"
                          onClick={() => onOpenReport(s)}
                          className="px-3 py-1.5 text-xs font-semibold text-[#141923] bg-[#F1F3F6] hover:bg-[#E2E6ED] rounded-lg cursor-pointer"
                        >
                          Report
                        </button>
                        <button
                          type="button"
                          aria-label={`Download PDF for ${s.sessionCode}`}
                          onClick={() => onPreviewPdf(s)}
                          className="p-2 text-ink-muted hover:text-hs-primary cursor-pointer"
                        >
                          <Download className="w-4 h-4" aria-hidden="true" />
                        </button>
                      </>
                    ) : (
                      <span className="text-xs text-[#64748B] capitalize">{s.status}</span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}
    </div>
  );
}
