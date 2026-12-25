import { useEffect, useMemo, useState } from 'react';
import { Download, Printer, X } from 'lucide-react';
import {
  buildCombinedAdminReportPdf,
  buildIndividualReportPdf,
} from '../lib/pdfGenerator';
import type { CounsellorRecord, VoiceSessionRecord } from '../types/domain';

interface PdfPreviewModalProps {
  session?: VoiceSessionRecord | null;
  combinedData?: {
    counsellors: CounsellorRecord[];
    sessions: VoiceSessionRecord[];
  } | null;
  onClose: () => void;
}

export function PdfPreviewModal({
  session,
  combinedData,
  onClose,
}: PdfPreviewModalProps) {
  const [includeTranscript, setIncludeTranscript] = useState(true);
  const [blobUrl, setBlobUrl] = useState<string | null>(null);

  const built = useMemo(() => {
    if (session) {
      return buildIndividualReportPdf(session, includeTranscript);
    }
    if (combinedData) {
      return buildCombinedAdminReportPdf(combinedData.counsellors, combinedData.sessions);
    }
    return null;
  }, [session, combinedData, includeTranscript]);

  useEffect(() => {
    if (!built) return;
    const blob = built.doc.output('blob');
    const url = URL.createObjectURL(blob);
    setBlobUrl(url);
    return () => {
      URL.revokeObjectURL(url);
    };
  }, [built]);

  if (!built) return null;

  const handleDownload = () => {
    built.doc.save(built.filename);
  };

  const handlePrint = () => {
    if (!blobUrl) return;
    const iframe = document.getElementById('pdf-preview-frame') as HTMLIFrameElement | null;
    try {
      iframe?.contentWindow?.focus();
      iframe?.contentWindow?.print();
    } catch {
      window.print();
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="PDF report preview"
      className="fixed inset-0 z-50 bg-[#0F172A]/65 backdrop-blur-sm flex items-center justify-center p-4"
    >
      <div className="bg-white border border-[#E2E6ED] rounded-xl w-full max-w-5xl h-[88vh] flex flex-col overflow-hidden">
        <div className="px-5 py-3.5 border-b border-[#E2E6ED] flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <h2 className="text-base font-semibold text-[#141923] truncate">
              {session ? `PDF Preview — ${session.sessionCode}` : 'Combined Admin Report PDF'}
            </h2>
            <p className="text-xs text-[#525C6C] font-mono truncate">{built.filename}</p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {session && (
              <label className="inline-flex items-center gap-2 text-xs text-[#334155] mr-2 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={includeTranscript}
                  onChange={(e) => setIncludeTranscript(e.target.checked)}
                  className="rounded border-line accent-hs-primary"
                />
                <span>Include original transcript</span>
              </label>
            )}
            <button
              type="button"
              onClick={handlePrint}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-[#141923] bg-[#F1F3F6] hover:bg-[#E2E6ED] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Print</span>
            </button>
            <button
              type="button"
              onClick={handleDownload}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-hs-primary hover:bg-hs-primary-hover rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Download PDF</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close preview"
              className="p-2 text-[#525C6C] hover:text-[#141923] hover:bg-[#F1F3F6] rounded-lg cursor-pointer"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
        </div>

        <div className="flex-1 bg-[#E9ECF2] p-3">
          {blobUrl ? (
            <iframe
              id="pdf-preview-frame"
              src={blobUrl}
              title="Higher.Study PDF Report Preview"
              className="w-full h-full rounded-lg bg-white border border-[#CBD5E1]"
            />
          ) : (
            <div className="w-full h-full flex items-center justify-center text-sm text-[#525C6C]">
              Rendering PDF preview...
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
