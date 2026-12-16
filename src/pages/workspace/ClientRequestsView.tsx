import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Bell,
  CheckCircle2,
  Clock,
  FileCheck2,
  Inbox,
  Loader2,
  RefreshCw,
  Search,
  ShieldAlert,
  Sparkles,
  UserCheck,
} from 'lucide-react';
import { StatusTag } from '../../components/StatusTag';
import {
  acceptDispatchedClientRequest,
  markAllNotificationsAsRead,
  markNotificationAsRead,
} from '../../lib/aiClient';
import {
  createAnalysis,
  createProject,
  formatSupabaseDate,
  shareBriefToClientPortal,
} from '../../lib/supabaseService';
import type {
  ClientRequestDispatch,
  FreelancerNotification,
  UserProfile,
} from '../../shared/types';

type RequestFilter = 'all' | 'open' | 'expired' | 'mine';

interface ClientRequestsViewProps {
  ownerUid: string;
  profile: UserProfile | null;
  freelancerName: string;
  requests: ClientRequestDispatch[];
  notifications: FreelancerNotification[];
  marketplaceError?: string | null;
  onRefreshAll: () => Promise<void>;
  onRefreshFeedOnly: () => Promise<void>;
  onOpenProject: (projectId: string) => void;
}

export function ClientRequestsView({
  ownerUid,
  profile,
  freelancerName,
  requests,
  notifications,
  marketplaceError,
  onRefreshAll,
  onRefreshFeedOnly,
  onOpenProject,
}: ClientRequestsViewProps) {
  const [filter, setFilter] = useState<RequestFilter>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedRequestId, setSelectedRequestId] = useState<string>('');
  const [acceptingId, setAcceptingId] = useState<string | null>(null);
  const [createdProjectMap, setCreatedProjectMap] = useState<Record<string, string>>({});
  const [showAllNotifications, setShowAllNotifications] = useState(false);
  const [bannerMessage, setBannerMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const unreadNotifications = useMemo(
    () => notifications.filter((n) => !n.read),
    [notifications],
  );
  const expiredUnreadNotifications = useMemo(
    () => unreadNotifications.filter((n) => n.type === 'proposal_expired'),
    [unreadNotifications],
  );

  const counts = useMemo(() => {
    const open = requests.filter((r) => r.status === 'open').length;
    const mine = requests.filter(
      (r) => r.status === 'accepted' && r.acceptedByUid === ownerUid,
    ).length;
    const expired = requests.filter(
      (r) => r.status === 'accepted' && r.acceptedByUid !== ownerUid,
    ).length;
    return { total: requests.length, open, mine, expired };
  }, [requests, ownerUid]);

  const filteredRequests = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return requests.filter((req) => {
      if (filter === 'open' && req.status !== 'open') return false;
      if (
        filter === 'mine' &&
        !(req.status === 'accepted' && req.acceptedByUid === ownerUid)
      ) {
        return false;
      }
      if (
        filter === 'expired' &&
        !(req.status === 'accepted' && req.acceptedByUid !== ownerUid)
      ) {
        return false;
      }

      if (!q) return true;
      return (
        req.projectTitle.toLowerCase().includes(q) ||
        req.clientName.toLowerCase().includes(q) ||
        req.targetCategory.toLowerCase().includes(q) ||
        req.clarifiedSummary.toLowerCase().includes(q)
      );
    });
  }, [requests, filter, searchQuery, ownerUid]);

  const activeRequest =
    filteredRequests.find((r) => r.requestId === selectedRequestId) ||
    filteredRequests[0] ||
    null;

  const handleMarkRead = async (notificationId: string) => {
    try {
      await markNotificationAsRead(notificationId);
      await onRefreshFeedOnly();
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Unable to mark notification as read.',
      );
    }
  };

  const handleMarkAllRead = async () => {
    try {
      await markAllNotificationsAsRead();
      await onRefreshFeedOnly();
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Unable to mark notifications as read.',
      );
    }
  };

  const handleAcceptRequest = async (req: ClientRequestDispatch) => {
    if (req.status !== 'open' || acceptingId) return;
    setAcceptingId(req.requestId);
    setErrorMessage(null);
    setBannerMessage(null);

    try {
      const outcome = await acceptDispatchedClientRequest(req.requestId, freelancerName);
      const acceptedReq = outcome.request;

      // Create the project, AI structured analysis, and linked Client Portal brief in Supabase
      const createdProject = await createProject(ownerUid, {
        projectName: acceptedReq.projectTitle,
        clientName: acceptedReq.clientName,
        clientEmail: acceptedReq.clientEmail,
        projectDescription: acceptedReq.clarifiedSummary || acceptedReq.rawRequest,
        projectStatus: 'clarifying',
      });

      const answerNotes = acceptedReq.clarificationQuestions
        .map((q) => {
          const ans = acceptedReq.clientAnswers[q.id];
          return ans ? `Q: ${q.questionText}\nClient Answer: ${ans}` : '';
        })
        .filter(Boolean)
        .join('\n\n');

      await createAnalysis(ownerUid, {
        projectId: createdProject.projectId,
        originalClientRequest: acceptedReq.rawRequest,
        structuredAnalysis: acceptedReq.structuredAnalysis,
        internalNotes: [
          `Accepted from AI Client Request Dispatch (${acceptedReq.requestId}).`,
          `Category: ${acceptedReq.targetCategory} | Budget: ${acceptedReq.budgetHint} | Timeline: ${acceptedReq.timelineHint}`,
          answerNotes ? `\nClient Clarification Answers:\n${answerNotes}` : '',
        ]
          .filter(Boolean)
          .join('\n'),
      });

      await shareBriefToClientPortal(ownerUid, {
        freelancerName,
        freelancerHeadline: profile?.headline,
        freelancerSpecialty: profile?.specialty,
        projectId: createdProject.projectId,
        projectName: createdProject.projectName,
        clientName: acceptedReq.clientName,
        clientEmail: acceptedReq.clientEmail,
        overviewSummary: acceptedReq.clarifiedSummary,
        confirmedScope: acceptedReq.confirmedScope,
        deliverables: acceptedReq.deliverables,
        clarificationQuestions: acceptedReq.clarificationQuestions,
        status: 'sent',
      });

      setCreatedProjectMap((prev) => ({
        ...prev,
        [acceptedReq.requestId]: createdProject.projectId,
      }));
      setBannerMessage(
        `${outcome.message} Project workspace "${createdProject.projectName}" has been created in your Supabase Projects.`,
      );
      await onRefreshAll();
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Could not accept this client request.';
      setErrorMessage(msg);
      await onRefreshFeedOnly();
    } finally {
      setAcceptingId(null);
    }
  };

  const visibleNotifications = showAllNotifications
    ? notifications.slice(0, 10)
    : unreadNotifications.slice(0, 6);

  return (
    <div className="space-y-6">
      {/* Top Status & Proposal Expired Notifications Panel */}
      {(unreadNotifications.length > 0 || (showAllNotifications && notifications.length > 0)) && (
        <div className="cf-card rounded-2xl p-5 space-y-3 border border-amber-400/35">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              {expiredUnreadNotifications.length > 0 ? (
                <AlertTriangle className="w-4 h-4 text-amber-300" />
              ) : (
                <Bell className="w-4 h-4 text-[#42DDF2]" />
              )}
              <h2 className="text-sm font-semibold text-white">
                Request &amp; Proposal Notifications ({unreadNotifications.length} unread)
              </h2>
            </div>

            <div className="flex items-center gap-2">
              {notifications.length > unreadNotifications.length && (
                <button
                  type="button"
                  onClick={() => setShowAllNotifications((v) => !v)}
                  className="text-xs text-[#AAB9CC] hover:text-white cursor-pointer"
                >
                  {showAllNotifications ? 'Show Unread Only' : 'View History'}
                </button>
              )}
              {unreadNotifications.length > 0 && (
                <button
                  type="button"
                  onClick={() => void handleMarkAllRead()}
                  className="cf-glass-btn px-3 py-1 rounded-lg text-xs font-medium text-white cursor-pointer"
                >
                  Mark All Read
                </button>
              )}
            </div>
          </div>

          <div className="space-y-2">
            {visibleNotifications.map((ntf) => {
              const isExpired = ntf.type === 'proposal_expired';
              return (
                <div
                  key={ntf.notificationId}
                  className={`rounded-xl px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs ${
                    isExpired
                      ? 'bg-rose-500/12 border border-rose-400/35 text-rose-100'
                      : 'cf-card-secondary text-slate-200'
                  } ${ntf.read ? 'opacity-70' : ''}`}
                >
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <StatusTag
                        label={isExpired ? 'PROPOSAL EXPIRED' : 'NEW AI BRIEF'}
                        tone={isExpired ? 'rose' : 'cyan'}
                      />
                      <span className="font-semibold text-white">{ntf.title}</span>
                      <span className="text-[11px] text-[#AAB9CC] font-mono-data">
                        {formatSupabaseDate(ntf.createdAt)}
                      </span>
                    </div>
                    <p className="text-xs leading-relaxed">{ntf.message}</p>
                  </div>

                  {!ntf.read && (
                    <button
                      type="button"
                      onClick={() => void handleMarkRead(ntf.notificationId)}
                      className="cf-glass-btn px-3 py-1.5 rounded-lg text-[11px] font-semibold text-white shrink-0 self-start sm:self-center cursor-pointer"
                    >
                      Dismiss
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Alerts */}
      {(marketplaceError || errorMessage) && (
        <div className="rounded-xl bg-rose-500/12 border border-rose-400/35 px-4 py-3 text-xs text-rose-200 flex items-center gap-2">
          <ShieldAlert className="w-4 h-4 text-rose-300 shrink-0" />
          <span>{errorMessage || marketplaceError}</span>
        </div>
      )}

      {bannerMessage && (
        <div className="rounded-xl bg-emerald-500/12 border border-emerald-400/35 px-4 py-3 text-xs text-emerald-200 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-300 shrink-0" />
          <span>{bannerMessage}</span>
        </div>
      )}

      {/* Header Toolbar */}
      <div className="cf-card rounded-2xl p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-2">
          {(
            [
              ['all', `All Requests (${counts.total})`],
              ['open', `Open (${counts.open})`],
              ['expired', `Proposal Expired (${counts.expired})`],
              ['mine', `Accepted by Me (${counts.mine})`],
            ] as [RequestFilter, string][]
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setFilter(id)}
              className={`px-3.5 py-2 rounded-xl text-xs font-semibold transition-all cursor-pointer ${
                filter === id
                  ? 'bg-[#42DDF2]/18 text-[#42DDF2] border border-[#42DDF2]/45'
                  : 'cf-glass-btn text-[#AAB9CC] hover:text-white'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2.5">
          <div className="relative flex-1 sm:w-64">
            <Search className="w-3.5 h-3.5 text-[#AAB9CC] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search clarified requests..."
              className="cf-glass-input w-full rounded-xl pl-8 pr-3 py-2 text-xs text-white placeholder:text-slate-400"
            />
          </div>
          <button
            type="button"
            onClick={() => void onRefreshFeedOnly()}
            className="cf-glass-btn inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-medium text-white cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5 text-[#42DDF2]" />
            <span className="hidden sm:inline">Refresh</span>
          </button>
        </div>
      </div>

      {/* Master-Detail Client Request Feed */}
      {filteredRequests.length === 0 || !activeRequest ? (
        <div className="cf-card rounded-2xl p-12 text-center space-y-3">
          <Inbox className="w-10 h-10 text-[#42DDF2] mx-auto" />
          <h3 className="text-base font-semibold text-white">
            No AI-clarified client requests match this view yet
          </h3>
          <p className="text-sm text-[#AAB9CC] max-w-lg mx-auto">
            When a client submits a project request in the Client Portal, ClarityFlow AI clarifies
            the scope and deliverables and dispatches it here so freelancers can review and claim it.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left: Request Cards */}
          <div className="lg:col-span-5 space-y-3">
            {filteredRequests.map((req) => {
              const isSelected = req.requestId === activeRequest.requestId;
              const isAcceptedByMe =
                req.status === 'accepted' && req.acceptedByUid === ownerUid;
              const isExpiredForMe =
                req.status === 'accepted' && req.acceptedByUid !== ownerUid;

              return (
                <button
                  key={req.requestId}
                  type="button"
                  onClick={() => setSelectedRequestId(req.requestId)}
                  className={`w-full cf-card cf-glass-interactive rounded-2xl p-4 text-left space-y-2.5 cursor-pointer ${
                    isSelected ? 'border-[#42DDF2]/60' : ''
                  } ${isExpiredForMe ? 'opacity-80' : ''}`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <span className="text-sm font-semibold text-white leading-snug">
                      {req.projectTitle}
                    </span>
                    <StatusTag
                      label={
                        req.status === 'open'
                          ? 'OPEN'
                          : isAcceptedByMe
                            ? 'ACCEPTED BY YOU'
                            : 'PROPOSAL EXPIRED'
                      }
                      tone={
                        req.status === 'open'
                          ? 'cyan'
                          : isAcceptedByMe
                            ? 'emerald'
                            : 'rose'
                      }
                    />
                  </div>

                  <div className="text-[11px] text-[#AAB9CC] font-mono-data">
                    {req.targetCategory} · {req.budgetHint} · {req.timelineHint}
                  </div>

                  <p className="text-xs text-slate-300 line-clamp-2 leading-relaxed">
                    {req.clarifiedSummary}
                  </p>

                  <div className="flex items-center justify-between gap-2 text-[11px] text-[#AAB9CC] pt-1 border-t border-white/10">
                    <span>
                      Client: <strong className="text-white">{req.clientName}</strong>
                    </span>
                    <span className="font-mono-data">
                      {formatSupabaseDate(req.createdAt)}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>

          {/* Right: Full Project Details & Acceptance Control */}
          <div className="lg:col-span-7 space-y-5">
            {(() => {
              const isOpen = activeRequest.status === 'open';
              const isAcceptedByMe =
                activeRequest.status === 'accepted' &&
                activeRequest.acceptedByUid === ownerUid;
              const isExpiredForMe =
                activeRequest.status === 'accepted' &&
                activeRequest.acceptedByUid !== ownerUid;
              const linkedProjectId = createdProjectMap[activeRequest.requestId];

              return (
                <div className="cf-card rounded-2xl p-6 space-y-5">
                  {/* Detail Header */}
                  <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3 pb-4 border-b border-white/10">
                    <div className="space-y-1.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-[11px] font-mono-data text-[#42DDF2]">
                          AI CLARIFIED CLIENT REQUEST · {activeRequest.targetCategory.toUpperCase()}
                        </span>
                      </div>
                      <h2 className="text-xl font-bold text-white">
                        {activeRequest.projectTitle}
                      </h2>
                      <div className="text-xs text-[#AAB9CC] flex flex-wrap items-center gap-2">
                        <span className="inline-flex items-center gap-1 text-white font-medium">
                          <UserCheck className="w-3.5 h-3.5 text-[#A18BFF]" />
                          {activeRequest.clientName}
                          {activeRequest.companyName ? ` (${activeRequest.companyName})` : ''}
                        </span>
                        <span>· {activeRequest.clientEmail}</span>
                        <span>· Budget: {activeRequest.budgetHint}</span>
                        <span>· Timeline: {activeRequest.timelineHint}</span>
                      </div>
                    </div>

                    <StatusTag
                      label={
                        isOpen
                          ? 'OPEN PROPOSAL'
                          : isAcceptedByMe
                            ? 'ACCEPTED BY YOU'
                            : 'PROPOSAL EXPIRED'
                      }
                      tone={isOpen ? 'cyan' : isAcceptedByMe ? 'emerald' : 'rose'}
                    />
                  </div>

                  {/* Acceptance Status Callout */}
                  {isExpiredForMe && (
                    <div className="rounded-xl bg-rose-500/12 border border-rose-400/35 p-4 flex items-start gap-3 text-xs text-rose-100">
                      <AlertTriangle className="w-4 h-4 text-rose-300 shrink-0 mt-0.5" />
                      <div className="space-y-1">
                        <div className="font-semibold text-rose-200">
                          Proposal Expired — Already Claimed
                        </div>
                        <p className="leading-relaxed">
                          This client request was accepted by{' '}
                          <strong className="text-white">
                            {activeRequest.acceptedByName || 'another freelancer'}
                          </strong>{' '}
                          on {formatSupabaseDate(activeRequest.acceptedAt)}. Accepting is locked and
                          no longer available.
                        </p>
                      </div>
                    </div>
                  )}

                  {isAcceptedByMe && (
                    <div className="rounded-xl bg-emerald-500/12 border border-emerald-400/35 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-emerald-100">
                      <div className="flex items-start gap-2.5">
                        <CheckCircle2 className="w-4 h-4 text-emerald-300 shrink-0 mt-0.5" />
                        <div className="space-y-0.5">
                          <div className="font-semibold text-emerald-200">
                            You Accepted This Project Request
                          </div>
                          <p>
                            All other freelancers were notified that this proposal has expired.
                          </p>
                        </div>
                      </div>
                      {linkedProjectId && (
                        <button
                          type="button"
                          onClick={() => onOpenProject(linkedProjectId)}
                          className="cf-cyan-btn inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold shrink-0 cursor-pointer"
                        >
                          <span>Open Project</span>
                          <ArrowRight className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  )}

                  {isOpen && (
                    <div className="rounded-xl bg-[#42DDF2]/10 border border-[#42DDF2]/30 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
                      <div className="space-y-0.5 text-slate-200">
                        <div className="font-semibold text-[#42DDF2] flex items-center gap-1.5">
                          <Sparkles className="w-3.5 h-3.5" />
                          <span>Ready for Freelancer Acceptance</span>
                        </div>
                        <p className="text-[#AAB9CC]">
                          Accepting locks this brief into your Projects workspace and immediately
                          notifies all other freelancers that the proposal has expired.
                        </p>
                      </div>

                      <button
                        type="button"
                        onClick={() => void handleAcceptRequest(activeRequest)}
                        disabled={acceptingId === activeRequest.requestId}
                        className="cf-cyan-btn inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-semibold shrink-0 cursor-pointer disabled:opacity-60"
                      >
                        {acceptingId === activeRequest.requestId ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <FileCheck2 className="w-3.5 h-3.5" />
                        )}
                        <span>
                          {acceptingId === activeRequest.requestId
                            ? 'Accepting...'
                            : 'Accept Project'}
                        </span>
                      </button>
                    </div>
                  )}

                  {/* Clarified Summary */}
                  <div className="space-y-1.5">
                    <h3 className="text-xs font-semibold uppercase tracking-wider text-[#AAB9CC]">
                      AI-Clarified Brief Summary
                    </h3>
                    <p className="text-sm text-slate-200 leading-relaxed whitespace-pre-wrap">
                      {activeRequest.clarifiedSummary}
                    </p>
                  </div>

                  {/* Scope & Deliverables */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="space-y-2">
                      <h4 className="text-xs font-semibold text-white">
                        Confirmed Scope ({activeRequest.confirmedScope.length})
                      </h4>
                      {activeRequest.confirmedScope.length === 0 ? (
                        <p className="text-xs text-[#AAB9CC]">
                          Review requirements below to confirm initial scope.
                        </p>
                      ) : (
                        <ul className="space-y-1.5">
                          {activeRequest.confirmedScope.map((item, idx) => (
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
                      <h4 className="text-xs font-semibold text-white">
                        Requested Deliverables ({activeRequest.deliverables.length})
                      </h4>
                      {activeRequest.deliverables.length === 0 ? (
                        <p className="text-xs text-[#AAB9CC]">
                          Deliverables pending breakdown in project workspace.
                        </p>
                      ) : (
                        <ul className="space-y-1.5">
                          {activeRequest.deliverables.map((deliv, idx) => (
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

                  {/* AI Clarification Q&A */}
                  {activeRequest.clarificationQuestions.length > 0 && (
                    <div className="space-y-2.5 pt-2 border-t border-white/10">
                      <h4 className="text-xs font-semibold text-white">
                        AI Clarification Questions &amp; Client Responses
                      </h4>
                      <div className="space-y-2">
                        {activeRequest.clarificationQuestions.map((q) => {
                          const clientReply = activeRequest.clientAnswers[q.id];
                          return (
                            <div
                              key={q.id}
                              className="cf-card-secondary rounded-xl p-3.5 space-y-1.5 text-xs"
                            >
                              <div className="flex items-center justify-between gap-2">
                                <span className="font-medium text-white">{q.questionText}</span>
                                <StatusTag
                                  label={q.priority}
                                  tone={q.priority === 'HIGH' ? 'rose' : 'cyan'}
                                />
                              </div>
                              {clientReply ? (
                                <div className="text-emerald-300">
                                  Client Answer: {clientReply}
                                </div>
                              ) : (
                                <div className="text-[#AAB9CC] flex items-center gap-1">
                                  <Clock className="w-3 h-3" />
                                  <span>Not answered by client yet — follow up after accepting</span>
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {/* Raw Client Request */}
                  <div className="space-y-1.5 pt-2 border-t border-white/10">
                    <h4 className="text-xs font-semibold text-[#AAB9CC]">
                      Original Raw Client Message
                    </h4>
                    <div className="cf-card-secondary rounded-xl p-3.5 text-xs text-slate-300 whitespace-pre-wrap leading-relaxed max-h-48 overflow-y-auto">
                      {activeRequest.rawRequest}
                    </div>
                  </div>
                </div>
              );
            })()}
          </div>
        </div>
      )}
    </div>
  );
}
