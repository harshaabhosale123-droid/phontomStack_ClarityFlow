import React, { useEffect, useMemo, useState } from 'react';
import {
  Check,
  CheckCircle2,
  Copy,
  ExternalLink,
  Inbox,
  Loader2,
  Mail,
  Send,
  Share2,
  Sparkles,
} from 'lucide-react';
import { motion } from 'motion/react';
import { StatusTag } from '../../components/StatusTag';
import { requestMailDraft, sendServerMailDispatch } from '../../lib/aiClient';
import { formatFriendlySupabaseError } from '../../lib/supabaseError';
import {
  createMailDispatch,
  formatSupabaseDate,
  markMailDispatchRead,
  shareBriefToClientPortal,
} from '../../lib/supabaseService';
import type {
  AnalysisRecord,
  MailCategory,
  MailDispatchRecord,
  ProjectRecord,
  ProposalRecord,
  ScopeVersionRecord,
  SharedBriefRecord,
  UserProfile,
} from '../../shared/types';

interface MailViewProps {
  ownerUid: string;
  profile: UserProfile | null;
  projects: ProjectRecord[];
  analyses: AnalysisRecord[];
  scopeVersions: ScopeVersionRecord[];
  proposals: ProposalRecord[];
  sharedBriefs: SharedBriefRecord[];
  mailDispatches: MailDispatchRecord[];
  initialProjectId?: string | null;
  onRefresh: () => Promise<void>;
}

export function MailView({
  ownerUid,
  profile,
  projects,
  analyses,
  scopeVersions,
  proposals,
  sharedBriefs,
  mailDispatches,
  initialProjectId,
  onRefresh,
}: MailViewProps) {
  const [selectedProjectId, setSelectedProjectId] = useState(
    initialProjectId || projects[0]?.projectId || '',
  );
  const [recipientName, setRecipientName] = useState('');
  const [recipientEmail, setRecipientEmail] = useState('');
  const [category, setCategory] = useState<MailCategory>('clarification');
  const [subject, setSubject] = useState('');
  const [body, setBody] = useState('');
  const [customContext, setCustomContext] = useState('');
  const [shareBriefToo, setShareBriefToo] = useState(true);

  const [drafting, setDrafting] = useState(false);
  const [sending, setSending] = useState(false);
  const [copied, setCopied] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (initialProjectId) {
      setSelectedProjectId(initialProjectId);
    } else if (!selectedProjectId && projects.length > 0) {
      setSelectedProjectId(projects[0].projectId);
    }
  }, [initialProjectId, projects, selectedProjectId]);

  const activeProject = projects.find((p) => p.projectId === selectedProjectId) || null;
  const activeAnalysis = analyses.find((a) => a.projectId === selectedProjectId) || null;
  const activeScope =
    scopeVersions
      .filter((v) => v.projectId === selectedProjectId && v.approvalStatus === 'approved')
      .sort((a, b) => b.versionNumber - a.versionNumber)[0] || null;
  const activeProposal = proposals.find((pr) => pr.projectId === selectedProjectId) || null;
  const existingShare = sharedBriefs.find((s) => s.projectId === selectedProjectId) || null;

  useEffect(() => {
    if (activeProject) {
      setRecipientName(activeProject.clientName || '');
      setRecipientEmail(activeProject.clientEmail || '');
      if (!subject) {
        setSubject(`ClarityFlow Brief & Clarification Check — ${activeProject.projectName}`);
      }
    }
  }, [activeProject?.projectId]);

  const projectMails = useMemo(
    () =>
      mailDispatches.filter((m) =>
        selectedProjectId ? m.projectId === selectedProjectId : true,
      ),
    [mailDispatches, selectedProjectId],
  );

  const handleAiDraft = async () => {
    if (!activeProject) return;
    setDrafting(true);
    setError(null);
    setStatusMessage(null);
    try {
      const openQuestions = (activeAnalysis?.structuredAnalysis.clarificationQuestions || [])
        .filter((q) => !(activeAnalysis?.resolvedQuestionIds || []).includes(q.id))
        .map((q) => `[${q.priority}] ${q.questionText}`);

      const confirmedScope = activeScope
        ? activeScope.approvedScope.map((s) => s.title)
        : (activeAnalysis?.structuredAnalysis.requirements
            .filter((r) => r.classification === 'CONFIRMED' && !r.isConditional)
            .map((r) => r.description) ?? []);

      const draft = await requestMailDraft({
        projectName: activeProject.projectName,
        clientName: recipientName || activeProject.clientName,
        freelancerName: profile?.fullName || 'Freelancer',
        category,
        overviewSummary:
          activeAnalysis?.structuredAnalysis.projectOverview.summary ||
          activeProject.projectDescription,
        openQuestions,
        confirmedScope,
        customContext,
      });

      setSubject(draft.subject);
      setBody(draft.body);
      setStatusMessage(
        'AI email draft generated from verified brief facts. Review before dispatching.',
      );
    } catch (err) {
      setError(formatFriendlySupabaseError(err));
    } finally {
      setDrafting(false);
    }
  };

  const handleSendDispatch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeProject) return;
    const cleanEmail = recipientEmail.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      setError('Enter a valid client email address so they can view this in the Client Portal.');
      return;
    }
    if (!subject.trim() || !body.trim()) {
      setError('Both email subject and message body are required.');
      return;
    }

    setSending(true);
    setError(null);
    setStatusMessage(null);
    try {
      let shareId = existingShare?.shareId;

      if (shareBriefToo) {
        const confirmedScope = activeScope
          ? activeScope.approvedScope.map((s) => `${s.title}: ${s.description}`)
          : (activeAnalysis?.structuredAnalysis.requirements
              .filter((r) => r.classification === 'CONFIRMED' && !r.isConditional)
              .map((r) => r.description) ?? []);

        const deliverables =
          activeAnalysis?.structuredAnalysis.requestedDeliverables.map(
            (d) => `${d.name} (${d.status}): ${d.description}`,
          ) ?? [];

        const questions = (activeAnalysis?.structuredAnalysis.clarificationQuestions || []).map(
          (q) => ({
            id: q.id,
            questionText: q.questionText,
            priority: q.priority,
          }),
        );

        const shared = await shareBriefToClientPortal(ownerUid, {
          existingShareId: existingShare?.shareId,
          freelancerName: profile?.fullName || 'Freelancer',
          freelancerHeadline: profile?.headline || '',
          freelancerSpecialty: profile?.specialty || '',
          projectId: activeProject.projectId,
          projectName: activeProject.projectName,
          clientName: recipientName || activeProject.clientName,
          clientEmail: cleanEmail,
          overviewSummary:
            activeAnalysis?.structuredAnalysis.projectOverview.summary ||
            activeProject.projectDescription ||
            'Shared project brief summary.',
          confirmedScope,
          deliverables,
          clarificationQuestions: questions,
          proposalSummary: activeProposal
            ? {
                title: activeProposal.title,
                timeline: activeProposal.timeline,
                price: activeProposal.price,
                paymentTerms: activeProposal.paymentTerms,
                revisionPolicy: activeProposal.revisionPolicy,
                exclusions: activeProposal.exclusions,
              }
            : undefined,
          status: 'sent',
        });
        shareId = shared.shareId;
      }

      const dispatchRes = await sendServerMailDispatch({
        recipientEmail: cleanEmail,
        recipientName: recipientName || activeProject.clientName,
        subject: subject.trim(),
        body: body.trim(),
      });

      await createMailDispatch({
        freelancerUid: ownerUid,
        projectId: activeProject.projectId,
        shareId,
        senderUid: ownerUid,
        senderName: profile?.fullName || 'Freelancer',
        senderRole: 'freelancer',
        recipientEmail: cleanEmail,
        recipientName: recipientName || activeProject.clientName,
        clientEmail: cleanEmail,
        subject: subject.trim(),
        body: body.trim(),
        category,
        deliveryChannel: dispatchRes.provider,
      });

      await onRefresh();
      setStatusMessage(
        `${dispatchRes.message}${shareBriefToo ? ' Shared brief snapshot updated for Client Portal login.' : ''}`,
      );
    } catch (err) {
      setError(formatFriendlySupabaseError(err));
    } finally {
      setSending(false);
    }
  };

  const mailtoHref = recipientEmail.trim()
    ? `mailto:${encodeURIComponent(recipientEmail.trim())}?subject=${encodeURIComponent(
        subject,
      )}&body=${encodeURIComponent(body)}`
    : undefined;

  const handleCopy = async () => {
    try {
      const content = `Subject: ${subject}\n\n${body}`;
      await navigator.clipboard.writeText(content);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      setError('Unable to copy email to clipboard in this browser.');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-white">Client Mail &amp; Brief Dispatch</h2>
          <p className="text-sm text-[#AAB9CC]">
            Draft clarification emails with AI, share brief snapshots directly to the Client Portal,
            and track client replies.
          </p>
        </div>

        <select
          value={selectedProjectId}
          onChange={(e) => {
            setSelectedProjectId(e.target.value);
            setSubject('');
          }}
          className="cf-glass-input rounded-xl px-3.5 py-2 text-sm text-white"
        >
          {projects.length === 0 && <option value="">No projects yet</option>}
          {projects.map((p) => (
            <option key={p.projectId} value={p.projectId}>
              {p.projectName} ({p.clientName})
            </option>
          ))}
        </select>
      </div>

      {error && (
        <div className="rounded-xl bg-rose-500/10 border border-rose-500/30 px-4 py-3 text-xs text-rose-300">
          {error}
        </div>
      )}
      {statusMessage && (
        <div className="rounded-xl bg-[#42DDF2]/10 border border-[#42DDF2]/30 px-4 py-3 text-xs text-[#42DDF2] flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{statusMessage}</span>
        </div>
      )}

      {!activeProject ? (
        <div className="cf-card rounded-2xl p-10 text-center space-y-3">
          <Mail className="w-8 h-8 text-[#42DDF2] mx-auto" />
          <h3 className="text-base font-semibold text-white">Create a project first</h3>
          <p className="text-sm text-[#AAB9CC]">
            Mail dispatches attach directly to your ClarityFlow projects and sync to your client&apos;s
            verified email portal.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Mail Composer */}
          <motion.form
            onSubmit={handleSendDispatch}
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.35 }}
            className="lg:col-span-7 cf-card cf-gloss-sheen rounded-2xl p-6 space-y-4"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Send className="w-4 h-4 text-[#42DDF2]" />
                <h3 className="text-base font-semibold text-white">Compose Client Mail</h3>
              </div>

              <button
                type="button"
                onClick={() => void handleAiDraft()}
                disabled={drafting}
                className="cf-glass-btn inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold text-[#A18BFF] cursor-pointer disabled:opacity-60"
              >
                {drafting ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Sparkles className="w-3.5 h-3.5" />
                )}
                <span>Draft Email with AI</span>
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs text-[#AAB9CC] mb-1">Client Name *</label>
                <input
                  type="text"
                  required
                  value={recipientName}
                  onChange={(e) => setRecipientName(e.target.value)}
                  className="cf-glass-input w-full rounded-xl px-3 py-2 text-xs text-white"
                />
              </div>
              <div>
                <label className="block text-xs text-[#AAB9CC] mb-1">Client Email *</label>
                <input
                  type="email"
                  required
                  value={recipientEmail}
                  onChange={(e) => setRecipientEmail(e.target.value)}
                  placeholder="client@company.com"
                  className="cf-glass-input w-full rounded-xl px-3 py-2 text-xs text-white"
                />
              </div>
              <div>
                <label className="block text-xs text-[#AAB9CC] mb-1">Mail Purpose</label>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value as MailCategory)}
                  className="cf-glass-input w-full rounded-xl px-3 py-2 text-xs text-white"
                >
                  <option value="clarification">Clarification Questions</option>
                  <option value="proposal">Proposal &amp; Scope Handoff</option>
                  <option value="scope_notice">Scope Guard Notice</option>
                  <option value="general">General Update</option>
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs text-[#AAB9CC] mb-1">
                Optional Note for AI Drafter
              </label>
              <input
                type="text"
                maxLength={2500}
                value={customContext}
                onChange={(e) => setCustomContext(e.target.value)}
                placeholder="e.g. Mention we need hosting preference confirmed before Sprint 1..."
                className="cf-glass-input w-full rounded-xl px-3.5 py-2 text-xs text-white placeholder:text-slate-400"
              />
            </div>

            <div>
              <label className="block text-xs text-[#AAB9CC] mb-1">Email Subject *</label>
              <input
                type="text"
                required
                maxLength={200}
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                className="cf-glass-input w-full rounded-xl px-3.5 py-2 text-sm text-white"
              />
            </div>

            <div>
              <label className="block text-xs text-[#AAB9CC] mb-1">Message Body *</label>
              <textarea
                rows={10}
                required
                maxLength={8000}
                value={body}
                onChange={(e) => setBody(e.target.value)}
                placeholder="Write your client message or click 'Draft Email with AI' above to assemble verified questions and scope items..."
                className="cf-glass-input w-full rounded-xl px-4 py-3 text-sm text-white placeholder:text-slate-400 leading-relaxed"
              />
            </div>

            <label className="cf-card-secondary rounded-xl px-3.5 py-2.5 flex items-center gap-2.5 text-xs text-[#AAB9CC] cursor-pointer">
              <input
                type="checkbox"
                checked={shareBriefToo}
                onChange={(e) => setShareBriefToo(e.target.checked)}
                className="rounded border-slate-500 bg-[#071321]"
              />
              <Share2 className="w-3.5 h-3.5 text-[#42DDF2] shrink-0" />
              <span>
                Share/sync sanitized brief &amp; open questions to Client Portal for{' '}
                <strong className="text-white">{recipientEmail || 'this client email'}</strong>
              </span>
            </label>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => void handleCopy()}
                  className="cf-glass-btn inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-medium text-white cursor-pointer"
                >
                  {copied ? (
                    <Check className="w-3.5 h-3.5 text-emerald-300" />
                  ) : (
                    <Copy className="w-3.5 h-3.5 text-[#42DDF2]" />
                  )}
                  <span>{copied ? 'Copied' : 'Copy Email'}</span>
                </button>

                {mailtoHref && (
                  <a
                    href={mailtoHref}
                    className="cf-glass-btn inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-medium text-white"
                  >
                    <ExternalLink className="w-3.5 h-3.5 text-[#A18BFF]" />
                    <span>Open in Mail App</span>
                  </a>
                )}
              </div>

              <button
                type="submit"
                disabled={sending}
                className="cf-cyan-btn inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-xs font-semibold cursor-pointer disabled:opacity-60"
              >
                {sending ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Send className="w-3.5 h-3.5" />
                )}
                <span>Send &amp; Save Dispatch</span>
              </button>
            </div>
          </motion.form>

          {/* Mail History + Client Replies */}
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.35, delay: 0.06 }}
            className="lg:col-span-5 space-y-4"
          >
            <div className="cf-card rounded-2xl p-5 space-y-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Inbox className="w-4 h-4 text-[#42DDF2]" />
                  <h3 className="text-base font-semibold text-white">
                    Project Mail Log ({projectMails.length})
                  </h3>
                </div>
                {existingShare && (
                  <StatusTag
                    label={`PORTAL: ${existingShare.status.toUpperCase()}`}
                    tone={existingShare.status === 'approved' ? 'emerald' : 'cyan'}
                  />
                )}
              </div>

              {existingShare && existingShare.clientFeedback && (
                <div className="cf-card-secondary rounded-xl p-3.5 space-y-1 border border-[#A18BFF]/35">
                  <div className="text-xs font-semibold text-[#A18BFF]">
                    Latest Client Portal Feedback
                  </div>
                  <p className="text-xs text-slate-200 whitespace-pre-wrap">
                    {existingShare.clientFeedback}
                  </p>
                </div>
              )}

              {projectMails.length === 0 ? (
                <div className="cf-card-secondary rounded-xl p-6 text-center text-xs text-[#AAB9CC]">
                  No emails dispatched for this project yet. Draft with AI and send to appear in the
                  Client Portal inbox.
                </div>
              ) : (
                <div className="space-y-3 max-h-[34rem] overflow-y-auto pr-1">
                  {projectMails.map((m) => {
                    const isFromClient = m.senderRole === 'client';
                    return (
                      <div
                        key={m.mailId}
                        className="cf-card-secondary rounded-xl p-4 space-y-2 text-xs"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <StatusTag
                              label={isFromClient ? 'CLIENT REPLY' : m.category.toUpperCase()}
                              tone={isFromClient ? 'purple' : 'cyan'}
                            />
                            <StatusTag
                              label={m.status === 'read' ? 'READ' : 'SENT'}
                              tone={m.status === 'read' ? 'slate' : 'emerald'}
                            />
                          </div>
                          <span className="text-[11px] text-[#AAB9CC]">
                            {formatSupabaseDate(m.createdAt)}
                          </span>
                        </div>

                        <div className="text-sm font-semibold text-white">{m.subject}</div>
                        <div className="text-[11px] text-[#AAB9CC]">
                          {isFromClient ? `From: ${m.senderName}` : `To: ${m.recipientEmail}`}
                        </div>
                        <p className="text-slate-200 whitespace-pre-wrap leading-relaxed">
                          {m.body}
                        </p>

                        {isFromClient && m.status !== 'read' && (
                          <button
                            type="button"
                            onClick={async () => {
                              await markMailDispatchRead(m.mailId);
                              await onRefresh();
                            }}
                            className="text-[11px] font-semibold text-[#42DDF2] hover:underline cursor-pointer"
                          >
                            Mark client reply as read
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </motion.div>
        </div>
      )}
    </div>
  );
}
