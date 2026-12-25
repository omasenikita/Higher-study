import { Download, Eye, FileText } from 'lucide-react';
import { buildIndividualReportPdf } from '../lib/pdfGenerator';
import { getPerformanceStyle } from '../data/catalog';
import type { VoiceSessionRecord } from '../types/domain';

interface PdfDownloadsViewProps {
  sessions: VoiceSessionRecord[];
  isAdmin: boolean;
  onPreviewIndividual: (session: VoiceSessionRecord) => void;
  onPreviewCombined: () => void;
}

export function PdfDownloadsView({
  sessions,
  isAdmin,
  onPreviewIndividual,
  onPreviewCombined,
}: PdfDownloadsViewProps) {
  const evaluated = sessions.filter((s) => s.status === 'evaluated');

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-[#141923]">PDF Downloads</h1>
          <p className="mt-1 text-sm text-[#525C6C]">
            Preview, print, or download branded Higher.Study evaluation reports.
          </p>
        </div>

        {isAdmin && (
          <button
            type="button"
            onClick={onPreviewCombined}
            className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold text-white bg-hs-primary hover:bg-hs-primary-hover rounded-lg cursor-pointer"
          >
            <Download className="w-4 h-4" aria-hidden="true" />
            <span>Preview Combined Admin PDF</span>
          </button>
        )}
      </div>

      {evaluated.length === 0 ? (
        <div className="bg-white border border-[#E2E6ED] rounded-xl p-12 text-center">
          <FileText className="w-8 h-8 text-[#94A3B8] mx-auto mb-3" aria-hidden="true" />
          <h2 className="text-lg font-semibold text-[#141923]">No PDF reports available yet</h2>
          <p className="mt-1.5 text-sm text-[#525C6C]">
            Reports are automatically generated and listed here once a voice call is evaluated.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {evaluated.map((session) => {
            const style = getPerformanceStyle(session.performanceLevel);
            return (
              <article
                key={session.id}
                className="bg-white border border-[#E2E6ED] rounded-xl p-5 flex flex-col justify-between gap-4"
              >
                <div>
                  <div className="flex items-center justify-between gap-2 text-xs text-[#64748B] font-mono mb-1">
                    <span>{session.sessionCode}</span>
                    <span>{new Date(session.createdAtMs).toLocaleDateString()}</span>
                  </div>
                  <h2 className="text-base font-semibold text-[#141923]">
                    {session.courseName} — {session.counsellorName}
                  </h2>
                  <p className="mt-1 text-xs text-[#525C6C]">
                    {session.categoryLabel} · {session.languageLabel} · {session.difficulty}
                  </p>
                  <p className={`mt-2 font-mono tabular-nums text-sm font-semibold ${style.text}`}>
                    {session.totalScore} / 100 · {session.performanceLevel}
                  </p>
                </div>

                <div className="flex items-center gap-2 pt-3 border-t border-[#F1F3F6]">
                  <button
                    type="button"
                    onClick={() => onPreviewIndividual(session)}
                    className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold text-[#141923] bg-[#F1F3F6] hover:bg-[#E2E6ED] rounded-lg cursor-pointer"
                  >
                    <Eye className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Preview / Print</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const built = buildIndividualReportPdf(session, true);
                      built.doc.save(built.filename);
                    }}
                    className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold text-white bg-hs-primary hover:bg-hs-primary-hover rounded-lg cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Download PDF</span>
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
