import { useEffect, useState } from 'react';
import { collection, limit, onSnapshot, query, where } from 'firebase/firestore';
import { ChevronDown, ChevronUp, Radio } from 'lucide-react';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { mapSessionDoc } from '../lib/dataService';
import type { VoiceSessionRecord } from '../types/domain';

function formatDuration(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export function LiveMonitoringView() {
  const [liveSessions, setLiveSessions] = useState<VoiceSessionRecord[]>([]);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const q = query(
      collection(db, 'sessions'),
      where('status', '==', 'ongoing'),
      limit(30)
    );
    const unsubscribe = onSnapshot(
      q,
      (snapshot) => {
        const items = snapshot.docs
          .map((d) => mapSessionDoc(d.id, d.data()))
          .sort((a, b) => b.updatedAtMs - a.updatedAtMs);
        setLiveSessions(items);
        setLoading(false);
      },
      (err) => {
        setLoading(false);
        handleFirestoreError(err, OperationType.LIST, 'sessions');
      }
    );
    return unsubscribe;
  }, []);

  return (
    <div className="space-y-6">
      <div className="flex items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-[#141923]">
            Live Conversation Monitoring
          </h1>
          <p className="mt-1 text-sm text-[#525C6C]">
            Real-time view of active Priyanka Shahane AI voice calls across counsellors.
          </p>
        </div>
        <span className="inline-flex items-center gap-2 text-xs font-mono tabular-nums font-semibold text-[#047857]">
          <Radio className="w-4 h-4" aria-hidden="true" />
          {liveSessions.length} active
        </span>
      </div>

      {loading ? (
        <div className="h-48 rounded-xl bg-white border border-[#E2E6ED] animate-pulse" />
      ) : liveSessions.length === 0 ? (
        <div className="bg-white border border-[#E2E6ED] rounded-xl p-12 text-center">
          <h2 className="text-lg font-semibold text-[#141923]">No ongoing voice calls right now</h2>
          <p className="mt-2 text-sm text-[#525C6C] max-w-md mx-auto">
            Whenever a counsellor starts an AI student voice session, it appears here automatically
            with live spoken transcript updates.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {liveSessions.map((session) => {
            const isOpen = expandedId === session.id;
            return (
              <section
                key={session.id}
                className="bg-white border border-[#E2E6ED] rounded-xl overflow-hidden"
              >
                <div className="p-5 sm:p-6 flex flex-wrap items-center justify-between gap-4">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2 text-xs text-[#525C6C] mb-1">
                      <span className="font-semibold text-[#047857]">Ongoing</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono">{session.sessionCode}</span>
                      <span aria-hidden="true">·</span>
                      <span>{session.languageLabel}</span>
                      <span aria-hidden="true">·</span>
                      <span>{session.difficulty}</span>
                    </div>
                    <h3 className="text-base font-semibold text-[#141923]">
                      {session.counsellorName} — {session.courseName}
                    </h3>
                    {session.lastCaption && (
                      <p className="mt-1.5 text-sm text-[#475569] line-clamp-2 max-w-2xl">
                        Latest: “{session.lastCaption}”
                      </p>
                    )}
                  </div>

                  <div className="flex items-center gap-4 shrink-0">
                    <div className="text-right font-mono tabular-nums text-xs text-[#525C6C]">
                      <p className="text-sm font-semibold text-[#141923]">
                        {formatDuration(session.durationSeconds)}
                      </p>
                      <p>{session.currentTurnCount} turns</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setExpandedId(isOpen ? null : session.id)}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#141923] bg-[#F1F3F6] hover:bg-[#E2E6ED] rounded-lg cursor-pointer"
                    >
                      <span>{isOpen ? 'Hide Feed' : 'Live Feed'}</span>
                      {isOpen ? (
                        <ChevronUp className="w-3.5 h-3.5" aria-hidden="true" />
                      ) : (
                        <ChevronDown className="w-3.5 h-3.5" aria-hidden="true" />
                      )}
                    </button>
                  </div>
                </div>

                {isOpen && (
                  <div className="px-6 py-4 border-t border-[#E2E6ED] bg-[#F8FAFC] max-h-72 overflow-y-auto stage-scroll space-y-3">
                    {session.transcript.length === 0 ? (
                      <p className="text-xs text-[#64748B]">Waiting for first spoken exchange...</p>
                    ) : (
                      session.transcript.map((item, idx) => (
                        <div key={idx} className="text-xs leading-relaxed">
                          <span className="font-semibold text-[#141923]">
                            {item.role === 'student'
                              ? `Priyanka Shahane (AI Agent)`
                              : session.counsellorName}
                            :
                          </span>{' '}
                          <span className="text-[#334155]">{item.text}</span>
                          <span className="ml-2 font-mono text-[11px] text-[#94A3B8]">
                            {item.timestamp}
                          </span>
                        </div>
                      ))
                    )}
                  </div>
                )}
              </section>
            );
          })}
        </div>
      )}
    </div>
  );
}
