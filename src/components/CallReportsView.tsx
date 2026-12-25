import { useMemo, useState } from 'react';
import { Download, Loader2, RefreshCw, Search } from 'lucide-react';
import { getPerformanceStyle } from '../data/catalog';
import type {
  AdminAccountRecord,
  CounsellorRecord,
  ReportStatus,
  VoiceSessionRecord,
} from '../types/domain';

interface CallReportsViewProps {
  isAdmin: boolean;
  sessions: VoiceSessionRecord[];
  counsellors?: CounsellorRecord[];
  admins?: AdminAccountRecord[];
  retryingIds: Set<string>;
  onOpenReport: (session: VoiceSessionRecord) => void;
  onPreviewPdf: (session: VoiceSessionRecord) => void;
  onRetryReport: (session: VoiceSessionRecord) => void;
  onRefresh: () => Promise<void>;
}

const REPORT_STATUS_FILTERS: Array<'all' | ReportStatus> = [
  'all',
  'Report Generated',
  'Report Generating',
  'Report Generation Pending',
  'Report Generation Failed',
  'Call In Progress',
  'Call Ended',
];

function formatDuration(totalSec: number): string {
  const m = Math.floor(totalSec / 60);
  const s = totalSec % 60;
  return `${m}m ${String(s).padStart(2, '0')}s`;
}

function getReportStatusTone(status: ReportStatus): string {
  switch (status) {
    case 'Report Generated':
      return 'text-[#047857] bg-[#ECFDF5] border-[#A7F3D0]';
    case 'Report Generating':
    case 'Report Generation Pending':
      return 'text-hs-primary bg-hs-tint border-hs-tint-border';
    case 'Report Generation Failed':
      return 'text-[#B91C1C] bg-[#FEF2F2] border-[#FECACA]';
    case 'Call In Progress':
      return 'text-[#0F766E] bg-[#F0FDFA] border-[#99F6E4]';
    default:
      return 'text-ink-muted bg-surface-muted border-line';
  }
}

export function CallReportsView({
  isAdmin,
  sessions,
  counsellors = [],
  admins = [],
  retryingIds,
  onOpenReport,
  onPreviewPdf,
  onRetryReport,
  onRefresh,
}: CallReportsViewProps) {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | ReportStatus>('all');
  const [dateFilter, setDateFilter] = useState('');
  const [refreshing, setRefreshing] = useState(false);

  const metrics = useMemo(() => {
    const completedCalls = sessions.filter((s) => s.status !== 'ongoing').length;
    const generated = sessions.filter((s) => s.reportStatus === 'Report Generated');
    const pending = sessions.filter(
      (s) =>
        s.reportStatus === 'Report Generation Pending' ||
        s.reportStatus === 'Report Generating'
    ).length;
    const failed = sessions.filter((s) => s.reportStatus === 'Report Generation Failed').length;
    const avgScore =
      generated.length > 0
        ? Math.round(generated.reduce((sum, s) => sum + s.totalScore, 0) / generated.length)
        : 0;

    return {
      totalRegisteredUsers: admins.length + counsellors.length,
      totalAdmins: admins.length,
      totalCounsellors: counsellors.length,
      totalCalls: sessions.length,
      completedCalls,
      generatedCount: generated.length,
      pending,
      failed,
      avgScore,
    };
  }, [admins.length, counsellors.length, sessions]);

  const counsellorWiseScores = useMemo(() => {
    if (!isAdmin) return [];
    const map = new Map<
      string,
      { name: string; code: string; total: number; generated: number; scoreSum: number; failed: number }
    >();
    for (const s of sessions) {
      const key = s.counsellorUid || s.counsellorCode || s.counsellorName;
      const cur = map.get(key) ?? {
        name: s.counsellorName,
        code: s.counsellorCode,
        total: 0,
        generated: 0,
        scoreSum: 0,
        failed: 0,
      };
      cur.total += 1;
      if (s.reportStatus === 'Report Generated') {
        cur.generated += 1;
        cur.scoreSum += s.totalScore;
      } else if (s.reportStatus === 'Report Generation Failed') {
        cur.failed += 1;
      }
      map.set(key, cur);
    }
    return Array.from(map.values())
      .map((item) => ({
        ...item,
        avgScore: item.generated > 0 ? Math.round(item.scoreSum / item.generated) : 0,
      }))
      .sort((a, b) => b.avgScore - a.avgScore);
  }, [isAdmin, sessions]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return sessions.filter((s) => {
      if (statusFilter !== 'all' && s.reportStatus !== statusFilter) return false;
      if (dateFilter) {
        const d = new Date(s.callStartTimeMs || s.createdAtMs).toISOString().slice(0, 10);
        if (d !== dateFilter) return false;
      }
      if (!q) return true;
      return (
        s.sessionCode.toLowerCase().includes(q) ||
        s.counsellorName.toLowerCase().includes(q) ||
        s.counsellorCode.toLowerCase().includes(q) ||
        s.courseName.toLowerCase().includes(q) ||
        s.languageLabel.toLowerCase().includes(q)
      );
    });
  }, [sessions, search, statusFilter, dateFilter]);

  const handleRefreshClick = async () => {
    setRefreshing(true);
    try {
      await onRefresh();
    } finally {
      setRefreshing(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-ink">
            {isAdmin ? 'Call Reports & Analytics' : 'My Call Reports'}
          </h1>
          <p className="mt-1 text-sm text-ink-muted">
            {isAdmin
              ? 'Monitor automatically generated call evaluation reports, status lifecycle, and counsellor-wise scores.'
              : 'Review your automatically generated AI voice call evaluation reports and download PDF copies.'}
          </p>
        </div>
        <button
          type="button"
          onClick={handleRefreshClick}
          disabled={refreshing}
          className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-ink bg-surface border border-line hover:bg-surface-muted rounded-lg transition-colors cursor-pointer disabled:opacity-50"
        >
          <RefreshCw
            className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`}
            aria-hidden="true"
          />
          <span>Refresh</span>
        </button>
      </div>

      {/* KPI Summary Strip */}
      {isAdmin ? (
        <section className="bg-surface border border-line rounded-xl grid grid-cols-2 sm:grid-cols-4 xl:grid-cols-8 divide-y sm:divide-y-0 sm:divide-x divide-line">
          <MetricCell label="Total Users" value={metrics.totalRegisteredUsers} />
          <MetricCell label="Admins" value={metrics.totalAdmins} />
          <MetricCell label="Counsellors" value={metrics.totalCounsellors} />
          <MetricCell label="Total Calls" value={metrics.totalCalls} />
          <MetricCell label="Completed Calls" value={metrics.completedCalls} />
          <MetricCell
            label="Reports Generated"
            value={metrics.generatedCount}
            tone="text-[#047857]"
          />
          <MetricCell label="Reports Pending" value={metrics.pending} tone="text-hs-primary" />
          <MetricCell
            label="Reports Failed"
            value={metrics.failed}
            tone={metrics.failed > 0 ? 'text-[#B91C1C]' : 'text-ink'}
          />
        </section>
      ) : (
        <section className="bg-surface border border-line rounded-xl grid grid-cols-2 sm:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-line">
          <MetricCell label="My Total Calls" value={metrics.totalCalls} />
          <MetricCell
            label="Reports Generated"
            value={metrics.generatedCount}
            tone="text-[#047857]"
          />
          <MetricCell label="Reports Pending" value={metrics.pending} tone="text-hs-primary" />
          <MetricCell
            label="Average Score"
            value={`${metrics.avgScore} / 100`}
            tone="text-hs-navy"
          />
        </section>
      )}

      {/* Search & Filters */}
      <div className="flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-[220px] max-w-md">
          <Search
            className="w-4 h-4 text-ink-muted absolute left-3 top-1/2 -translate-y-1/2"
            aria-hidden="true"
          />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={
              isAdmin
                ? 'Search by counsellor name, call ID, or course...'
                : 'Search by call ID, course, or language...'
            }
            className="w-full rounded-lg border border-line bg-surface-muted pl-10 pr-3 py-2 text-sm text-ink focus:border-hs-primary focus:bg-white focus:outline-none"
          />
        </div>

        <select
          aria-label="Filter by report status"
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value as 'all' | ReportStatus)}
          className="rounded-lg border border-line bg-surface-muted px-3 py-2 text-sm text-ink focus:border-hs-primary focus:bg-white focus:outline-none"
        >
          {REPORT_STATUS_FILTERS.map((st) => (
            <option key={st} value={st}>
              {st === 'all' ? 'All Report Statuses' : st}
            </option>
          ))}
        </select>

        <input
          type="date"
          aria-label="Filter by call date"
          value={dateFilter}
          onChange={(e) => setDateFilter(e.target.value)}
          className="rounded-lg border border-line bg-surface-muted px-3 py-2 text-sm text-ink focus:border-hs-primary focus:bg-white focus:outline-none"
        />

        {dateFilter && (
          <button
            type="button"
            onClick={() => setDateFilter('')}
            className="text-xs font-semibold text-hs-primary hover:underline cursor-pointer"
          >
            Clear date
          </button>
        )}
      </div>

      {/* Main Call Reports Table */}
      <section className="bg-surface border border-line rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-surface-muted text-xs font-semibold text-ink-muted border-b border-line">
              <tr>
                <th className="py-3 px-5">Call ID</th>
                {isAdmin && <th className="py-3 px-4">Counsellor</th>}
                <th className="py-3 px-4">Call Date</th>
                <th className="py-3 px-4">Duration</th>
                <th className="py-3 px-4">Call Status</th>
                <th className="py-3 px-4">Report Status</th>
                <th className="py-3 px-4 text-right">Evaluation Score</th>
                <th className="py-3 px-5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {filtered.length === 0 ? (
                <tr>
                  <td
                    colSpan={isAdmin ? 8 : 7}
                    className="py-10 text-center text-sm text-ink-muted"
                  >
                    No call reports match the current filters.
                  </td>
                </tr>
              ) : (
                filtered.map((s) => {
                  const scoreStyle = getPerformanceStyle(s.performanceLevel);
                  const isRetrying = retryingIds.has(s.id);
                  const canRetry =
                    s.status !== 'evaluated' &&
                    s.transcript.some((t) => t.role === 'counsellor') &&
                    (s.reportStatus === 'Report Generation Failed' ||
                      s.reportStatus === 'Report Generation Pending' ||
                      s.reportStatus === 'Call Ended');

                  return (
                    <tr key={s.id} className="hover:bg-surface-muted/60">
                      <td className="py-3.5 px-5">
                        <p className="font-mono text-xs font-semibold text-ink">{s.sessionCode}</p>
                        <p className="text-[11px] text-ink-muted">{s.courseName}</p>
                      </td>
                      {isAdmin && (
                        <td className="py-3.5 px-4">
                          <p className="font-medium text-ink">{s.counsellorName}</p>
                          <p className="text-[11px] font-mono text-ink-muted">{s.counsellorCode}</p>
                        </td>
                      )}
                      <td className="py-3.5 px-4 font-mono text-xs text-ink-muted">
                        <div>{new Date(s.callStartTimeMs || s.createdAtMs).toLocaleDateString()}</div>
                        <div className="text-[10px]">
                          {new Date(s.callStartTimeMs || s.createdAtMs).toLocaleTimeString([], {
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </div>
                      </td>
                      <td className="py-3.5 px-4 font-mono tabular-nums text-xs text-ink-muted">
                        {formatDuration(s.durationSeconds)}
                      </td>
                      <td className="py-3.5 px-4 text-xs capitalize text-ink">
                        {s.status === 'ongoing' ? 'In Progress' : 'Completed'}
                      </td>
                      <td className="py-3.5 px-4">
                        <span
                          className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border text-[11px] font-semibold whitespace-nowrap ${getReportStatusTone(
                            s.reportStatus
                          )}`}
                        >
                          {s.reportStatus === 'Report Generating' && (
                            <Loader2 className="w-3 h-3 animate-spin" aria-hidden="true" />
                          )}
                          <span>{s.reportStatus}</span>
                        </span>
                        {s.reportStatus === 'Report Generation Failed' && s.reportError && (
                          <p className="mt-1 text-[11px] text-[#B91C1C] max-w-[220px] truncate" title={s.reportError}>
                            {s.reportError}
                          </p>
                        )}
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono tabular-nums font-semibold">
                        {s.reportStatus === 'Report Generated' ? (
                          <span className={scoreStyle.text}>{s.totalScore} / 100</span>
                        ) : (
                          <span className="text-ink-muted">—</span>
                        )}
                      </td>
                      <td className="py-3.5 px-5 text-right">
                        <div className="inline-flex items-center gap-2">
                          {s.reportStatus === 'Report Generated' && (
                            <>
                              <button
                                type="button"
                                onClick={() => onOpenReport(s)}
                                className="px-2.5 py-1.5 text-xs font-semibold text-hs-primary bg-hs-tint hover:bg-[#FDE4DC] rounded-md cursor-pointer whitespace-nowrap"
                              >
                                View Report
                              </button>
                              <button
                                type="button"
                                aria-label={`Download PDF for ${s.sessionCode}`}
                                onClick={() => onPreviewPdf(s)}
                                className="p-1.5 text-ink-muted hover:text-hs-primary cursor-pointer"
                              >
                                <Download className="w-4 h-4" aria-hidden="true" />
                              </button>
                            </>
                          )}
                          {canRetry && (
                            <button
                              type="button"
                              disabled={isRetrying}
                              onClick={() => onRetryReport(s)}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-white bg-hs-primary hover:bg-hs-primary-hover rounded-md cursor-pointer disabled:opacity-50 whitespace-nowrap"
                            >
                              {isRetrying && (
                                <Loader2 className="w-3 h-3 animate-spin" aria-hidden="true" />
                              )}
                              <span>{isRetrying ? 'Retrying...' : 'Retry'}</span>
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Admin Counsellor-wise Scores Breakdown */}
      {isAdmin && counsellorWiseScores.length > 0 && (
        <section className="bg-surface border border-line rounded-xl overflow-hidden">
          <div className="px-6 py-4 border-b border-line">
            <h2 className="text-base font-semibold text-ink">
              Counsellor-Wise Evaluation Scores
            </h2>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-surface-muted text-xs font-semibold text-ink-muted border-b border-line">
                <tr>
                  <th className="py-3 px-6">Counsellor</th>
                  <th className="py-3 px-4 text-right">Total Calls</th>
                  <th className="py-3 px-4 text-right">Reports Generated</th>
                  <th className="py-3 px-4 text-right">Reports Failed</th>
                  <th className="py-3 px-6 text-right">Average Score</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {counsellorWiseScores.map((row) => (
                  <tr key={`${row.code}-${row.name}`}>
                    <td className="py-3 px-6">
                      <p className="font-semibold text-ink">{row.name}</p>
                      <p className="text-xs font-mono text-ink-muted">{row.code}</p>
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-ink-muted">
                      {row.total}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-[#047857]">
                      {row.generated}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-[#B91C1C]">
                      {row.failed}
                    </td>
                    <td className="py-3 px-6 text-right font-mono tabular-nums font-semibold text-ink">
                      {row.avgScore} / 100
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
}

function MetricCell({
  label,
  value,
  tone = 'text-ink',
}: {
  label: string;
  value: number | string;
  tone?: string;
}) {
  return (
    <div className="p-4">
      <p className="text-[11px] text-ink-muted leading-tight">{label}</p>
      <p className={`mt-1 text-xl font-mono font-semibold tabular-nums ${tone}`}>{value}</p>
    </div>
  );
}
