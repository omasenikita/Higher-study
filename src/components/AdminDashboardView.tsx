import { useMemo, useState } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Download } from 'lucide-react';
import { EDUCATIONAL_CATEGORIES, getPerformanceStyle, SUPPORTED_LANGUAGES } from '../data/catalog';
import type { CounsellorRecord, EducationalCategory, VoiceSessionRecord } from '../types/domain';

interface AdminDashboardViewProps {
  counsellors: CounsellorRecord[];
  sessions: VoiceSessionRecord[];
  categories?: EducationalCategory[];
  loading: boolean;
  onDownloadCombinedPdf: () => void;
  onOpenReport: (session: VoiceSessionRecord) => void;
  onNavigateLive: () => void;
}

type TimeRange = 'daily' | 'weekly' | 'monthly';

export function AdminDashboardView({
  counsellors,
  sessions,
  categories = EDUCATIONAL_CATEGORIES,
  loading,
  onDownloadCombinedPdf,
  onOpenReport,
  onNavigateLive,
}: AdminDashboardViewProps) {
  const [range, setRange] = useState<TimeRange>('daily');

  const evaluated = useMemo(
    () => sessions.filter((s) => s.status === 'evaluated'),
    [sessions]
  );
  const ongoing = useMemo(
    () => sessions.filter((s) => s.status === 'ongoing'),
    [sessions]
  );
  const incompleteCalls = useMemo(
    () => sessions.filter((s) => s.status === 'completed').length,
    [sessions]
  );
  const avgDurationLabel = useMemo(() => {
    const withDur = sessions.filter((s) => s.durationSeconds > 0);
    if (withDur.length === 0) return '0m 00s';
    const avgSec = Math.round(
      withDur.reduce((sum, s) => sum + s.durationSeconds, 0) / withDur.length
    );
    const m = Math.floor(avgSec / 60);
    const s = avgSec % 60;
    return `${m}m ${String(s).padStart(2, '0')}s`;
  }, [sessions]);

  const avgScore = useMemo(() => {
    if (evaluated.length === 0) return 0;
    return Math.round(
      evaluated.reduce((sum, s) => sum + s.totalScore, 0) / evaluated.length
    );
  }, [evaluated]);

  const trendData = useMemo(() => {
    const bucketMap = new Map<string, { label: string; sessions: number; scoreSum: number; scored: number }>();
    const sorted = [...sessions].sort((a, b) => a.createdAtMs - b.createdAtMs);
    for (const s of sorted) {
      const d = new Date(s.createdAtMs);
      let key = '';
      if (range === 'daily') {
        key = d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
      } else if (range === 'weekly') {
        const weekStart = new Date(d);
        weekStart.setDate(d.getDate() - d.getDay());
        key = `Wk ${weekStart.toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}`;
      } else {
        key = d.toLocaleDateString(undefined, { month: 'short', year: '2-digit' });
      }
      const existing = bucketMap.get(key) ?? { label: key, sessions: 0, scoreSum: 0, scored: 0 };
      existing.sessions += 1;
      if (s.status === 'evaluated') {
        existing.scoreSum += s.totalScore;
        existing.scored += 1;
      }
      bucketMap.set(key, existing);
    }
    return Array.from(bucketMap.values()).map((b) => ({
      label: b.label,
      sessions: b.sessions,
      avgScore: b.scored > 0 ? Math.round(b.scoreSum / b.scored) : 0,
    }));
  }, [sessions, range]);

  const courseStats = useMemo(() => {
    return categories.map((cat) => {
      const items = sessions.filter((s) => s.categoryId === cat.id);
      const evalItems = items.filter((s) => s.status === 'evaluated');
      return {
        category: cat.shortLabel,
        sessions: items.length,
        avgScore:
          evalItems.length > 0
            ? Math.round(evalItems.reduce((sum, x) => sum + x.totalScore, 0) / evalItems.length)
            : 0,
      };
    });
  }, [categories, sessions]);

  const languageStats = useMemo(() => {
    return SUPPORTED_LANGUAGES.map((lang) => ({
      language: lang.label,
      sessions: sessions.filter((s) => s.language === lang.code).length,
    })).filter((l) => l.sessions > 0);
  }, [sessions]);

  const bestPerformers = useMemo(
    () =>
      [...counsellors]
        .filter((c) => c.totalSessions > 0)
        .sort((a, b) => b.averageScore - a.averageScore)
        .slice(0, 5),
    [counsellors]
  );

  const needsImprovement = useMemo(
    () =>
      [...counsellors]
        .filter((c) => c.totalSessions > 0 && c.averageScore < 70)
        .sort((a, b) => a.averageScore - b.averageScore)
        .slice(0, 5),
    [counsellors]
  );

  if (loading) {
    return (
      <div className="space-y-6">
        <div className="h-28 rounded-xl bg-white border border-[#E2E6ED] animate-pulse" />
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="h-72 rounded-xl bg-white border border-[#E2E6ED] animate-pulse" />
          <div className="h-72 rounded-xl bg-white border border-[#E2E6ED] animate-pulse" />
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-[#141923]">Admin Dashboard</h1>
          <p className="mt-1 text-sm text-[#525C6C]">
            Platform-wide analytics across counsellors, Priyanka Shahane voice calls, courses, and languages.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          {ongoing.length > 0 && (
            <button
              type="button"
              onClick={onNavigateLive}
              className="px-4 py-2 text-xs font-semibold text-[#047857] bg-[#ECFDF5] border border-[#A7F3D0] rounded-lg hover:bg-[#D1FAE5] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Monitor {ongoing.length} Live {ongoing.length === 1 ? 'Call' : 'Calls'}
            </button>
          )}
          <button
            type="button"
            onClick={onDownloadCombinedPdf}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-hs-primary hover:bg-hs-primary-hover rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Download Report PDF</span>
          </button>
        </div>
      </div>

      {/* KPI Strip — Branded Higher.Study Metrics */}
      <section className="bg-surface border border-line rounded-xl grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 divide-y md:divide-y-0 md:divide-x divide-line">
        <div className="p-5">
          <p className="text-xs text-ink-muted">Total Calls</p>
          <p className="mt-1.5 text-2xl font-mono font-semibold tabular-nums text-hs-navy">
            {sessions.length}
          </p>
          <p className="mt-1 text-[11px] text-ink-muted font-mono tabular-nums">
            {ongoing.length} live now
          </p>
        </div>
        <div className="p-5">
          <p className="text-xs text-ink-muted">Completed Calls</p>
          <p className="mt-1.5 text-2xl font-mono font-semibold tabular-nums text-hs-primary">
            {evaluated.length}
          </p>
          <p className="mt-1 text-[11px] text-ink-muted">Evaluated reports</p>
        </div>
        <div className="p-5">
          <p className="text-xs text-ink-muted">Incomplete / Missed</p>
          <p className="mt-1.5 text-2xl font-mono font-semibold tabular-nums text-[#B45309]">
            {incompleteCalls}
          </p>
          <p className="mt-1 text-[11px] text-ink-muted">Pending evaluation</p>
        </div>
        <div className="p-5">
          <p className="text-xs text-ink-muted">Active Counsellors</p>
          <p className="mt-1.5 text-2xl font-mono font-semibold tabular-nums text-hs-navy">
            {counsellors.filter((c) => c.status === 'active').length}
          </p>
          <p className="mt-1 text-[11px] text-ink-muted font-mono tabular-nums">
            of {counsellors.length} total
          </p>
        </div>
        <div className="p-5">
          <p className="text-xs text-ink-muted">Avg Call Duration</p>
          <p className="mt-1.5 text-2xl font-mono font-semibold tabular-nums text-hs-teal">
            {avgDurationLabel}
          </p>
          <p className="mt-1 text-[11px] text-ink-muted">Target: 8–12 min</p>
        </div>
        <div className="p-5">
          <p className="text-xs text-ink-muted">Average Score</p>
          <p className="mt-1.5 text-2xl font-mono font-semibold tabular-nums text-hs-navy">
            {avgScore}
            <span className="text-xs font-normal text-ink-muted"> / 100</span>
          </p>
          <p className="mt-1 text-[11px] text-ink-muted">English rubric</p>
        </div>
      </section>

      {/* Performance Trend Chart */}
      <section className="bg-white border border-[#E2E6ED] rounded-xl p-6">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
          <div>
            <h2 className="text-base font-semibold text-[#141923]">Performance trend</h2>
            <p className="text-xs text-[#525C6C]">Average counsellor score over time.</p>
          </div>
          <div className="flex items-center gap-1 p-1 bg-[#F1F3F6] rounded-lg">
            {(['daily', 'weekly', 'monthly'] as TimeRange[]).map((r) => (
              <button
                key={r}
                type="button"
                onClick={() => setRange(r)}
                className={`px-3 py-1.5 text-xs font-medium capitalize rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  range === r ? 'bg-white text-[#141923] shadow-sm' : 'text-[#525C6C]'
                }`}
              >
                {r}
              </button>
            ))}
          </div>
        </div>

        {trendData.length === 0 ? (
          <div className="h-60 flex items-center justify-center text-sm text-[#64748B]">
            No completed sessions yet. Performance trends will appear after counsellors finish calls.
          </div>
        ) : (
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={trendData} margin={{ top: 8, right: 16, left: -12, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E6ED" />
                <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#525C6C' }} />
                <YAxis domain={[0, 100]} tick={{ fontSize: 11, fill: '#525C6C' }} />
                <Tooltip />
                <Area
                  type="monotone"
                  dataKey="avgScore"
                  name="Avg Score"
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

      {/* Course-wise & Language-wise Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <section className="bg-surface border border-line rounded-xl p-6">
          <h2 className="text-base font-semibold text-hs-navy">Course-wise statistics</h2>
          <p className="text-xs text-ink-muted mb-4">Sessions completed per educational category.</p>
          <div className="h-60 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={courseStats} margin={{ top: 8, right: 12, left: -18, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                <XAxis dataKey="category" tick={{ fontSize: 11, fill: '#475569' }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#475569' }} />
                <Tooltip />
                <Bar dataKey="sessions" name="Sessions" fill="#D94E2A" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>

        <section className="bg-surface border border-line rounded-xl p-6">
          <h2 className="text-base font-semibold text-hs-navy">Language-wise statistics</h2>
          <p className="text-xs text-ink-muted mb-4">Distribution across the 9 supported languages.</p>
          {languageStats.length === 0 ? (
            <div className="h-60 flex items-center justify-center text-sm text-ink-muted">
              No language usage recorded yet.
            </div>
          ) : (
            <div className="h-60 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={languageStats} margin={{ top: 8, right: 12, left: -18, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                  <XAxis dataKey="language" tick={{ fontSize: 11, fill: '#475569' }} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#475569' }} />
                  <Tooltip />
                  <Bar dataKey="sessions" name="Sessions" fill="#111827" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </section>
      </div>

      {/* Top Performers & Needs Improvement */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <section className="bg-white border border-[#E2E6ED] rounded-xl overflow-hidden">
          <div className="px-6 py-4 border-b border-[#E2E6ED]">
            <h2 className="text-base font-semibold text-[#141923]">Best-performing counsellors</h2>
          </div>
          {bestPerformers.length === 0 ? (
            <p className="p-6 text-sm text-[#64748B]">
              Rankings appear once counsellors complete evaluated sessions.
            </p>
          ) : (
            <table className="w-full text-left text-sm">
              <thead className="bg-[#F8FAFC] text-xs text-[#525C6C] border-b border-[#E2E6ED]">
                <tr>
                  <th className="py-2.5 px-6">Counsellor</th>
                  <th className="py-2.5 px-4 text-right">Sessions</th>
                  <th className="py-2.5 px-6 text-right">Avg Score</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F1F3F6]">
                {bestPerformers.map((c) => (
                  <tr key={c.id}>
                    <td className="py-3 px-6">
                      <p className="font-medium text-[#141923]">{c.displayName}</p>
                      <p className="text-xs text-[#64748B] font-mono">{c.counsellorCode}</p>
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-[#525C6C]">
                      {c.totalSessions}
                    </td>
                    <td className="py-3 px-6 text-right font-mono tabular-nums font-semibold text-[#047857]">
                      {Math.round(c.averageScore)} / 100
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </section>

        <section className="bg-white border border-[#E2E6ED] rounded-xl overflow-hidden">
          <div className="px-6 py-4 border-b border-[#E2E6ED]">
            <h2 className="text-base font-semibold text-[#141923]">Counsellors requiring improvement</h2>
          </div>
          {needsImprovement.length === 0 ? (
            <p className="p-6 text-sm text-[#64748B]">
              No counsellors currently average below 70 / 100.
            </p>
          ) : (
            <table className="w-full text-left text-sm">
              <thead className="bg-[#F8FAFC] text-xs text-[#525C6C] border-b border-[#E2E6ED]">
                <tr>
                  <th className="py-2.5 px-6">Counsellor</th>
                  <th className="py-2.5 px-4 text-right">Sessions</th>
                  <th className="py-2.5 px-6 text-right">Avg Score</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F1F3F6]">
                {needsImprovement.map((c) => (
                  <tr key={c.id}>
                    <td className="py-3 px-6">
                      <p className="font-medium text-[#141923]">{c.displayName}</p>
                      <p className="text-xs text-[#64748B] font-mono">{c.counsellorCode}</p>
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-[#525C6C]">
                      {c.totalSessions}
                    </td>
                    <td className="py-3 px-6 text-right font-mono tabular-nums font-semibold text-[#C2410C]">
                      {Math.round(c.averageScore)} / 100
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </section>
      </div>

      {/* Recent Evaluated Sessions */}
      {evaluated.length > 0 && (
        <section className="bg-white border border-[#E2E6ED] rounded-xl overflow-hidden">
          <div className="px-6 py-4 border-b border-[#E2E6ED]">
            <h2 className="text-base font-semibold text-[#141923]">Recent evaluated sessions</h2>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-[#F8FAFC] text-xs text-[#525C6C] border-b border-[#E2E6ED]">
                <tr>
                  <th className="py-3 px-6">Session</th>
                  <th className="py-3 px-4">Counsellor</th>
                  <th className="py-3 px-4">Course</th>
                  <th className="py-3 px-4">Language</th>
                  <th className="py-3 px-4 text-right">Score</th>
                  <th className="py-3 px-6 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F1F3F6]">
                {evaluated.slice(0, 8).map((s) => {
                  const style = getPerformanceStyle(s.performanceLevel);
                  return (
                    <tr key={s.id} className="hover:bg-[#F8FAFC]">
                      <td className="py-3 px-6 font-mono text-xs text-[#525C6C]">{s.sessionCode}</td>
                      <td className="py-3 px-4 font-medium text-[#141923]">{s.counsellorName}</td>
                      <td className="py-3 px-4 text-[#334155]">{s.courseName}</td>
                      <td className="py-3 px-4 text-[#525C6C]">{s.languageLabel}</td>
                      <td className={`py-3 px-4 text-right font-mono tabular-nums font-semibold ${style.text}`}>
                        {s.totalScore} / 100
                      </td>
                      <td className="py-3 px-6 text-right">
                        <button
                          type="button"
                          onClick={() => onOpenReport(s)}
                          className="text-xs font-semibold text-hs-primary hover:underline cursor-pointer"
                        >
                          View Report
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
}
