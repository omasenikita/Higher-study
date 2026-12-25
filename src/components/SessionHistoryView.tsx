import { useMemo, useState } from 'react';
import { Download, Search, Trash2 } from 'lucide-react';
import { getPerformanceStyle, SUPPORTED_LANGUAGES } from '../data/catalog';
import { adminDeleteSession } from '../lib/dataService';
import type { VoiceSessionRecord } from '../types/domain';

interface SessionHistoryViewProps {
  sessions: VoiceSessionRecord[];
  isAdmin: boolean;
  onOpenReport: (session: VoiceSessionRecord) => void;
  onPreviewPdf: (session: VoiceSessionRecord) => void;
  onRefresh: () => Promise<void>;
}

export function SessionHistoryView({
  sessions,
  isAdmin,
  onOpenReport,
  onPreviewPdf,
  onRefresh,
}: SessionHistoryViewProps) {
  const [search, setSearch] = useState('');
  const [langFilter, setLangFilter] = useState('all');

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return sessions.filter((s) => {
      if (langFilter !== 'all' && s.language !== langFilter) return false;
      if (!q) return true;
      return (
        s.courseName.toLowerCase().includes(q) ||
        s.counsellorName.toLowerCase().includes(q) ||
        s.sessionCode.toLowerCase().includes(q) ||
        s.categoryLabel.toLowerCase().includes(q)
      );
    });
  }, [sessions, search, langFilter]);

  const handleDelete = async (id: string) => {
    await adminDeleteSession(id);
    await onRefresh();
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-[#141923]">Session History</h1>
        <p className="mt-1 text-sm text-[#525C6C]">
          {isAdmin
            ? 'Complete log of all voice counselling sessions across registered counsellors.'
            : 'Your completed and ongoing AI student voice counselling sessions.'}
        </p>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-[240px] max-w-md">
          <Search
            className="w-4 h-4 text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2"
            aria-hidden="true"
          />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by course, session ID, or counsellor..."
            className="w-full rounded-lg border border-line bg-surface-muted pl-10 pr-3 py-2 text-sm text-ink focus:border-hs-primary focus:bg-white focus:outline-none"
          />
        </div>

        <select
          aria-label="Filter by language"
          value={langFilter}
          onChange={(e) => setLangFilter(e.target.value)}
          className="rounded-lg border border-line bg-surface-muted px-3 py-2 text-sm text-ink focus:border-hs-primary focus:bg-white focus:outline-none"
        >
          <option value="all">All Languages</option>
          {SUPPORTED_LANGUAGES.map((l) => (
            <option key={l.code} value={l.code}>
              {l.label}
            </option>
          ))}
        </select>
      </div>

      <section className="bg-white border border-[#E2E6ED] rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-[#F8FAFC] text-xs font-semibold text-[#525C6C] border-b border-[#E2E6ED]">
              <tr>
                <th className="py-3 px-6">Session ID</th>
                {isAdmin && <th className="py-3 px-4">Counsellor</th>}
                <th className="py-3 px-4">Course &amp; Category</th>
                <th className="py-3 px-4">Language</th>
                <th className="py-3 px-4">Date</th>
                <th className="py-3 px-4 text-right">Score</th>
                <th className="py-3 px-6 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F1F3F6]">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={isAdmin ? 7 : 6} className="py-10 text-center text-[#64748B]">
                    No sessions found.
                  </td>
                </tr>
              ) : (
                filtered.map((s) => {
                  const style = getPerformanceStyle(s.performanceLevel);
                  return (
                    <tr key={s.id} className="hover:bg-[#F8FAFC]">
                      <td className="py-3.5 px-6 font-mono text-xs text-[#525C6C]">
                        {s.sessionCode}
                      </td>
                      {isAdmin && (
                        <td className="py-3.5 px-4 font-medium text-[#141923]">
                          {s.counsellorName}
                        </td>
                      )}
                      <td className="py-3.5 px-4">
                        <p className="font-medium text-[#141923]">{s.courseName}</p>
                        <p className="text-xs text-[#64748B]">{s.categoryLabel}</p>
                      </td>
                      <td className="py-3.5 px-4 text-[#525C6C]">{s.languageLabel}</td>
                      <td className="py-3.5 px-4 font-mono text-xs text-[#64748B]">
                        {new Date(s.createdAtMs).toLocaleDateString()}
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono tabular-nums font-semibold">
                        {s.status === 'evaluated' ? (
                          <span className={style.text}>{s.totalScore} / 100</span>
                        ) : (
                          <span className="text-[#64748B] capitalize">{s.status}</span>
                        )}
                      </td>
                      <td className="py-3.5 px-6 text-right">
                        <div className="inline-flex items-center gap-2">
                          {s.status === 'evaluated' && (
                            <>
                              <button
                                type="button"
                                onClick={() => onOpenReport(s)}
                                className="text-xs font-semibold text-hs-primary hover:underline cursor-pointer"
                              >
                                Report
                              </button>
                              <button
                                type="button"
                                aria-label={`Preview PDF for ${s.sessionCode}`}
                                onClick={() => onPreviewPdf(s)}
                                className="p-1.5 text-ink-muted hover:text-hs-primary cursor-pointer"
                              >
                                <Download className="w-4 h-4" aria-hidden="true" />
                              </button>
                            </>
                          )}
                          {isAdmin && (
                            <button
                              type="button"
                              aria-label={`Delete ${s.sessionCode}`}
                              onClick={() => handleDelete(s.id)}
                              className="p-1.5 text-[#525C6C] hover:text-[#B91C1C] cursor-pointer"
                            >
                              <Trash2 className="w-4 h-4" aria-hidden="true" />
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
    </div>
  );
}
