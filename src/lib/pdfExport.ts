import { jsPDF } from 'jspdf';
import { isContradictionResolved } from './briefWorkflow';
import type {
  AnalysisRecord,
  ProjectRecord,
  ProposalRecord,
  ScopeVersionRecord,
} from '../shared/types';

function sanitizeFileName(name: string): string {
  return (
    name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/(^-|-$)/g, '') || 'clarityflow-document'
  );
}

class PdfCursor {
  doc: jsPDF;
  y = 20;
  readonly pageWidth = 210;
  readonly margin = 16;
  readonly contentWidth = 178;

  constructor() {
    this.doc = new jsPDF({ unit: 'mm', format: 'a4' });
  }

  ensureSpace(heightNeeded: number) {
    if (this.y + heightNeeded > 276) {
      this.doc.addPage();
      this.y = 20;
    }
  }

  addHeader(title: string, subtitle: string) {
    this.doc.setFillColor(7, 19, 33);
    this.doc.rect(0, 0, this.pageWidth, 34, 'F');
    this.doc.setTextColor(66, 221, 242);
    this.doc.setFont('helvetica', 'bold');
    this.doc.setFontSize(11);
    this.doc.text('ClarityFlow', this.margin, 12);

    this.doc.setTextColor(255, 255, 255);
    this.doc.setFontSize(16);
    this.doc.text(title, this.margin, 21);

    this.doc.setTextColor(170, 185, 204);
    this.doc.setFont('helvetica', 'normal');
    this.doc.setFontSize(9.5);
    this.doc.text(subtitle, this.margin, 28);
    this.y = 44;
  }

  addSectionTitle(title: string) {
    this.ensureSpace(14);
    this.doc.setTextColor(16, 30, 48);
    this.doc.setFont('helvetica', 'bold');
    this.doc.setFontSize(12);
    this.doc.text(title, this.margin, this.y);
    this.y += 2;
    this.doc.setDrawColor(66, 221, 242);
    this.doc.setLineWidth(0.5);
    this.doc.line(this.margin, this.y, this.margin + 32, this.y);
    this.y += 6;
  }

  addParagraph(text: string, muted = false) {
    if (!text.trim()) return;
    this.doc.setFont('helvetica', 'normal');
    this.doc.setFontSize(10);
    if (muted) {
      this.doc.setTextColor(90, 105, 125);
    } else {
      this.doc.setTextColor(30, 41, 59);
    }
    const lines = this.doc.splitTextToSize(text, this.contentWidth) as string[];
    for (const line of lines) {
      this.ensureSpace(6);
      this.doc.text(line, this.margin, this.y);
      this.y += 5;
    }
    this.y += 2;
  }

  addBullet(label: string, detail?: string) {
    const full = detail ? `${label}: ${detail}` : label;
    this.doc.setFont('helvetica', 'normal');
    this.doc.setFontSize(10);
    this.doc.setTextColor(30, 41, 59);
    const lines = this.doc.splitTextToSize(`• ${full}`, this.contentWidth - 2) as string[];
    for (const line of lines) {
      this.ensureSpace(6);
      this.doc.text(line, this.margin + 2, this.y);
      this.y += 5;
    }
    this.y += 1.5;
  }
}

export interface ProjectBriefPdfBullet {
  label: string;
  detail?: string;
}

export function buildProjectBriefPdfExportData(options: {
  analysis: AnalysisRecord;
}): {
  contradictions: ProjectBriefPdfBullet[];
  clarificationQuestions: ProjectBriefPdfBullet[];
  unresolvedDecisions: string[];
} {
  const { analysis } = options;
  const sa = analysis.structuredAnalysis;
  const resolvedIds = analysis.resolvedQuestionIds || [];

  const contradictions: ProjectBriefPdfBullet[] = sa.contradictions.map((c) => {
    const isResolved =
      c.status === 'RESOLVED' || isContradictionResolved(resolvedIds, c.id);
    const statusLabel = isResolved ? '[RESOLVED] ' : '[OPEN] ';
    const resolutionText = c.resolution?.clarifiedInstructionSummary
      ? ` | Resolution: ${c.resolution.clarifiedInstructionSummary}`
      : isResolved
        ? ' | Resolution: Marked resolved in brief review'
        : '';
    return {
      label: `${statusLabel}[${c.id}] ${c.firstStatement} vs. ${c.secondStatement}`,
      detail: `Quote A (${c.firstQuoteVerified ? 'Verified' : 'Unverified'}): "${c.firstEvidenceQuotation}" | Quote B (${c.secondQuoteVerified ? 'Verified' : 'Unverified'}): "${c.secondEvidenceQuotation}" | Question: ${c.clarificationQuestion}${resolutionText}`,
    };
  });

  const clarificationQuestions: ProjectBriefPdfBullet[] = sa.clarificationQuestions.map((q) => {
    const hasAnswer = Boolean(q.clientAnswer && q.clientAnswer.trim());
    const isResolved = q.status === 'ANSWERED' || resolvedIds.includes(q.id);
    const statusLabel = hasAnswer || q.status === 'ANSWERED'
      ? '[ANSWERED] '
      : isResolved
        ? '[RESOLVED] '
        : '';
    const detailParts = [q.reason];
    if (hasAnswer) {
      detailParts.push(`Client Answer: ${q.clientAnswer!.trim()}`);
    }
    if (q.followUpHistory && q.followUpHistory.length > 0) {
      detailParts.push(`Follow-up Clarifications Recorded: ${q.followUpHistory.length}`);
    }
    return {
      label: `${statusLabel}[${q.priority}] ${q.questionText}`,
      detail: detailParts.join(' | '),
    };
  });

  const unresolvedDecisions = (sa.unresolvedDecisions || [])
    .map((item) => item.trim())
    .filter((item) => item.length > 0);

  return { contradictions, clarificationQuestions, unresolvedDecisions };
}

export function exportProjectBriefPdf(options: {
  project: ProjectRecord;
  analysis: AnalysisRecord;
  approvedScopeVersion?: ScopeVersionRecord | null;
  includeInternalNotes: boolean;
}): void {
  const { project, analysis, approvedScopeVersion, includeInternalNotes } = options;
  const sa = analysis.structuredAnalysis;
  const pdf = new PdfCursor();
  const exportData = buildProjectBriefPdfExportData({ analysis });

  pdf.addHeader(
    `Project Brief: ${project.projectName}`,
    `Client: ${project.clientName}${project.clientEmail ? ` (${project.clientEmail})` : ''}  |  Generated ${new Date().toLocaleDateString()}`,
  );

  pdf.addSectionTitle('1. Project Overview');
  pdf.addParagraph(sa.projectOverview.summary);
  if (sa.projectOverview.supportingEvidence) {
    pdf.addParagraph(`Evidence: "${sa.projectOverview.supportingEvidence}"`, true);
  }

  const confirmed = sa.requirements.filter((r) => r.classification === 'CONFIRMED');
  const unclear = sa.requirements.filter((r) => r.classification === 'UNCLEAR');
  const missing = sa.requirements.filter((r) => r.classification === 'MISSING');

  pdf.addSectionTitle('2. Confirmed Requirements');
  if (confirmed.length === 0) {
    pdf.addParagraph('No requirements are confirmed yet.', true);
  } else {
    confirmed.forEach((r) => {
      pdf.addBullet(
        `[${r.id}] ${r.description}`,
        r.evidenceQuotation
          ? `Evidence (${r.evidenceVerified ? 'Exact Match' : 'Unverified'}): "${r.evidenceQuotation}"`
          : undefined,
      );
    });
  }

  pdf.addSectionTitle('3. Unclear & Conditional Requirements');
  if (unclear.length === 0) {
    pdf.addParagraph('No unclear requirements flagged.', true);
  } else {
    unclear.forEach((r) => {
      const condTag = r.isConditional ? ' [Conditional]' : '';
      pdf.addBullet(
        `[${r.id}]${condTag} ${r.description}`,
        `${r.explanation}${r.evidenceQuotation ? ` | Quote: "${r.evidenceQuotation}"` : ''}`,
      );
    });
  }

  pdf.addSectionTitle('4. Missing Information');
  if (
    sa.missingInformation.length === 0 &&
    missing.length === 0 &&
    exportData.unresolvedDecisions.length === 0
  ) {
    pdf.addParagraph('No missing information categories or unresolved decisions identified.', true);
  } else {
    sa.missingInformation.forEach((m) => pdf.addBullet(m.category, `${m.description} (${m.whyItMatters})`));
    missing.forEach((r) => pdf.addBullet(`[${r.id}] ${r.description}`, r.explanation));
    exportData.unresolvedDecisions.forEach((decision) =>
      pdf.addBullet('[UNRESOLVED DECISION]', decision),
    );
  }

  pdf.addSectionTitle('5. Detected Contradictions');
  if (exportData.contradictions.length === 0) {
    pdf.addParagraph('No contradictions detected.', true);
  } else {
    exportData.contradictions.forEach((entry) => {
      pdf.addBullet(entry.label, entry.detail);
    });
  }

  pdf.addSectionTitle('6. Requested Deliverables');
  if (sa.requestedDeliverables.length === 0) {
    pdf.addParagraph('No explicit deliverables listed.', true);
  } else {
    sa.requestedDeliverables.forEach((d) =>
      pdf.addBullet(
        `[${d.status}${d.completed ? ' · COMPLETED' : ''}] ${d.name}`,
        d.description,
      ),
    );
  }

  pdf.addSectionTitle('7. Clarification Questions');
  if (exportData.clarificationQuestions.length === 0) {
    pdf.addParagraph('No open clarification questions.', true);
  } else {
    exportData.clarificationQuestions.forEach((entry) => {
      pdf.addBullet(entry.label, entry.detail);
    });
  }

  pdf.addSectionTitle('8. Approved Scope Baseline');
  if (!approvedScopeVersion) {
    pdf.addParagraph('No approved scope version locked yet.', true);
  } else {
    pdf.addParagraph(
      `Approved Scope Version v${approvedScopeVersion.versionNumber} (${approvedScopeVersion.approvalStatus})`,
      true,
    );
    approvedScopeVersion.approvedScope.forEach((item) =>
      pdf.addBullet(item.title, item.description),
    );
  }

  if (includeInternalNotes && analysis.internalNotes?.trim()) {
    pdf.addSectionTitle('9. Internal Freelancer Notes');
    pdf.addParagraph(analysis.internalNotes);
  }

  pdf.doc.save(`${sanitizeFileName(project.projectName)}-brief.pdf`);
}

export function formatProjectBriefAsText(options: {
  project: ProjectRecord;
  analysis: AnalysisRecord;
  approvedScopeVersion?: ScopeVersionRecord | null;
  includeInternalNotes: boolean;
}): string {
  const { project, analysis, approvedScopeVersion, includeInternalNotes } = options;
  const sa = analysis.structuredAnalysis;
  const exportData = buildProjectBriefPdfExportData({ analysis });

  const confirmed = sa.requirements.filter((r) => r.classification === 'CONFIRMED');
  const unclear = sa.requirements.filter((r) => r.classification === 'UNCLEAR');
  const missing = sa.requirements.filter((r) => r.classification === 'MISSING');
  const totalDeliverables = sa.requestedDeliverables.length;
  const completedDeliverables = sa.requestedDeliverables.filter((d) => Boolean(d.completed)).length;

  const lines: string[] = [
    `# Project Brief: ${project.projectName}`,
    `Client: ${project.clientName}${project.clientEmail ? ` (${project.clientEmail})` : ''}`,
    '',
    '## 1. Project Overview',
    sa.projectOverview.summary || 'No overview summary provided.',
  ];

  if (sa.projectOverview.supportingEvidence) {
    lines.push(
      `Evidence (${sa.projectOverview.evidenceVerified ? 'Exact Quote' : 'Unverified'}): "${sa.projectOverview.supportingEvidence}"`,
    );
  }

  lines.push('', '## 2. Confirmed Requirements');
  if (confirmed.length === 0) {
    lines.push('- No requirements are confirmed yet.');
  } else {
    confirmed.forEach((r) => {
      const evidencePart = r.evidenceQuotation
        ? ` (Evidence [${r.evidenceVerified ? 'Exact Match' : 'Unverified'}]: "${r.evidenceQuotation}")`
        : '';
      lines.push(`- [${r.id}] ${r.description}${evidencePart}`);
    });
  }

  lines.push('', '## 3. Unclear & Conditional Requirements (Requires Clarification)');
  if (unclear.length === 0) {
    lines.push('- No unclear or conditional requirements flagged.');
  } else {
    unclear.forEach((r) => {
      const condTag = r.isConditional ? ' [Conditional]' : '';
      const quotePart = r.evidenceQuotation ? ` | Quote: "${r.evidenceQuotation}"` : '';
      lines.push(`- [${r.id}] [UNCLEAR]${condTag} ${r.description} — ${r.explanation}${quotePart}`);
    });
  }

  lines.push('', '## 4. Missing Information');
  if (
    sa.missingInformation.length === 0 &&
    missing.length === 0 &&
    exportData.unresolvedDecisions.length === 0
  ) {
    lines.push('- No missing information categories or unresolved decisions identified.');
  } else {
    sa.missingInformation.forEach((m) =>
      lines.push(`- ${m.category}: ${m.description} (${m.whyItMatters})`),
    );
    missing.forEach((r) => lines.push(`- [${r.id}] [MISSING] ${r.description} — ${r.explanation}`));
    exportData.unresolvedDecisions.forEach((decision) =>
      lines.push(`- [UNRESOLVED DECISION] ${decision}`),
    );
  }

  lines.push('', '## 5. Detected Contradictions');
  if (exportData.contradictions.length === 0) {
    lines.push('- No contradictions detected.');
  } else {
    exportData.contradictions.forEach((entry) => {
      lines.push(`- ${entry.label}${entry.detail ? ` — ${entry.detail}` : ''}`);
    });
  }

  lines.push(
    '',
    `## 6. Requested Deliverables (${completedDeliverables}/${totalDeliverables} completed)`,
  );
  if (sa.requestedDeliverables.length === 0) {
    lines.push('- No explicit deliverables listed.');
  } else {
    sa.requestedDeliverables.forEach((d) => {
      const check = d.completed ? '[x]' : '[ ]';
      lines.push(`- ${check} [${d.status}] ${d.name}: ${d.description}`);
    });
  }

  lines.push('', '## 7. Clarification Questions');
  if (exportData.clarificationQuestions.length === 0) {
    lines.push('- No open clarification questions.');
  } else {
    exportData.clarificationQuestions.forEach((entry) => {
      lines.push(`- ${entry.label}${entry.detail ? ` — ${entry.detail}` : ''}`);
    });
  }

  lines.push('', '## 8. Approved Scope Baseline');
  if (!approvedScopeVersion) {
    lines.push('- Not locked yet (human approval required).');
  } else {
    lines.push(
      `Approved Scope Version v${approvedScopeVersion.versionNumber} (${approvedScopeVersion.approvalStatus}):`,
    );
    approvedScopeVersion.approvedScope.forEach((item) => {
      lines.push(`- ${item.title}: ${item.description}`);
    });
  }

  if (includeInternalNotes && analysis.internalNotes?.trim()) {
    lines.push('', '## 9. Internal Freelancer Notes', analysis.internalNotes.trim());
  }

  return lines.join('\n');
}

export function exportProposalPdf(proposal: ProposalRecord, project?: ProjectRecord): void {
  const pdf = new PdfCursor();
  pdf.addHeader(
    proposal.title || 'Project Proposal & Scope of Work',
    `${project ? `Project: ${project.projectName} · Client: ${project.clientName} · ` : ''}ClarityFlow Scope of Work`,
  );

  pdf.addSectionTitle('1. Project Overview');
  pdf.addParagraph(proposal.overview);

  pdf.addSectionTitle('2. Confirmed Scope');
  if (proposal.confirmedScope.length === 0) {
    pdf.addParagraph('No confirmed scope items added yet.', true);
  } else {
    proposal.confirmedScope.forEach((item) => pdf.addBullet(item));
  }

  pdf.addSectionTitle('3. Deliverables');
  if (proposal.deliverables.length === 0) {
    pdf.addParagraph('No deliverables specified.', true);
  } else {
    proposal.deliverables.forEach((d) => pdf.addBullet(d));
  }

  pdf.addSectionTitle('4. Exclusions (Out of Scope)');
  if (proposal.exclusions.length === 0) {
    pdf.addParagraph('Any work outside the confirmed scope requires a formal Change Request.', true);
  } else {
    proposal.exclusions.forEach((e) => pdf.addBullet(e));
  }

  pdf.addSectionTitle('5. Assumptions Requiring Client Confirmation');
  if (proposal.assumptions.length === 0) {
    pdf.addParagraph('None recorded.', true);
  } else {
    proposal.assumptions.forEach((a) => pdf.addBullet(a));
  }

  pdf.addSectionTitle('6. Milestones & Timeline');
  if (proposal.timeline) {
    pdf.addParagraph(`Overall Timeline: ${proposal.timeline}`);
  }
  if (proposal.milestones.length > 0) {
    proposal.milestones.forEach((m) =>
      pdf.addBullet(`${m.title} (${m.targetDate || 'Date TBD'})`, m.deliverablesSummary),
    );
  }

  pdf.addSectionTitle('7. Commercial Terms & Revision Policy');
  pdf.addBullet('Freelancer-Confirmed Price', proposal.price || 'To be confirmed by freelancer');
  pdf.addBullet('Payment Terms', proposal.paymentTerms || 'To be confirmed by freelancer');
  pdf.addBullet('Revision Policy', proposal.revisionPolicy || 'Standard agreed revisions only');

  pdf.addSectionTitle('8. Acceptance');
  pdf.addParagraph(
    proposal.acceptanceTerms ||
      'By approving this Scope of Work, both parties confirm the included deliverables and acknowledge that additional requests will be evaluated via ClarityFlow Scope Guard.',
  );

  pdf.doc.save(`${sanitizeFileName(proposal.title || 'clarityflow-proposal')}.pdf`);
}
