import { useState } from 'react';
import { ArrowRight, Download, FileText } from 'lucide-react';
import { EVALUATION_RUBRIC, getPerformanceStyle } from '../data/catalog';
import type { VoiceSessionRecord } from '../types/domain';

interface PerformanceReportViewProps {
  session: VoiceSessionRecord | null;
  onPreviewPdf: (session: VoiceSessionRecord) => void;
  onStartVoiceAgent: () => void;
}

export function PerformanceReportView({
  session,
  onPreviewPdf,
  onStartVoiceAgent,
}: PerformanceReportViewProps) {
  const [showOriginalTranscript, setShowOriginalTranscript] = useState(false);

  if (!session || !session.englishReport) {
    return (
      <div className="bg-white border border-[#E2E6ED] rounded-xl p-12 text-center">
        <FileText className="w-8 h-8 text-[#94A3B8] mx-auto mb-3" aria-hidden="true" />
        <h2 className="text-xl font-semibold text-[#141923]">Select a completed evaluation report</h2>
        <p className="mt-2 text-sm text-[#525C6C] max-w-md mx-auto">
          Complete a voice counselling session and evaluate it to view the standardized English
          100-mark scorecard and generate your PDF report.
        </p>
        <button
          type="button"
          onClick={onStartVoiceAgent}
          className="mt-6 inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-hs-primary hover:bg-hs-primary-hover rounded-lg cursor-pointer"
        >
          <span>Open AI Voice Agent</span>
          <ArrowRight className="w-4 h-4" aria-hidden="true" />
        </button>
      </div>
    );
  }

  const report = session.englishReport;
  const style = getPerformanceStyle(report.performanceLevel);

  return (
    <div className="space-y-6">
      {/* Header Summary */}
      <section className="bg-white border border-[#E2E6ED] rounded-xl p-6 sm:p-8">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-6">
          <div className="max-w-2xl space-y-2">
            <div className="flex flex-wrap items-center gap-2 text-xs text-[#525C6C]">
              <span className="font-mono">{session.sessionCode}</span>
              <span aria-hidden="true">·</span>
              <span>{session.counsellorName}</span>
              <span aria-hidden="true">·</span>
              <span>{session.courseName}</span>
              <span aria-hidden="true">·</span>
              <span>{session.languageLabel}</span>
              <span aria-hidden="true">·</span>
              <span>{session.difficulty}</span>
              <span aria-hidden="true">·</span>
              <span className="font-semibold text-[#047857]">{session.reportStatus}</span>
            </div>
            <p className="text-xs font-mono text-ink-muted">
              Call Start: {new Date(session.callStartTimeMs || session.createdAtMs).toLocaleString()}
              {session.callEndTimeMs
                ? ` · Call End: ${new Date(session.callEndTimeMs).toLocaleTimeString()}`
                : ''}
            </p>
            <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-[#141923]">
              Standardized English Performance Report
            </h1>
            <p className="text-[15px] text-[#334155] leading-relaxed">{report.executiveSummary}</p>
          </div>

          <div className="md:text-right shrink-0">
            <div className="font-mono tabular-nums text-5xl font-semibold text-[#141923]">
              {report.totalScore}
              <span className="text-lg font-normal text-[#64748B]"> / 100</span>
            </div>
            <p className={`mt-1 text-sm font-semibold ${style.text}`}>
              {report.performanceLevel}{' '}
              <span className="font-mono font-normal text-xs text-[#64748B]">({style.range})</span>
            </p>
          </div>
        </div>

        <div className="mt-6 w-full h-2.5 bg-[#F1F3F6] rounded-full overflow-hidden">
          <div
            className={`h-full rounded-full ${style.bar}`}
            style={{ width: `${Math.max(2, Math.min(100, report.totalScore))}%` }}
          />
        </div>

        <div className="mt-6 pt-5 border-t border-[#E2E6ED] flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={() => onPreviewPdf(session)}
            className="inline-flex items-center gap-2 px-5 py-2.5 text-xs font-semibold text-white bg-hs-primary hover:bg-hs-primary-hover rounded-lg cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Preview &amp; Download PDF</span>
          </button>
          <button
            type="button"
            onClick={() => setShowOriginalTranscript((v) => !v)}
            className="px-4 py-2.5 text-xs font-semibold text-[#141923] bg-[#F1F3F6] hover:bg-[#E2E6ED] rounded-lg cursor-pointer"
          >
            {showOriginalTranscript
              ? 'Hide Original-Language Transcript'
              : `View Original Transcript (${session.languageLabel})`}
          </button>
        </div>
      </section>

      {/* English Transcript Summary */}
      <section className="bg-white border border-[#E2E6ED] rounded-xl p-6">
        <h2 className="text-base font-semibold text-[#141923]">English Conversation Summary</h2>
        <p className="mt-2 text-sm text-[#334155] leading-relaxed">
          {report.englishTranscriptSummary}
        </p>
      </section>

      {/* Exact 6-Parameter Rubric Table */}
      <section className="bg-white border border-[#E2E6ED] rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-[#E2E6ED]">
          <h2 className="text-base font-semibold text-[#141923]">6-Parameter Scoring Breakdown</h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm border-collapse">
            <thead className="bg-[#F8FAFC] text-xs font-semibold text-[#525C6C] border-b border-[#E2E6ED]">
              <tr>
                <th className="py-3 px-6 w-[28%]">Parameter</th>
                <th className="py-3 px-4 w-[18%]">Score</th>
                <th className="py-3 px-6">Rationale</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F1F3F6]">
              {EVALUATION_RUBRIC.map((meta) => {
                const entry = report.criteria[meta.key];
                const pct = Math.round((entry.score / entry.maxScore) * 100);
                return (
                  <tr key={meta.key}>
                    <td className="py-4 px-6">
                      <p className="font-semibold text-[#141923]">{meta.label}</p>
                      <p className="text-xs text-[#64748B] mt-0.5">{meta.description}</p>
                    </td>
                    <td className="py-4 px-4">
                      <div className="font-mono tabular-nums font-semibold text-[#141923]">
                        {entry.score} <span className="font-normal text-[#64748B]">/ {entry.maxScore}</span>
                      </div>
                      <div className="mt-1.5 w-24 h-1.5 bg-[#F1F3F6] rounded-full overflow-hidden">
                        <div
                          className={`h-full rounded-full ${
                            pct >= 75 ? 'bg-[#047857]' : pct >= 55 ? 'bg-[#D94E2A]' : 'bg-[#B45309]'
                          }`}
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </td>
                    <td className="py-4 px-6 text-[#334155] leading-relaxed">{entry.rationale}</td>
                  </tr>
                );
              })}
              <tr className="bg-[#F8FAFC] border-t border-[#E2E6ED]">
                <td className="py-3.5 px-6 font-semibold text-[#141923]">Total Score</td>
                <td className="py-3.5 px-4 font-mono tabular-nums font-semibold text-[#141923]">
                  {report.totalScore} / 100
                </td>
                <td className={`py-3.5 px-6 font-semibold ${style.text}`}>
                  {report.performanceLevel}
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      {/* Question-by-Question Review */}
      {report.questionByQuestionReview.length > 0 && (
        <section className="bg-white border border-[#E2E6ED] rounded-xl overflow-hidden">
          <div className="px-6 py-4 border-b border-[#E2E6ED]">
            <h2 className="text-base font-semibold text-[#141923]">Question-by-Question Review</h2>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs sm:text-sm">
              <thead className="bg-[#F8FAFC] text-xs font-semibold text-[#525C6C] border-b border-[#E2E6ED]">
                <tr>
                  <th className="py-3 px-6">Priyanka Shahane Question</th>
                  <th className="py-3 px-4">Counsellor Response</th>
                  <th className="py-3 px-4">Verdict</th>
                  <th className="py-3 px-6">Assessment Note</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F1F3F6]">
                {report.questionByQuestionReview.map((item, idx) => (
                  <tr key={idx} className="align-top">
                    <td className="py-3.5 px-6 text-[#141923] max-w-xs">{item.question}</td>
                    <td className="py-3.5 px-4 text-[#475569] max-w-xs">{item.counsellorResponse}</td>
                    <td className="py-3.5 px-4 font-semibold whitespace-nowrap">
                      <span
                        className={
                          item.verdict === 'Correct'
                            ? 'text-[#047857]'
                            : item.verdict === 'Partial'
                            ? 'text-[#B45309]'
                            : 'text-[#B91C1C]'
                        }
                      >
                        {item.verdict}
                      </span>
                    </td>
                    <td className="py-3.5 px-6 text-[#334155]">{item.note}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* Detailed Feedback Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        <ListBox title="Strengths" items={report.strengths} />
        <ListBox title="Areas Requiring Improvement" items={report.areasForImprovement} />
        <ListBox title="Correct Answers" items={report.correctAnswers} />
        <ListBox title="Incorrect Answers" items={report.incorrectAnswers} />
        <ListBox title="Missing Information" items={report.missingInformation} />
        <ListBox
          title="Unanswered Questions"
          items={report.unansweredQuestions ?? []}
        />
        <ListBox
          title="AI Recommendations & Training Plan"
          items={[...report.recommendations, ...report.futureTrainingSuggestions]}
        />
        <section className="bg-white border border-[#E2E6ED] rounded-xl p-6">
          <h3 className="text-base font-semibold text-[#141923] mb-3">Final Remarks</h3>
          <p className="text-sm text-[#334155] leading-relaxed">
            {report.finalRemarks ||
              'Evaluation generated automatically upon ending the counselling call.'}
          </p>
        </section>
      </div>

      {/* Original-Language Transcript Panel */}
      {showOriginalTranscript && (
        <section className="bg-white border border-[#E2E6ED] rounded-xl p-6 space-y-3">
          <h2 className="text-base font-semibold text-[#141923]">
            Original-Language Transcript ({session.languageLabel})
          </h2>
          <div className="divide-y divide-[#F1F3F6]">
            {session.transcript.map((entry, idx) => (
              <div key={idx} className="py-3 text-sm leading-relaxed">
                <div className="flex items-center gap-2 text-xs text-[#64748B] mb-1">
                  <span className="font-semibold text-[#141923]">
                    {entry.role === 'student'
                      ? 'Priyanka Shahane (AI Agent)'
                      : `Counsellor (${session.counsellorName})`}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono">{entry.timestamp}</span>
                </div>
                <p className="text-[#334155]">{entry.text}</p>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}

function ListBox({ title, items }: { title: string; items: string[] }) {
  return (
    <section className="bg-white border border-[#E2E6ED] rounded-xl p-6">
      <h3 className="text-base font-semibold text-[#141923] mb-3">{title}</h3>
      {items.length === 0 ? (
        <p className="text-sm text-[#64748B]">None recorded for this session.</p>
      ) : (
        <ul className="space-y-2 text-sm text-[#334155] leading-relaxed">
          {items.map((x, idx) => (
            <li key={idx} className="flex items-start gap-2.5">
              <span className="font-mono text-xs text-[#94A3B8] mt-1 shrink-0">
                {String(idx + 1).padStart(2, '0')}
              </span>
              <span>{x}</span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
