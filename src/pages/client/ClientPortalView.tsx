import React, { useEffect, useState } from 'react';
import {
  ArrowRightLeft,
  BadgeCheck,
  CheckCircle2,
  Clock,
  Download,
  ExternalLink,
  FileCheck2,
  Home,
  Loader2,
  LogOut,
  Mail,
  MessageSquareText,
  RefreshCw,
  Send,
  Sparkles,
  UserCheck,
  X,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { BrandMark } from '../../components/BrandMark';
import { StatusTag } from '../../components/StatusTag';
import { useAuth } from '../../context/AuthContext';
import {
  fetchClientRequestsFeed,
  publishClarifiedClientRequest,
  requestClientBriefClarification,
  requestMailDraft,
  sendServerMailDispatch,
} from '../../lib/aiClient';
import { formatFriendlySupabaseError } from '../../lib/supabaseError';
import {
  createMailDispatch,
  formatSupabaseDate,
  listClientMailDispatches,
  listClientSharedBriefs,
  markMailDispatchRead,
  submitClientBriefResponse,
} from '../../lib/supabaseService';
import type {
  ClientRequestClarificationResult,
  ClientRequestDispatch,
  MailDispatchRecord,
  SharedBriefRecord,
} from '../../shared/types';

type ClientTab = 'send-request' | 'briefs' | 'mail' | 'ai-helper' | 'profile';

export function ClientPortalView({
  onBackHome,
}: {
  onBackHome: () => void;
}) {
  const {
    user,
    profile,
    authNotice,
    clearAuthNotice,
    saveProfileSettings,
    switchPortalRole,
    logout,
  } = useAuth();

  const [tab, setTab] = useState<ClientTab>('send-request');
  const [sharedBriefs, setSharedBriefs] = useState<SharedBriefRecord[]>([]);
  const [mails, setMails] = useState<MailDispatchRecord[]>([]);
  const [dispatchedRequests, setDispatchedRequests] = useState<ClientRequestDispatch[]>([]);
  const [marketplaceError, setMarketplaceError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Client -> AI -> Freelancers request dispatch builder
  const [reqProjectTitle, setReqProjectTitle] = useState('');
  const [reqRawText, setReqRawText] = useState('');
  const [reqBudgetHint, setReqBudgetHint] = useState('');
  const [reqTimelineHint, setReqTimelineHint] = useState('');
  const [clarification, setClarification] = useState<ClientRequestClarificationResult | null>(null);
  const [dispatchTitle, setDispatchTitle] = useState('');
  const [dispatchAnswers, setDispatchAnswers] = useState<Record<string, string>>({});
  const [clarifyingRequest, setClarifyingRequest] = useState(false);
  const [publishingRequest, setPublishingRequest] = useState(false);

  const [selectedShareId, setSelectedShareId] = useState<string>('');
  const [answerMap, setAnswerMap] = useState<Record<string, string>>({});
  const [feedbackText, setFeedbackText] = useState('');
  const [submittingBrief, setSubmittingBrief] = useState(false);

  // Client mail reply composer
  const [replyShareId, setReplyShareId] = useState<string>('');
  const [replySubject, setReplySubject] = useState('');
  const [replyBody, setReplyBody] = useState('');
  const [draftingReply, setDraftingReply] = useState(false);
  const [sendingReply, setSendingReply] = useState(false);

  // Client AI Brief Helper chat
  const [chatInput, setChatInput] = useState('');
  const [chatHistory, setChatHistory] = useState<Array<{ role: 'user' | 'assistant'; text: string }>>([
    {
      role: 'assistant',
      text: 'Welcome to the ClarityFlow Client Portal. Share rough goals, feature changes, or questions here and I will help organize them clearly before you message your freelancer.',
    },
  ]);
  const [chatLoading, setChatLoading] = useState(false);

  // Client profile fields
  const [clientName, setClientName] = useState(profile?.fullName || '');
  const [companyName, setCompanyName] = useState(profile?.companyName || '');
  const [location, setLocation] = useState(profile?.location || '');
  const [savingProfile, setSavingProfile] = useState(false);

  const clientEmail = (user?.email || profile?.email || '').trim().toLowerCase();

  const loadClientData = async (silent = false) => {
    if (!clientEmail) return;
    if (!silent) {
      setLoading(true);
      setError(null);
    }
    try {
      const [briefRows, mailRows] = await Promise.all([
        listClientSharedBriefs(clientEmail),
        listClientMailDispatches(clientEmail),
      ]);
      setSharedBriefs(briefRows);
      setMails(mailRows);

      try {
        const reqRows = await fetchClientRequestsFeed('client');
        setDispatchedRequests(reqRows);
        setMarketplaceError(null);
      } catch (mktErr) {
        setDispatchedRequests([]);
        setMarketplaceError(
          mktErr instanceof Error ? mktErr.message : 'Client request marketplace unavailable.',
        );
      }
      if (briefRows.length > 0 && !selectedShareId) {
        setSelectedShareId(briefRows[0].shareId);
        setReplyShareId(briefRows[0].shareId);
      }
    } catch (err) {
      if (!silent) {
        setError(formatFriendlySupabaseError(err));
      }
    } finally {
      if (!silent) {
        setLoading(false);
      }
    }
  };

  useEffect(() => {
    void loadClientData();
  }, [clientEmail]);

  useEffect(() => {
    if (!clientEmail) return;
    const timer = window.setInterval(() => {
      void loadClientData(true);
    }, 10000);
    return () => window.clearInterval(timer);
  }, [clientEmail]);

  useEffect(() => {
    if (profile) {
      setClientName(profile.fullName || '');
      setCompanyName(profile.companyName || '');
      setLocation(profile.location || '');
    }
  }, [profile]);

  const activeBrief =
    sharedBriefs.find((b) => b.shareId === selectedShareId) || sharedBriefs[0] || null;

  useEffect(() => {
    if (activeBrief) {
      setAnswerMap(activeBrief.clientAnswers || {});
      setFeedbackText(activeBrief.clientFeedback || '');
      if (!replyShareId) setReplyShareId(activeBrief.shareId);
    }
  }, [activeBrief?.shareId]);

  const handleBriefDecision = async (
    nextStatus: 'clarified' | 'approved' | 'change_requested',
  ) => {
    if (!activeBrief) return;
    setSubmittingBrief(true);
    setError(null);
    setNotice(null);
    try {
      await submitClientBriefResponse(activeBrief.shareId, {
        clientAnswers: answerMap,
        clientFeedback: feedbackText,
        status: nextStatus,
      });
      await loadClientData();
      setNotice(
        nextStatus === 'approved'
          ? 'Scope brief marked as Approved! Your freelancer has been updated.'
          : nextStatus === 'change_requested'
            ? 'Revision notes submitted for freelancer review.'
            : 'Clarification answers saved to the project brief.',
      );
    } catch (err) {
      setError(formatFriendlySupabaseError(err));
    } finally {
      setSubmittingBrief(false);
    }
  };

  const handleDraftReplyWithAi = async () => {
    const targetBrief =
      sharedBriefs.find((b) => b.shareId === replyShareId) || sharedBriefs[0] || null;
    if (!targetBrief) return;
    setDraftingReply(true);
    setError(null);
    try {
      const draft = await requestMailDraft({
        projectName: targetBrief.projectName,
        clientName: clientName || targetBrief.clientName,
        freelancerName: targetBrief.freelancerName,
        category: 'client_reply',
        overviewSummary: targetBrief.overviewSummary,
        customContext:
          replyBody.trim() ||
          feedbackText.trim() ||
          'Confirming answers to clarification questions and next milestone check.',
      });
      setReplySubject(draft.subject);
      setReplyBody(draft.body);
    } catch (err) {
      setError(formatFriendlySupabaseError(err));
    } finally {
      setDraftingReply(false);
    }
  };

  const handleSendClientReply = async (e: React.FormEvent) => {
    e.preventDefault();
    const targetBrief =
      sharedBriefs.find((b) => b.shareId === replyShareId) || sharedBriefs[0] || null;
    if (!targetBrief || !user) return;
    if (!replySubject.trim() || !replyBody.trim()) {
      setError('Please enter both a subject and reply message.');
      return;
    }

    setSendingReply(true);
    setError(null);
    setNotice(null);
    try {
      const serverRes = await sendServerMailDispatch({
        recipientEmail: clientEmail,
        recipientName: targetBrief.freelancerName,
        subject: replySubject.trim(),
        body: replyBody.trim(),
      });

      await createMailDispatch({
        freelancerUid: targetBrief.freelancerUid,
        projectId: targetBrief.projectId,
        shareId: targetBrief.shareId,
        senderUid: user.id,
        senderName: clientName || profile?.fullName || targetBrief.clientName,
        senderRole: 'client',
        recipientEmail: clientEmail,
        recipientName: targetBrief.freelancerName,
        clientEmail,
        subject: replySubject.trim(),
        body: replyBody.trim(),
        category: 'client_reply',
        deliveryChannel: serverRes.provider,
      });

      setReplySubject('');
      setReplyBody('');
      await loadClientData();
      setNotice(`Reply delivered to ${targetBrief.freelancerName}'s ClarityFlow Inbox.`);
    } catch (err) {
      setError(formatFriendlySupabaseError(err));
    } finally {
      setSendingReply(false);
    }
  };

  const handleAiChatSend = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = chatInput.trim();
    if (trimmed.length < 2 || chatLoading) return;
    const nextHistory = [...chatHistory, { role: 'user' as const, text: trimmed }];
    setChatHistory(nextHistory);
    setChatInput('');
    setChatLoading(true);
    try {
      const res = await fetch('/api/public/clarity-chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          perspective: 'client',
          history: chatHistory.slice(-8),
          message: trimmed,
        }),
      });
      const data = (await res.json()) as { reply?: string; error?: string };
      if (!res.ok || !data.reply) {
        throw new Error(data.error || 'Could not reach AI Brief Helper.');
      }
      setChatHistory([...nextHistory, { role: 'assistant', text: data.reply }]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to send message.');
    } finally {
      setChatLoading(false);
    }
  };

  const handleSaveClientProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingProfile(true);
    setError(null);
    setNotice(null);
    try {
      await saveProfileSettings({
        fullName: clientName,
        companyName,
        location,
      });
      setNotice('Client profile saved.');
    } catch (err) {
      setError(formatFriendlySupabaseError(err));
    } finally {
      setSavingProfile(false);
    }
  };

  const handleClarifyRequestWithAi = async (includeAnswers = false) => {
    const trimmedRaw = reqRawText.trim();
    if (trimmedRaw.length < 15) {
      setError('Please describe your project request in at least 15 characters so AI can clarify it.');
      return;
    }

    setClarifyingRequest(true);
    setError(null);
    setNotice(null);
    try {
      const result = await requestClientBriefClarification({
        projectTitle: (dispatchTitle || reqProjectTitle).trim() || undefined,
        rawRequest: trimmedRaw,
        budgetHint: reqBudgetHint.trim() || undefined,
        timelineHint: reqTimelineHint.trim() || undefined,
        clientAnswers: includeAnswers ? dispatchAnswers : undefined,
      });
      setClarification(result);
      setDispatchTitle(result.suggestedTitle || reqProjectTitle.trim() || 'Client Project Request');
      if (!includeAnswers) {
        setDispatchAnswers({});
      }
      setNotice(
        includeAnswers
          ? 'AI re-clarified your project brief with your answers. Review and send to freelancers.'
          : 'AI clarified your project request! Answer any helpful questions below, then send it to freelancers.',
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to clarify project request.');
    } finally {
      setClarifyingRequest(false);
    }
  };

  const handlePublishRequestToFreelancers = async () => {
    if (!clarification) return;
    const finalTitle = (dispatchTitle || clarification.suggestedTitle || reqProjectTitle).trim();
    if (finalTitle.length < 2) {
      setError('Please provide a project title before sending to freelancers.');
      return;
    }

    setPublishingRequest(true);
    setError(null);
    setNotice(null);
    try {
      const created = await publishClarifiedClientRequest({
        clientName: clientName.trim() || profile?.fullName || clientEmail.split('@')[0] || 'Client Partner',
        clientEmail,
        companyName: companyName.trim() || undefined,
        projectTitle: finalTitle,
        rawRequest: reqRawText.trim(),
        clarifiedSummary: clarification.clarifiedSummary,
        targetCategory: clarification.targetCategory,
        budgetHint: reqBudgetHint.trim() || clarification.budgetHint || 'To be quoted',
        timelineHint: reqTimelineHint.trim() || clarification.timelineHint || 'To be confirmed',
        confirmedScope: clarification.confirmedScope,
        deliverables: clarification.deliverables,
        clarificationQuestions: clarification.clarificationQuestions,
        clientAnswers: dispatchAnswers,
        structuredAnalysis: clarification.structuredAnalysis,
      });

      setDispatchedRequests((prev) => [created, ...prev]);
      setClarification(null);
      setReqProjectTitle('');
      setReqRawText('');
      setReqBudgetHint('');
      setReqTimelineHint('');
      setDispatchTitle('');
      setDispatchAnswers({});
      setNotice(
        `"${created.projectTitle}" is now live in the Freelancers Dashboard. The first freelancer to accept will claim the project, and all others will be notified that the proposal has expired.`,
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to broadcast request to freelancers.');
    } finally {
      setPublishingRequest(false);
    }
  };

  const unreadMailCount = mails.filter((m) => m.senderRole === 'freelancer' && m.status === 'sent').length;

  return (
    <div className="min-h-screen bg-[#071321] text-white flex flex-col relative overflow-x-clip">
      {/* Ambient Glass Glows */}
      <div aria-hidden="true" className="pointer-events-none fixed inset-0 overflow-hidden">
        <div
          className="cf-ambient-drift absolute -top-24 right-1/4 w-[32rem] h-[32rem] rounded-full blur-3xl opacity-45"
          style={{
            background:
              'radial-gradient(circle, rgba(161,139,255,0.18) 0%, rgba(161,139,255,0) 70%)',
          }}
        />
        <div
          className="cf-ambient-drift absolute bottom-0 left-1/4 w-[28rem] h-[28rem] rounded-full blur-3xl opacity-40"
          style={{
            background:
              'radial-gradient(circle, rgba(66,221,242,0.15) 0%, rgba(66,221,242,0) 70%)',
          }}
        />
      </div>

      {/* Frosted Glass Client Header */}
      <header className="sticky top-0 z-30 cf-glass-header px-4 sm:px-8 h-16 flex items-center justify-between gap-4">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={onBackHome}
            className="flex items-center gap-2 text-base font-bold text-white cursor-pointer whitespace-nowrap"
          >
            <BrandMark size={24} />
            <span>ClarityFlow</span>
          </button>
          <span className="hidden sm:inline-flex items-center gap-1.5 text-xs font-mono-data text-[#A18BFF] pl-3 border-l border-white/15">
            <UserCheck className="w-3.5 h-3.5" />
            <span>CLIENT PORTAL</span>
          </span>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => void switchPortalRole('freelancer')}
            aria-label="Switch to Freelancer Mode"
            className="cf-glass-btn inline-flex items-center gap-1.5 min-h-[40px] px-2.5 sm:px-3 py-1.5 rounded-xl text-xs font-medium text-white cursor-pointer whitespace-nowrap"
          >
            <ArrowRightLeft className="w-3.5 h-3.5 text-[#42DDF2] shrink-0" />
            <span className="sm:hidden">Freelancer</span>
            <span className="hidden sm:inline">Freelancer Mode</span>
          </button>
          <button
            type="button"
            onClick={onBackHome}
            aria-label="Back to Home"
            className="cf-glass-btn inline-flex items-center gap-1.5 min-h-[40px] px-2.5 sm:px-3 py-1.5 rounded-xl text-xs font-medium text-[#AAB9CC] hover:text-white cursor-pointer"
          >
            <Home className="w-3.5 h-3.5 shrink-0" />
            <span className="sr-only sm:not-sr-only">Home</span>
          </button>
          <button
            type="button"
            onClick={() => void logout()}
            aria-label="Sign out"
            className="cf-glass-btn inline-flex items-center gap-1.5 min-h-[40px] px-2.5 sm:px-3 py-1.5 rounded-xl text-xs font-medium text-[#AAB9CC] hover:text-rose-300 cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5 shrink-0" />
            <span className="sr-only sm:not-sr-only">Sign out</span>
          </button>
        </div>
      </header>

      <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-8 py-8 space-y-6 relative z-10">
        {/* Welcome Banner */}
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.38 }}
          className="cf-card cf-gloss-sheen rounded-2xl p-6 flex flex-col md:flex-row md:items-center justify-between gap-4"
        >
          <div className="space-y-1">
            <div className="text-xs font-mono-data text-[#A18BFF]">
              SIGNED IN AS CLIENT · {clientEmail}
            </div>
            <h1 className="text-xl sm:text-2xl font-bold text-white">
              Welcome, {clientName || profile?.fullName || 'Client Partner'}
            </h1>
            <p className="text-sm text-[#AAB9CC]">
              Review briefs shared with your verified email, answer open questions, and message your
              freelancer directly.
            </p>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <div className="cf-card-secondary rounded-xl px-4 py-2.5 text-center">
              <div className="text-[11px] text-[#AAB9CC]">Dispatched</div>
              <div className="font-mono-data text-lg font-bold text-[#A18BFF]">
                {dispatchedRequests.length}
              </div>
            </div>
            <div className="cf-card-secondary rounded-xl px-4 py-2.5 text-center">
              <div className="text-[11px] text-[#AAB9CC]">Shared Briefs</div>
              <div className="font-mono-data text-lg font-bold text-white">
                {sharedBriefs.length}
              </div>
            </div>
            <div className="cf-card-secondary rounded-xl px-4 py-2.5 text-center">
              <div className="text-[11px] text-[#AAB9CC]">Unread Mails</div>
              <div className="font-mono-data text-lg font-bold text-[#42DDF2]">
                {unreadMailCount}
              </div>
            </div>
          </div>
        </motion.div>

        {/* Client Navigation Tabs */}
        <div
          role="tablist"
          aria-label="Client portal sections"
          className="flex items-center gap-2 overflow-x-auto pb-1"
        >
          {(
            [
              ['send-request', `Send Request to AI (${dispatchedRequests.length})`, Send],
              ['briefs', `Shared Briefs (${sharedBriefs.length})`, FileCheck2],
              ['mail', `Mail Inbox & Reply (${mails.length})`, Mail],
              ['ai-helper', 'AI Brief Clarifier Chat', Sparkles],
              ['profile', 'Client Profile', UserCheck],
            ] as [ClientTab, string, React.ComponentType<{ className?: string }>][]
          ).map(([id, label, Icon]) => {
            const active = tab === id;
            return (
              <button
                key={id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setTab(id)}
                className={`inline-flex items-center gap-2 min-h-[40px] px-4 py-2.5 rounded-xl text-xs font-semibold whitespace-nowrap transition-all cursor-pointer ${
                  active
                    ? 'bg-[#A18BFF]/20 text-white border border-[#A18BFF]/50 shadow-[inset_0_1px_0_rgba(255,255,255,0.2)]'
                    : 'cf-glass-btn text-[#AAB9CC] hover:text-white'
                }`}
              >
                <Icon className={`w-3.5 h-3.5 ${active ? 'text-[#A18BFF]' : 'text-[#42DDF2]'}`} />
                <span>{label}</span>
              </button>
            );
          })}
        </div>

        {authNotice && (
          <div
            role="status"
            aria-live="polite"
            className="rounded-xl bg-[#42DDF2]/10 border border-[#42DDF2]/30 px-4 py-3 text-xs text-[#42DDF2] flex items-center justify-between gap-3"
          >
            <div className="flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>{authNotice}</span>
            </div>
            <button
              type="button"
              onClick={clearAuthNotice}
              aria-label="Dismiss notification"
              className="text-[#AAB9CC] hover:text-white cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}
        {(error || (tab === 'send-request' && marketplaceError)) && (
          <div
            role="alert"
            className="rounded-xl bg-rose-500/10 border border-rose-500/30 px-4 py-3 text-xs text-rose-300"
          >
            {error || marketplaceError}
          </div>
        )}
        {notice && (
          <div
            role="status"
            aria-live="polite"
            className="rounded-xl bg-[#42DDF2]/10 border border-[#42DDF2]/30 px-4 py-3 text-xs text-[#42DDF2] flex items-center gap-2"
          >
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{notice}</span>
          </div>
        )}

        <AnimatePresence mode="wait">
          {tab === 'send-request' && (
            <motion.div
              key="send-request"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.25 }}
              className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start"
            >
              {/* Left: Client -> AI Clarification -> Send to Freelancers */}
              <div className="lg:col-span-7 space-y-5">
                <div className="cf-card cf-gloss-sheen rounded-2xl p-6 space-y-4">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <h2 className="text-base font-bold text-white flex items-center gap-2">
                        <Sparkles className="w-4 h-4 text-[#A18BFF]" />
                        <span>Describe Project to AI &amp; Dispatch to Freelancers</span>
                      </h2>
                      <p className="text-xs text-[#AAB9CC] mt-1">
                        Write your rough idea below. ClarityFlow AI structures the requirements,
                        highlights missing details, and broadcasts your clarified brief to all
                        available freelancers. Once one freelancer accepts, the proposal closes for
                        everyone else.
                      </p>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label htmlFor="cp-project-title" className="block text-xs text-[#AAB9CC] mb-1">
                        Project Title (optional — AI can generate)
                      </label>
                      <input
                        id="cp-project-title"
                        type="text"
                        maxLength={160}
                        value={reqProjectTitle}
                        onChange={(e) => setReqProjectTitle(e.target.value)}
                        placeholder="e.g. SaaS Booking & Client Billing Portal"
                        className="cf-glass-input w-full rounded-xl px-3.5 py-2 text-sm text-white"
                      />
                    </div>
                    <div>
                      <label htmlFor="cp-company" className="block text-xs text-[#AAB9CC] mb-1">
                        Company / Brand (optional)
                      </label>
                      <input
                        id="cp-company"
                        type="text"
                        maxLength={120}
                        value={companyName}
                        onChange={(e) => setCompanyName(e.target.value)}
                        placeholder="Acme Studio"
                        className="cf-glass-input w-full rounded-xl px-3.5 py-2 text-sm text-white"
                      />
                    </div>
                    <div>
                      <label htmlFor="cp-budget" className="block text-xs text-[#AAB9CC] mb-1">
                        Estimated Budget (optional)
                      </label>
                      <input
                        id="cp-budget"
                        type="text"
                        maxLength={120}
                        value={reqBudgetHint}
                        onChange={(e) => setReqBudgetHint(e.target.value)}
                        placeholder="e.g. $3,500 – $5,000"
                        className="cf-glass-input w-full rounded-xl px-3.5 py-2 text-sm text-white"
                      />
                    </div>
                    <div>
                      <label htmlFor="cp-timeline" className="block text-xs text-[#AAB9CC] mb-1">
                        Target Timeline (optional)
                      </label>
                      <input
                        id="cp-timeline"
                        type="text"
                        maxLength={120}
                        value={reqTimelineHint}
                        onChange={(e) => setReqTimelineHint(e.target.value)}
                        placeholder="e.g. 4 weeks"
                        className="cf-glass-input w-full rounded-xl px-3.5 py-2 text-sm text-white"
                      />
                    </div>
                  </div>

                  <div>
                    <label htmlFor="cp-raw-request" className="block text-xs text-[#AAB9CC] mb-1">
                      Your Raw Project Request *
                    </label>
                    <textarea
                      id="cp-raw-request"
                      rows={5}
                      maxLength={25000}
                      value={reqRawText}
                      onChange={(e) => setReqRawText(e.target.value)}
                      placeholder="Explain what you need built, your users, key features, integrations, and any timeline or design preferences..."
                      className="cf-glass-input w-full rounded-xl px-3.5 py-2.5 text-sm text-white placeholder:text-slate-400"
                    />
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <span className="text-[11px] text-[#AAB9CC]">
                      Sending as {clientName || profile?.fullName || clientEmail} ({clientEmail})
                    </span>
                    <button
                      type="button"
                      onClick={() => void handleClarifyRequestWithAi(false)}
                      disabled={clarifyingRequest || reqRawText.trim().length < 15}
                      className="cf-cyan-btn inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-xs font-semibold cursor-pointer disabled:opacity-50"
                    >
                      {clarifyingRequest ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <Sparkles className="w-4 h-4" />
                      )}
                      <span>
                        {clarifyingRequest
                          ? 'Clarifying with AI...'
                          : clarification
                            ? 'Re-Analyze Raw Request'
                            : 'Analyze & Clarify with AI'}
                      </span>
                    </button>
                  </div>
                </div>

                {/* Step 2: AI Clarified Preview + Client Answers + Broadcast CTA */}
                {clarification && (
                  <div className="cf-card rounded-2xl p-6 space-y-5 border border-[#42DDF2]/35">
                    <div className="flex flex-wrap items-start justify-between gap-3 pb-4 border-b border-white/10">
                      <div className="space-y-1 flex-1 min-w-[220px]">
                        <label
                          htmlFor="cp-dispatch-title"
                          className="block text-[11px] font-mono-data text-[#42DDF2]"
                        >
                          AI CLARIFIED BRIEF PREVIEW · {clarification.targetCategory.toUpperCase()}
                        </label>
                        <input
                          id="cp-dispatch-title"
                          type="text"
                          maxLength={160}
                          value={dispatchTitle}
                          onChange={(e) => setDispatchTitle(e.target.value)}
                          className="cf-glass-input w-full rounded-xl px-3 py-1.5 text-base font-bold text-white mt-1"
                        />
                      </div>
                      <div className="text-xs text-[#AAB9CC] font-mono-data text-right space-y-0.5">
                        <div>Budget: {reqBudgetHint.trim() || clarification.budgetHint}</div>
                        <div>Timeline: {reqTimelineHint.trim() || clarification.timelineHint}</div>
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      <h3 className="text-xs font-semibold uppercase tracking-wider text-[#AAB9CC]">
                        Clarified Executive Summary
                      </h3>
                      <p className="text-sm text-slate-200 leading-relaxed whitespace-pre-wrap">
                        {clarification.clarifiedSummary}
                      </p>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div className="space-y-2">
                        <h4 className="text-xs font-semibold text-white">Confirmed Scope</h4>
                        {clarification.confirmedScope.length === 0 ? (
                          <p className="text-xs text-[#AAB9CC]">
                            Scope items will be finalized with the freelancer.
                          </p>
                        ) : (
                          <ul className="space-y-1.5">
                            {clarification.confirmedScope.map((item, idx) => (
                              <li
                                key={idx}
                                className="cf-card-secondary rounded-lg px-3 py-2 text-xs text-slate-200 flex items-start gap-2"
                              >
                                <CheckCircle2 className="w-3.5 h-3.5 text-[#42DDF2] shrink-0 mt-0.5" />
                                <span>{item}</span>
                              </li>
                            ))}
                          </ul>
                        )}
                      </div>

                      <div className="space-y-2">
                        <h4 className="text-xs font-semibold text-white">Expected Deliverables</h4>
                        {clarification.deliverables.length === 0 ? (
                          <p className="text-xs text-[#AAB9CC]">
                            Deliverables will be confirmed after freelancer review.
                          </p>
                        ) : (
                          <ul className="space-y-1.5">
                            {clarification.deliverables.map((deliv, idx) => (
                              <li
                                key={idx}
                                className="cf-card-secondary rounded-lg px-3 py-2 text-xs text-slate-200"
                              >
                                {deliv}
                              </li>
                            ))}
                          </ul>
                        )}
                      </div>
                    </div>

                    {clarification.clarificationQuestions.length > 0 && (
                      <div className="space-y-2.5 pt-2 border-t border-white/10">
                        <div className="flex items-center justify-between gap-2">
                          <h4 className="text-xs font-semibold text-white">
                            AI Clarification Questions (Optional — Answer before sending)
                          </h4>
                          <button
                            type="button"
                            onClick={() => void handleClarifyRequestWithAi(true)}
                            disabled={clarifyingRequest}
                            className="text-xs font-semibold text-[#A18BFF] hover:underline inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                          >
                            <RefreshCw className="w-3 h-3" />
                            <span>Update Brief with Answers</span>
                          </button>
                        </div>

                        <div className="space-y-2.5">
                          {clarification.clarificationQuestions.map((q) => (
                            <div
                              key={q.id}
                              className="cf-card-secondary rounded-xl p-3.5 space-y-2 text-xs"
                            >
                              <div className="flex items-center justify-between gap-2">
                                <label htmlFor={`cp-dispatch-q-${q.id}`} className="font-medium text-white">
                                  {q.questionText}
                                </label>
                                <StatusTag
                                  label={q.priority}
                                  tone={q.priority === 'HIGH' ? 'rose' : 'cyan'}
                                />
                              </div>
                              <input
                                id={`cp-dispatch-q-${q.id}`}
                                type="text"
                                maxLength={1000}
                                value={dispatchAnswers[q.id] || ''}
                                onChange={(e) =>
                                  setDispatchAnswers((prev) => ({ ...prev, [q.id]: e.target.value }))
                                }
                                placeholder="Add your answer so freelancers get complete clarity..."
                                className="cf-glass-input w-full rounded-lg px-3 py-1.5 text-xs text-white placeholder:text-slate-400"
                              />
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    <div className="flex flex-wrap items-center justify-end gap-3 pt-2 border-t border-white/10">
                      <button
                        type="button"
                        onClick={() => void handlePublishRequestToFreelancers()}
                        disabled={publishingRequest}
                        className="cf-cyan-btn inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-xs font-semibold cursor-pointer disabled:opacity-60"
                      >
                        {publishingRequest ? (
                          <Loader2 className="w-4 h-4 animate-spin" />
                        ) : (
                          <Send className="w-4 h-4" />
                        )}
                        <span>
                          {publishingRequest
                            ? 'Sending to Freelancers...'
                            : 'Send Clarified Request to Freelancers'}
                        </span>
                      </button>
                    </div>
                  </div>
                )}
              </div>

              {/* Right: Live Request Dispatch Status */}
              <div className="lg:col-span-5 cf-card rounded-2xl p-6 space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <h3 className="text-base font-semibold text-white">
                      Your Sent Requests ({dispatchedRequests.length})
                    </h3>
                    <p className="text-xs text-[#AAB9CC]">
                      Live freelancer claim status updates automatically.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => void loadClientData(true)}
                    className="cf-glass-btn p-2 rounded-lg text-[#AAB9CC] hover:text-white cursor-pointer"
                    title="Refresh status"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                  </button>
                </div>

                {dispatchedRequests.length === 0 ? (
                  <div className="cf-card-secondary rounded-xl p-6 text-center space-y-2 text-xs text-[#AAB9CC]">
                    <Clock className="w-7 h-7 text-[#A18BFF] mx-auto" />
                    <p>
                      You haven&apos;t sent a clarified project request yet. Enter your idea on the
                      left, let AI structure it, and broadcast it to freelancers.
                    </p>
                  </div>
                ) : (
                  <div className="space-y-3 max-h-[42rem] overflow-y-auto pr-1">
                    {dispatchedRequests.map((req) => {
                      const accepted = req.status === 'accepted';
                      return (
                        <div
                          key={req.requestId}
                          className={`cf-card-secondary rounded-xl p-4 space-y-2.5 text-xs ${
                            accepted ? 'border border-emerald-400/35' : ''
                          }`}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <span className="text-sm font-semibold text-white leading-snug">
                              {req.projectTitle}
                            </span>
                            <StatusTag
                              label={accepted ? 'ACCEPTED' : 'OPEN'}
                              tone={accepted ? 'emerald' : 'cyan'}
                            />
                          </div>

                          <div className="text-[11px] text-[#AAB9CC] font-mono-data">
                            {req.targetCategory} · {req.budgetHint} · {req.timelineHint}
                          </div>

                          <p className="text-slate-200 leading-relaxed line-clamp-3">
                            {req.clarifiedSummary}
                          </p>

                          {accepted ? (
                            <div className="rounded-lg bg-emerald-500/10 border border-emerald-400/30 px-3 py-2 text-emerald-200 space-y-0.5">
                              <div className="font-semibold flex items-center gap-1.5">
                                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-300 shrink-0" />
                                <span>Accepted by {req.acceptedByName}</span>
                              </div>
                              <div className="text-[11px] text-emerald-300/85">
                                Proposal locked on {formatSupabaseDate(req.acceptedAt)}. All other
                                freelancers were notified that this proposal expired.
                              </div>
                            </div>
                          ) : (
                            <div className="text-[11px] text-[#42DDF2] flex items-center gap-1.5">
                              <Clock className="w-3.5 h-3.5" />
                              <span>Live in Freelancer Dashboards — waiting for first acceptance</span>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </motion.div>
          )}

          {tab === 'briefs' && (
            <motion.div
              key="briefs"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.25 }}
              className="space-y-6"
            >
              {loading ? (
                <div className="cf-card rounded-2xl p-10 flex items-center justify-center gap-3 text-sm text-[#AAB9CC]">
                  <Loader2 className="w-5 h-5 animate-spin text-[#42DDF2]" />
                  <span>Loading shared briefs for {clientEmail}...</span>
                </div>
              ) : sharedBriefs.length === 0 || !activeBrief ? (
                <div className="cf-card rounded-2xl p-10 text-center space-y-3">
                  <FileCheck2 className="w-9 h-9 text-[#A18BFF] mx-auto" />
                  <h2 className="text-base font-semibold text-white">
                    No project briefs shared with {clientEmail} yet
                  </h2>
                  <p className="text-sm text-[#AAB9CC] max-w-lg mx-auto">
                    Send a new project request to ClarityFlow AI to broadcast it to freelancers, or
                    once a freelancer accepts your request, your shared scope brief will appear here.
                  </p>
                  <button
                    type="button"
                    onClick={() => setTab('send-request')}
                    className="cf-cyan-btn px-4 py-2 rounded-xl text-xs font-semibold cursor-pointer"
                  >
                    Send Project Request to AI
                  </button>
                </div>
              ) : (
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
                  {/* Brief List */}
                  <div className="lg:col-span-4 space-y-3">
                    {sharedBriefs.map((sb) => (
                      <button
                        key={sb.shareId}
                        type="button"
                        onClick={() => setSelectedShareId(sb.shareId)}
                        className={`w-full cf-card cf-glass-interactive rounded-2xl p-4 text-left cursor-pointer space-y-2 ${
                          sb.shareId === activeBrief.shareId ? 'border-[#A18BFF]/55' : ''
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-sm font-semibold text-white truncate">
                            {sb.projectName}
                          </span>
                          <StatusTag
                            label={sb.status.toUpperCase()}
                            tone={
                              sb.status === 'approved'
                                ? 'emerald'
                                : sb.status === 'change_requested'
                                  ? 'amber'
                                  : 'cyan'
                            }
                          />
                        </div>
                        <div className="text-xs text-[#AAB9CC]">
                          Freelancer: <span className="text-white">{sb.freelancerName}</span>
                        </div>
                        <div className="text-[11px] text-[#AAB9CC]">
                          Updated {formatSupabaseDate(sb.updatedAt)}
                        </div>
                      </button>
                    ))}
                  </div>

                  {/* Active Shared Brief Detail & Interactive Clarification Form */}
                  <div className="lg:col-span-8 space-y-5">
                    <div className="cf-card rounded-2xl p-6 space-y-5">
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-white/10">
                        <div>
                          <h2 className="text-lg font-bold text-white">{activeBrief.projectName}</h2>
                          <div className="flex flex-wrap items-center gap-2 text-xs text-[#AAB9CC] mt-1">
                            <span className="inline-flex items-center gap-1 text-white font-medium">
                              <BadgeCheck className="w-3.5 h-3.5 text-[#42DDF2]" />
                              {activeBrief.freelancerName}
                            </span>
                            {activeBrief.freelancerHeadline && (
                              <span>· {activeBrief.freelancerHeadline}</span>
                            )}
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={() => {
                            setReplyShareId(activeBrief.shareId);
                            setReplySubject(`Re: ${activeBrief.projectName}`);
                            setTab('mail');
                          }}
                          className="cf-glass-btn inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold text-white cursor-pointer self-start"
                        >
                          <Mail className="w-3.5 h-3.5 text-[#42DDF2]" />
                          <span>Message Freelancer</span>
                        </button>
                      </div>

                      <div className="space-y-2">
                        <h3 className="text-sm font-semibold text-white">Overview</h3>
                        <p className="text-sm text-[#AAB9CC] leading-relaxed whitespace-pre-wrap">
                          {activeBrief.overviewSummary}
                        </p>
                      </div>

                      {activeBrief.confirmedScope.length > 0 && (
                        <div className="space-y-2">
                          <h3 className="text-sm font-semibold text-white">Confirmed Scope</h3>
                          <ul className="space-y-2">
                            {activeBrief.confirmedScope.map((item, idx) => (
                              <li
                                key={idx}
                                className="cf-card-secondary rounded-xl px-3.5 py-2.5 text-xs text-slate-200 flex items-start gap-2"
                              >
                                <CheckCircle2 className="w-3.5 h-3.5 text-[#42DDF2] shrink-0 mt-0.5" />
                                <span>{item}</span>
                              </li>
                            ))}
                          </ul>
                        </div>
                      )}

                      {activeBrief.deliverables.length > 0 && (
                        <div className="space-y-2">
                          <h3 className="text-sm font-semibold text-white">Requested Deliverables</h3>
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                            {activeBrief.deliverables.map((d, idx) => (
                              <div
                                key={idx}
                                className="cf-card-secondary rounded-xl px-3.5 py-2.5 text-xs text-slate-200"
                              >
                                {d}
                              </div>
                            ))}
                          </div>
                        </div>
                      )}

                      {activeBrief.proposalSummary && (
                        <div className="cf-card-secondary rounded-xl p-4 space-y-2 border border-[#42DDF2]/25">
                          <div className="text-xs font-semibold text-[#42DDF2]">
                            Commercial Summary ({activeBrief.proposalSummary.title})
                          </div>
                          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs">
                            <div>
                              <span className="text-[#AAB9CC]">Price: </span>
                              <span className="text-white font-medium">
                                {activeBrief.proposalSummary.price || 'TBD'}
                              </span>
                            </div>
                            <div>
                              <span className="text-[#AAB9CC]">Timeline: </span>
                              <span className="text-white font-medium">
                                {activeBrief.proposalSummary.timeline || 'TBD'}
                              </span>
                            </div>
                            <div>
                              <span className="text-[#AAB9CC]">Payment: </span>
                              <span className="text-white font-medium">
                                {activeBrief.proposalSummary.paymentTerms || 'TBD'}
                              </span>
                            </div>
                          </div>
                        </div>
                      )}
                    </div>

                    {/* Interactive Clarification Answers & Sign-Off */}
                    <div className="cf-card rounded-2xl p-6 space-y-4">
                      <h3 className="text-base font-semibold text-white">
                        Answer Clarification Questions &amp; Respond
                      </h3>

                      {activeBrief.clarificationQuestions.length === 0 ? (
                        <p className="text-xs text-[#AAB9CC]">
                          No open clarification questions attached to this snapshot.
                        </p>
                      ) : (
                        <div className="space-y-3">
                          {activeBrief.clarificationQuestions.map((q) => (
                            <div
                              key={q.id}
                              className="cf-card-secondary rounded-xl p-4 space-y-2 text-xs"
                            >
                              <div className="flex items-center justify-between gap-2">
                                <label htmlFor={`cp-brief-q-${q.id}`} className="font-semibold text-white">
                                  {q.questionText}
                                </label>
                                <StatusTag
                                  label={q.priority}
                                  tone={q.priority === 'HIGH' ? 'rose' : 'cyan'}
                                />
                              </div>
                              <input
                                id={`cp-brief-q-${q.id}`}
                                type="text"
                                maxLength={1000}
                                value={answerMap[q.id] || ''}
                                onChange={(e) =>
                                  setAnswerMap((prev) => ({ ...prev, [q.id]: e.target.value }))
                                }
                                placeholder="Type your confirmation or answer for the freelancer..."
                                className="cf-glass-input w-full rounded-lg px-3 py-2 text-xs text-white placeholder:text-slate-400"
                              />
                            </div>
                          ))}
                        </div>
                      )}

                      <div>
                        <label htmlFor="cp-brief-feedback" className="block text-xs text-[#AAB9CC] mb-1.5">
                          Additional Client Notes or Requested Adjustments
                        </label>
                        <textarea
                          id="cp-brief-feedback"
                          rows={3}
                          maxLength={4000}
                          value={feedbackText}
                          onChange={(e) => setFeedbackText(e.target.value)}
                          placeholder="Share any timeline updates, revisions, or additional context..."
                          className="cf-glass-input w-full rounded-xl px-3.5 py-2.5 text-sm text-white placeholder:text-slate-400"
                        />
                      </div>

                      <div className="flex flex-wrap items-center gap-3 pt-1">
                        <button
                          type="button"
                          onClick={() => void handleBriefDecision('clarified')}
                          disabled={submittingBrief}
                          className="cf-cyan-btn inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-semibold cursor-pointer disabled:opacity-60"
                        >
                          {submittingBrief && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                          <span>Save Clarification Answers</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => void handleBriefDecision('approved')}
                          disabled={submittingBrief}
                          className="cf-glass-btn inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl text-xs font-semibold text-emerald-300 cursor-pointer disabled:opacity-60"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>Approve Brief &amp; Scope</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => void handleBriefDecision('change_requested')}
                          disabled={submittingBrief}
                          className="cf-glass-btn inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl text-xs font-semibold text-amber-300 cursor-pointer disabled:opacity-60"
                        >
                          <Download className="w-3.5 h-3.5" />
                          <span>Request Scope Change</span>
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              )}
            </motion.div>
          )}

          {tab === 'mail' && (
            <motion.div
              key="mail"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.25 }}
              className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start"
            >
              {/* Client Inbox */}
              <div className="lg:col-span-6 cf-card rounded-2xl p-6 space-y-4">
                <h2 className="text-base font-semibold text-white">
                  Received Mails &amp; Thread ({mails.length})
                </h2>

                {mails.length === 0 ? (
                  <div className="cf-card-secondary rounded-xl p-8 text-center text-xs text-[#AAB9CC]">
                    No project emails yet for {clientEmail}.
                  </div>
                ) : (
                  <div className="space-y-3 max-h-[34rem] overflow-y-auto pr-1">
                    {mails.map((m) => {
                      const isClientMsg = m.senderRole === 'client';
                      return (
                        <div
                          key={m.mailId}
                          className="cf-card-secondary rounded-xl p-4 space-y-2 text-xs"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <StatusTag
                              label={isClientMsg ? 'YOUR REPLY' : `FROM ${m.senderName.toUpperCase()}`}
                              tone={isClientMsg ? 'purple' : 'cyan'}
                            />
                            <span className="text-[11px] text-[#AAB9CC]">
                              {formatSupabaseDate(m.createdAt)}
                            </span>
                          </div>
                          <div className="text-sm font-semibold text-white">{m.subject}</div>
                          <p className="text-slate-200 whitespace-pre-wrap leading-relaxed">
                            {m.body}
                          </p>
                          {!isClientMsg && m.status !== 'read' && (
                            <button
                              type="button"
                              onClick={async () => {
                                await markMailDispatchRead(m.mailId);
                                await loadClientData();
                              }}
                              className="text-[11px] font-semibold text-[#42DDF2] hover:underline cursor-pointer"
                            >
                              Mark as read
                            </button>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Client Reply Composer */}
              <form
                onSubmit={handleSendClientReply}
                className="lg:col-span-6 cf-card cf-gloss-sheen rounded-2xl p-6 space-y-4"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="text-base font-semibold text-white">Reply to Freelancer</h2>
                  {sharedBriefs.length > 0 && (
                    <button
                      type="button"
                      onClick={() => void handleDraftReplyWithAi()}
                      disabled={draftingReply}
                      className="cf-glass-btn inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold text-[#A18BFF] cursor-pointer"
                    >
                      {draftingReply ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Sparkles className="w-3.5 h-3.5" />
                      )}
                      <span>Polish Reply with AI</span>
                    </button>
                  )}
                </div>

                {sharedBriefs.length === 0 ? (
                  <p className="text-xs text-[#AAB9CC]">
                    Once a freelancer shares a brief with your verified email ({clientEmail}), you
                    can send structured replies directly from this composer.
                  </p>
                ) : (
                  <>
                    <div>
                      <label htmlFor="cp-reply-share" className="block text-xs text-[#AAB9CC] mb-1">
                        Project Thread
                      </label>
                      <select
                        id="cp-reply-share"
                        value={replyShareId || sharedBriefs[0]?.shareId || ''}
                        onChange={(e) => setReplyShareId(e.target.value)}
                        className="cf-glass-input w-full rounded-xl px-3.5 py-2 text-xs text-white"
                      >
                        {sharedBriefs.map((sb) => (
                          <option key={sb.shareId} value={sb.shareId}>
                            {sb.projectName} — {sb.freelancerName}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label htmlFor="cp-reply-subject" className="block text-xs text-[#AAB9CC] mb-1">
                        Subject *
                      </label>
                      <input
                        id="cp-reply-subject"
                        type="text"
                        required
                        maxLength={200}
                        value={replySubject}
                        onChange={(e) => setReplySubject(e.target.value)}
                        placeholder="Clarification answers & next steps"
                        className="cf-glass-input w-full rounded-xl px-3.5 py-2 text-sm text-white"
                      />
                    </div>

                    <div>
                      <label htmlFor="cp-reply-body" className="block text-xs text-[#AAB9CC] mb-1">
                        Message *
                      </label>
                      <textarea
                        id="cp-reply-body"
                        rows={7}
                        required
                        maxLength={8000}
                        value={replyBody}
                        onChange={(e) => setReplyBody(e.target.value)}
                        placeholder="Write your answers, scope sign-off, or questions for your freelancer..."
                        className="cf-glass-input w-full rounded-xl px-3.5 py-2.5 text-sm text-white placeholder:text-slate-400"
                      />
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <a
                        href={`mailto:${encodeURIComponent(clientEmail)}?subject=${encodeURIComponent(
                          replySubject,
                        )}&body=${encodeURIComponent(replyBody)}`}
                        className="cf-glass-btn inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs text-white"
                      >
                        <ExternalLink className="w-3.5 h-3.5 text-[#A18BFF]" />
                        <span>Open Mail App</span>
                      </a>

                      <button
                        type="submit"
                        disabled={sendingReply}
                        className="cf-cyan-btn inline-flex items-center gap-2 px-5 py-2 rounded-xl text-xs font-semibold cursor-pointer disabled:opacity-60"
                      >
                        {sendingReply ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <Send className="w-3.5 h-3.5" />
                        )}
                        <span>Send Reply to Freelancer</span>
                      </button>
                    </div>
                  </>
                )}
              </form>
            </motion.div>
          )}

          {tab === 'ai-helper' && (
            <motion.div
              key="ai-helper"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.25 }}
              className="cf-card rounded-2xl p-6 space-y-4"
            >
              <div className="flex items-center gap-2">
                <MessageSquareText className="w-5 h-5 text-[#A18BFF]" />
                <div>
                  <h2 className="text-base font-semibold text-white">
                    AI Client Brief Clarifier
                  </h2>
                  <p className="text-xs text-[#AAB9CC]">
                    Test rough feature ideas or change requests here to structure clear requirements
                    before sending to your freelancer.
                  </p>
                </div>
              </div>

              <div className="space-y-3 max-h-[24rem] overflow-y-auto pr-1">
                {chatHistory.map((m, idx) => (
                  <div
                    key={idx}
                    className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}
                  >
                    <div
                      className={`max-w-[85%] rounded-2xl px-4 py-3 text-xs sm:text-sm leading-relaxed whitespace-pre-wrap ${
                        m.role === 'user'
                          ? 'bg-[#A18BFF]/18 border border-[#A18BFF]/40 text-white'
                          : 'cf-card-secondary text-slate-200'
                      }`}
                    >
                      {m.text}
                    </div>
                  </div>
                ))}
                {chatLoading && (
                  <div className="flex items-center gap-2 text-xs text-[#42DDF2]">
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Structuring clarification questions...</span>
                  </div>
                )}
              </div>

              <form onSubmit={handleAiChatSend} className="flex gap-2.5 pt-2">
                <input
                  type="text"
                  maxLength={1200}
                  value={chatInput}
                  onChange={(e) => setChatInput(e.target.value)}
                  placeholder="Describe what you want added or changed (e.g. 'We might need Stripe billing later')..."
                  className="cf-glass-input flex-1 rounded-xl px-4 py-2.5 text-sm text-white placeholder:text-slate-400"
                />
                <button
                  type="submit"
                  disabled={chatLoading || chatInput.trim().length < 2}
                  className="cf-cyan-btn px-5 py-2.5 rounded-xl text-xs font-semibold cursor-pointer disabled:opacity-50"
                >
                  Ask ClarityFlow
                </button>
              </form>
            </motion.div>
          )}

          {tab === 'profile' && (
            <motion.form
              key="profile"
              onSubmit={handleSaveClientProfile}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.25 }}
              className="cf-card rounded-2xl p-6 max-w-2xl space-y-4"
            >
              <h2 className="text-base font-semibold text-white">Client Account Profile</h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="cp-profile-name" className="block text-xs text-[#AAB9CC] mb-1">
                    Your Name *
                  </label>
                  <input
                    id="cp-profile-name"
                    type="text"
                    required
                    maxLength={120}
                    value={clientName}
                    onChange={(e) => setClientName(e.target.value)}
                    className="cf-glass-input w-full rounded-xl px-3.5 py-2 text-sm text-white"
                  />
                </div>
                <div>
                  <label htmlFor="cp-profile-email" className="block text-xs text-[#AAB9CC] mb-1">
                    Verified Email
                  </label>
                  <input
                    id="cp-profile-email"
                    type="email"
                    disabled
                    value={clientEmail}
                    className="w-full rounded-xl bg-[#071321]/60 border border-white/10 px-3.5 py-2 text-sm text-[#AAB9CC]"
                  />
                </div>
                <div>
                  <label htmlFor="cp-profile-company" className="block text-xs text-[#AAB9CC] mb-1">
                    Company / Organization
                  </label>
                  <input
                    id="cp-profile-company"
                    type="text"
                    maxLength={120}
                    value={companyName}
                    onChange={(e) => setCompanyName(e.target.value)}
                    placeholder="Acme Corp"
                    className="cf-glass-input w-full rounded-xl px-3.5 py-2 text-sm text-white"
                  />
                </div>
                <div>
                  <label htmlFor="cp-profile-location" className="block text-xs text-[#AAB9CC] mb-1">
                    Timezone / Location
                  </label>
                  <input
                    id="cp-profile-location"
                    type="text"
                    maxLength={120}
                    value={location}
                    onChange={(e) => setLocation(e.target.value)}
                    placeholder="New York, EST"
                    className="cf-glass-input w-full rounded-xl px-3.5 py-2 text-sm text-white"
                  />
                </div>
              </div>
              <div className="flex items-center justify-between pt-2">
                <button
                  type="button"
                  onClick={() => void switchPortalRole('freelancer')}
                  className="cf-glass-btn px-4 py-2 rounded-xl text-xs font-medium text-white cursor-pointer"
                >
                  Switch to Freelancer Workspace
                </button>
                <button
                  type="submit"
                  disabled={savingProfile}
                  className="cf-cyan-btn px-5 py-2 rounded-xl text-xs font-semibold cursor-pointer disabled:opacity-60"
                >
                  {savingProfile ? 'Saving...' : 'Save Client Profile'}
                </button>
              </div>
            </motion.form>
          )}
        </AnimatePresence>
      </main>
    </div>
  );
}
