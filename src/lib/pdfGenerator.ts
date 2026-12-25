import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import { EVALUATION_RUBRIC } from '../data/catalog';
import type { CounsellorRecord, VoiceSessionRecord } from '../types/domain';

function formatDuration(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${m}m ${String(s).padStart(2, '0')}s`;
}

function drawHigherStudyHeader(doc: jsPDF, subtitle: string) {
  const pageWidth = doc.internal.pageSize.getWidth();
  // Official Higher.Study charcoal-black header band (#111827) with #D94E2A accent bar
  doc.setFillColor(17, 24, 39);
  doc.rect(0, 0, pageWidth, 28, 'F');
  doc.setFillColor(217, 78, 42); // Official Higher.Study Primary Accent (#D94E2A)
  doc.rect(0, 26, pageWidth, 2, 'F');

  // Crisp native vector logo crest
  doc.setFillColor(217, 78, 42);
  doc.roundedRect(14, 6.2, 15, 15, 2.5, 2.5, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.text('H', 19.3, 16.2);

  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(15);
  doc.text('Higher.Study', 33, 14);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.text(subtitle, 33, 20.5);

  doc.setFontSize(8);
  doc.text(`Generated: ${new Date().toLocaleString()}`, pageWidth - 14, 16.5, { align: 'right' });
}

function addFooter(doc: jsPDF) {
  const totalPages = doc.getNumberOfPages();
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  for (let i = 1; i <= totalPages; i++) {
    doc.setPage(i);
    doc.setDrawColor(226, 230, 237);
    doc.line(14, pageHeight - 13, pageWidth - 14, pageHeight - 13);
    doc.setFontSize(7.5);
    doc.setTextColor(100, 116, 139);
    doc.text('Higher.Study AI Voice Counselling Evaluation System — Confidential Report', 14, pageHeight - 8);
    doc.text(`Page ${i} of ${totalPages}`, pageWidth - 14, pageHeight - 8, { align: 'right' });
  }
}

function getLastTableY(doc: jsPDF, fallback: number): number {
  const withTable = doc as jsPDF & { lastAutoTable?: { finalY: number } };
  return withTable.lastAutoTable?.finalY ?? fallback;
}

export function buildIndividualReportPdf(
  session: VoiceSessionRecord,
  includeOriginalTranscript = true
): { doc: jsPDF; filename: string } {
  const doc = new jsPDF({ unit: 'mm', format: 'a4' });
  const report = session.englishReport;
  const pageWidth = doc.internal.pageSize.getWidth();

  drawHigherStudyHeader(doc, 'Individual Counsellor Performance Evaluation Report');

  // Report Information Table
  doc.setTextColor(20, 25, 35);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.text('1. Report Information', 14, 38);

  autoTable(doc, {
    startY: 41,
    theme: 'grid',
    styles: { fontSize: 8.5, cellPadding: 2.8, textColor: [20, 25, 35], lineColor: [226, 230, 237] },
    headStyles: { fillColor: [241, 243, 246], textColor: [20, 25, 35], fontStyle: 'bold' },
    body: [
      ['Counsellor Name', session.counsellorName, 'Counsellor ID', session.counsellorCode],
      ['Session ID', session.sessionCode, 'Call Date', new Date(session.callStartTimeMs || session.createdAtMs).toLocaleDateString()],
      ['Call Start Time', new Date(session.callStartTimeMs || session.createdAtMs).toLocaleTimeString(), 'Call End Time', session.callEndTimeMs ? new Date(session.callEndTimeMs).toLocaleTimeString() : '—'],
      ['Category', session.categoryLabel, 'Selected Course', session.courseName],
      ['Spoken Language', session.languageLabel, 'Duration / Difficulty', `${formatDuration(session.durationSeconds)} · ${session.difficulty}`],
      ['Report Status', session.reportStatus, 'AI Student Agent', session.studentName],
    ],
    columnStyles: {
      0: { fontStyle: 'bold', fillColor: [248, 250, 252], cellWidth: 34 },
      2: { fontStyle: 'bold', fillColor: [248, 250, 252], cellWidth: 36 },
    },
  });

  let cursorY = getLastTableY(doc, 76) + 9;

  // Score Summary Banner (Official warm tint derived from #D94E2A)
  doc.setFillColor(255, 241, 237);
  doc.setDrawColor(249, 206, 195);
  doc.roundedRect(14, cursorY, pageWidth - 28, 19, 2, 2, 'FD');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.setTextColor(107, 114, 128);
  doc.text('OVERALL SCORE (STANDARDIZED ENGLISH EVALUATION)', 19, cursorY + 7);
  doc.setTextColor(217, 78, 42);
  doc.setFontSize(18);
  doc.text(`${session.totalScore} / 100`, 19, cursorY + 15);

  doc.setFontSize(11);
  doc.setTextColor(20, 25, 35);
  doc.text(`Performance Level: ${session.performanceLevel || 'Evaluated'}`, pageWidth - 19, cursorY + 12, {
    align: 'right',
  });
  cursorY += 27;

  // Performance Evaluation Rubric Table
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.setTextColor(20, 25, 35);
  doc.text('2. Performance Evaluation Breakdown', 14, cursorY);

  const rubricRows = report
    ? [
        ...EVALUATION_RUBRIC.map((meta) => {
          const item = report.criteria[meta.key];
          return [meta.label, `${item.score} / ${item.maxScore}`, item.rationale];
        }),
        ['Total Score', `${report.totalScore} / 100`, `Overall Rating: ${report.performanceLevel}`],
      ]
    : [['Pending', '—', 'Evaluation report not yet available.']];

  autoTable(doc, {
    startY: cursorY + 3,
    theme: 'grid',
    head: [['Evaluation Parameter', 'Score', 'Assessment Rationale']],
    body: rubricRows,
    styles: { fontSize: 8.5, cellPadding: 2.8, textColor: [30, 41, 59], lineColor: [226, 230, 237] },
    headStyles: { fillColor: [217, 78, 42], textColor: [255, 255, 255], fontStyle: 'bold' },
    columnStyles: {
      0: { cellWidth: 48, fontStyle: 'bold' },
      1: { cellWidth: 24, halign: 'center', fontStyle: 'bold' },
    },
  });

  cursorY = getLastTableY(doc, cursorY + 45) + 9;

  if (report) {
    // Detailed Summary
    if (cursorY > 235) {
      doc.addPage();
      cursorY = 20;
    }
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(11);
    doc.setTextColor(20, 25, 35);
    doc.text('3. Executive Assessment & English Summary', 14, cursorY);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    doc.setTextColor(51, 65, 85);
    const summaryLines = doc.splitTextToSize(
      `${report.executiveSummary}\n\nConversation Summary (English): ${report.englishTranscriptSummary}`,
      pageWidth - 28
    );
    doc.text(summaryLines, 14, cursorY + 5);
    cursorY += 6 + summaryLines.length * 4.2 + 5;

    // Question-by-Question Review
    if (report.questionByQuestionReview.length > 0) {
      if (cursorY > 230) {
        doc.addPage();
        cursorY = 20;
      }
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(11);
      doc.setTextColor(20, 25, 35);
      doc.text('4. Question-by-Question Evaluation', 14, cursorY);

      autoTable(doc, {
        startY: cursorY + 3,
        theme: 'grid',
        head: [['Priyanka Shahane Question', 'Counsellor Response', 'Verdict', 'Reviewer Note']],
        body: report.questionByQuestionReview.map((item) => [
          item.question,
          item.counsellorResponse,
          item.verdict,
          item.note,
        ]),
        styles: { fontSize: 7.8, cellPadding: 2.3, textColor: [30, 41, 59], lineColor: [226, 230, 237] },
        headStyles: { fillColor: [241, 243, 246], textColor: [20, 25, 35], fontStyle: 'bold' },
        columnStyles: {
          0: { cellWidth: 44 },
          1: { cellWidth: 50 },
          2: { cellWidth: 20, halign: 'center', fontStyle: 'bold' },
        },
      });
      cursorY = getLastTableY(doc, cursorY + 40) + 9;
    }

    // Qualitative Feedback Table
    if (cursorY > 220) {
      doc.addPage();
      cursorY = 20;
    }
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(11);
    doc.setTextColor(20, 25, 35);
    doc.text('5. Detailed Feedback & Future Training Plan', 14, cursorY);

    const listText = (arr: string[], fallback: string) =>
      arr.length > 0 ? arr.map((x) => `• ${x}`).join('\n') : fallback;

    autoTable(doc, {
      startY: cursorY + 3,
      theme: 'grid',
      head: [['Feedback Area', 'Key Findings']],
      body: [
        ['Strengths', listText(report.strengths, 'No specific strengths logged.')],
        ['Correct Answers', listText(report.correctAnswers, 'None separately noted.')],
        ['Incorrect Answers', listText(report.incorrectAnswers, 'No incorrect statements flagged.')],
        ['Missing Information', listText(report.missingInformation, 'No major omissions noted.')],
        ['Unanswered Questions', listText(report.unansweredQuestions ?? [], 'All student questions received a response.')],
        ['Areas Requiring Improvement', listText(report.areasForImprovement, 'Continue practicing advanced scenarios.')],
        ['AI Recommendations', listText(report.recommendations, 'Keep responses accurate and structured.')],
        ['Suggestions for Future Training', listText(report.futureTrainingSuggestions, 'Attempt higher difficulty calls.')],
        ['Final Remarks', report.finalRemarks || 'Evaluation completed automatically on call end.'],
      ],
      styles: { fontSize: 8.2, cellPadding: 2.6, textColor: [30, 41, 59], lineColor: [226, 230, 237] },
      headStyles: { fillColor: [241, 243, 246], textColor: [20, 25, 35], fontStyle: 'bold' },
      columnStyles: { 0: { cellWidth: 46, fontStyle: 'bold' } },
    });
    cursorY = getLastTableY(doc, cursorY + 50) + 9;
  }

  // Optional Original-Language Transcript Appendix
  if (includeOriginalTranscript && session.transcript.length > 0) {
    if (cursorY > 235) {
      doc.addPage();
      cursorY = 20;
    }
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(11);
    doc.setTextColor(20, 25, 35);
    doc.text(`6. Original Conversation Transcript (${session.languageLabel})`, 14, cursorY);

    autoTable(doc, {
      startY: cursorY + 3,
      theme: 'striped',
      head: [['Speaker', 'Spoken Text', 'Time']],
      body: session.transcript.map((entry) => [
        entry.role === 'student' ? 'Priyanka Shahane (AI Agent)' : `Counsellor (${session.counsellorName})`,
        entry.text,
        entry.timestamp,
      ]),
      styles: { fontSize: 7.8, cellPadding: 2.2, textColor: [30, 41, 59] },
      headStyles: { fillColor: [241, 243, 246], textColor: [20, 25, 35], fontStyle: 'bold' },
      columnStyles: {
        0: { cellWidth: 42, fontStyle: 'bold' },
        2: { cellWidth: 18, halign: 'right' },
      },
    });
  }

  addFooter(doc);

  const safeCode = session.sessionCode.replace(/[^a-zA-Z0-9_-]/g, '');
  return {
    doc,
    filename: `HigherStudy-Report-${safeCode}-${session.totalScore}.pdf`,
  };
}

export function buildCombinedAdminReportPdf(
  counsellors: CounsellorRecord[],
  sessions: VoiceSessionRecord[]
): { doc: jsPDF; filename: string } {
  const doc = new jsPDF({ unit: 'mm', format: 'a4' });
  drawHigherStudyHeader(doc, 'Combined Administrator Performance Report');

  const evaluated = sessions.filter((s) => s.status === 'evaluated');
  const ongoing = sessions.filter((s) => s.status === 'ongoing');
  const avgScore =
    evaluated.length > 0
      ? Math.round(evaluated.reduce((sum, s) => sum + s.totalScore, 0) / evaluated.length)
      : 0;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.setTextColor(20, 25, 35);
  doc.text('1. Platform Summary Metrics', 14, 38);

  autoTable(doc, {
    startY: 41,
    theme: 'grid',
    head: [['Metric', 'Value']],
    body: [
      ['Total Registered Counsellors', String(counsellors.length)],
      ['Active Counsellor Accounts', String(counsellors.filter((c) => c.status === 'active').length)],
      ['Total Completed / Evaluated Sessions', String(evaluated.length)],
      ['Currently Ongoing Sessions', String(ongoing.length)],
      ['Average Performance Score', `${avgScore} / 100`],
    ],
    styles: { fontSize: 9, cellPadding: 3, lineColor: [226, 230, 237] },
    headStyles: { fillColor: [217, 78, 42], textColor: [255, 255, 255] },
  });

  let y = getLastTableY(doc, 82) + 9;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.text('2. Counsellor Performance Directory', 14, y);

  autoTable(doc, {
    startY: y + 3,
    theme: 'grid',
    head: [['ID', 'Name', 'Department', 'Status', 'Sessions', 'Avg Score']],
    body: counsellors.map((c) => [
      c.counsellorCode,
      c.displayName,
      c.department || 'General',
      c.status === 'active' ? 'Active' : 'Inactive',
      String(c.totalSessions),
      `${Math.round(c.averageScore)} / 100`,
    ]),
    styles: { fontSize: 8.2, cellPadding: 2.5, lineColor: [226, 230, 237] },
    headStyles: { fillColor: [241, 243, 246], textColor: [20, 25, 35] },
  });

  y = getLastTableY(doc, y + 40) + 9;
  if (y > 220) {
    doc.addPage();
    y = 20;
  }
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.text('3. Recent Evaluated Sessions', 14, y);

  autoTable(doc, {
    startY: y + 3,
    theme: 'grid',
    head: [['Session ID', 'Counsellor', 'Course', 'Language', 'Score', 'Rating']],
    body: evaluated.slice(0, 40).map((s) => [
      s.sessionCode,
      s.counsellorName,
      s.courseName,
      s.languageLabel,
      `${s.totalScore}/100`,
      s.performanceLevel,
    ]),
    styles: { fontSize: 8, cellPadding: 2.4, lineColor: [226, 230, 237] },
    headStyles: { fillColor: [241, 243, 246], textColor: [20, 25, 35] },
  });

  addFooter(doc);
  const stamp = new Date().toISOString().slice(0, 10);
  return {
    doc,
    filename: `HigherStudy-Combined-Admin-Report-${stamp}.pdf`,
  };
}
