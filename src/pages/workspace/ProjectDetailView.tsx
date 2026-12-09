import { useState } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  Clock,
  FileCheck2,
  KeyRound,
  Link2Off,
  Mail,
  PlusCircle,
  ShieldAlert,
  User,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { formatFriendlyFirestoreError } from '../../lib/firestoreError';
import {
  createIntakeLinkRecord,
  formatFirestoreDate,
  revokeIntakeLink,
} from '../../lib/firestoreService';
import type {
  AnalysisRecord,
  ChangeRequestRecord,
  IntakeLinkRecord,
  ProjectRecord,
  ScopeVersionRecord,
} from '../../shared/types';
import {
  deliverableTone,
  projectStatusTone,
  requirementTone,
  scopeChangeTone,
  StatusTag,
} from '../../components/StatusTag';

interface ProjectDetailViewProps {
  ownerUid: string;
  project: ProjectRecord;
  analyses: AnalysisRecord[];
  scopeVersions: ScopeVersionRecord[];
  changeRequests: ChangeRequestRecord[];
  intakeLinks: IntakeLinkRecord[];
  onBack: () => void;
  onRunAnalysis: (projectId: string) => void;
  onOpenBriefEditor: (projectId: string) => void;
  onOpenScopeGuard: (projectId: string) => void;
  onOpenMail?: (projectId: string) => void;
  onRefresh: () => Promise<void>;
}

type DetailTab =
  | 'overview'
  | 'requirements'
  | 'deliverables'
  | 'scope-versions'
  | 'change-requests'
  | 'activity'
  | 'intake';

export function ProjectDetailView({
  ownerUid,
  project,
  analyses,
  scopeVersions,
  changeRequests,
  intakeLinks,
  onBack,
  onRunAnalysis,
  onOpenBriefEditor,
  onOpenScopeGuard,
  onOpenMail,
  onRefresh,
}: ProjectDetailViewProps) {
  const [tab, setTab] = useState<DetailTab>('overview');
  const [linkLabel, setLinkLabel] = useState('Discovery Intake Token');
  const [expiresInDays, setExpiresInDays] = useState(7);
  const [creatingLink, setCreatingLink] = useState(false);
  const [linkError, setLinkError] = useState<string | null>(null);
  const [generatedTokenNotice, setGeneratedTokenNotice] = useState<string | null>(null);

  const projectAnalyses = analyses.filter((a) => a.projectId === project.projectId);
  const latestAnalysis = projectAnalyses[0] || null;
  const projectVersions = scopeVersions
    .filter((v) => v.projectId === project.projectId)
    .sort((a, b) => b.versionNumber - a.versionNumber);
  const projectChanges = changeRequests.filter((c) => c.projectId === project.projectId);
  const projectLinks = intakeLinks.filter((l) => l.projectId === project.projectId);

  const handleCreateIntakeToken = async () => {
    setCreatingLink(true);
    setLinkError(null);
    setGeneratedTokenNotice(null);
    try {
      const { rawToken } = await createIntakeLinkRecord(
        ownerUid,
        project.projectId,
        linkLabel,
        expiresInDays,
      );
      setGeneratedTokenNotice(
        `256-bit high-entropy token generated (expires in ${expiresInDays} days; only SHA-256 hash persisted). Token preview: ${rawToken.slice(0, 12)}... — Public submission remains explicitly disabled because Firebase Admin verification is unavailable.`,
      );
      await onRefresh();
    } catch (err) {
      setLinkError(formatFriendlyFirestoreError(err));
    } finally {
      setCreatingLink(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-1.5 text-xs text-[#AAB9CC] hover:text-white cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back to Projects</span>
          </button>
          <div className="flex flex-wrap items-center gap-3">
            <h2 className="text-xl sm:text-2xl font-bold text-white">{project.projectName}</h2>
            <StatusTag
              label={project.projectStatus.toUpperCase()}
              tone={projectStatusTone(project.projectStatus)}
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          {onOpenMail && (
            <button
              type="button"
              onClick={() => onOpenMail(project.projectId)}
              className="cf-glass-btn inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold text-white cursor-pointer"
            >
              <Mail className="w-3.5 h-3.5 text-[#42DDF2]" />
              <span>Mail Client</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => onOpenBriefEditor(project.projectId)}
            className="cf-glass-btn px-3.5 py-2 rounded-xl text-xs font-semibold text-white cursor-pointer"
          >
            Edit Brief &amp; Approve Scope
          </button>
          <button
            type="button"
            onClick={() => onOpenScopeGuard(project.projectId)}
            className="cf-glass-btn px-3.5 py-2 rounded-xl text-xs font-semibold border-[#A18BFF]/35 hover:border-[#A18BFF] text-[#A18BFF] cursor-pointer"
          >
            Scope Guard
          </button>
          <button
            type="button"
            onClick={() => onRunAnalysis(project.projectId)}
            className="cf-cyan-btn inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold cursor-pointer"
          >
            <PlusCircle className="w-3.5 h-3.5" />
            <span>Analyze Request</span>
          </button>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
        {(
          [
            ['overview', 'Overview & Client'],
            ['requirements', `Requirements (${latestAnalysis?.structuredAnalysis.requirements.length ?? 0})`],
            ['deliverables', `Deliverables (${latestAnalysis?.structuredAnalysis.requestedDeliverables.length ?? 0})`],
            ['scope-versions', `Scope Versions (${projectVersions.length})`],
            ['change-requests', `Change Requests (${projectChanges.length})`],
            ['activity', 'Activity History'],
            ['intake', 'Client Intake'],
          ] as [DetailTab, string][]
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            onClick={() => setTab(id)}
            className={`px-3.5 py-2 rounded-xl text-xs font-medium whitespace-nowrap transition-colors cursor-pointer ${
              tab === id
                ? 'bg-[#42DDF2]/15 text-[#42DDF2] border border-[#42DDF2]/35'
                : 'cf-card-secondary text-[#AAB9CC] hover:text-white'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      <AnimatePresence mode="wait">
        <motion.div
          key={tab}
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -4 }}
          transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
        >
      {tab === 'overview' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2 cf-card rounded-2xl p-6 space-y-4">
            <h3 className="text-base font-semibold text-white">Project Overview</h3>
            <p className="text-sm text-[#AAB9CC] leading-relaxed whitespace-pre-wrap">
              {latestAnalysis?.structuredAnalysis.projectOverview.summary ||
                project.projectDescription ||
                'No overview analyzed yet. Click Analyze Request to process the client brief.'}
            </p>
            {latestAnalysis?.structuredAnalysis.projectOverview.supportingEvidence && (
              <div className="cf-card-secondary rounded-xl p-4 text-xs text-[#AAB9CC]">
                <div className="font-semibold text-white mb-1">Supporting Quotation</div>
                <p className="italic">
                  &ldquo;{latestAnalysis.structuredAnalysis.projectOverview.supportingEvidence}&rdquo;
                </p>
              </div>
            )}
          </div>

          <div className="cf-card rounded-2xl p-6 space-y-4">
            <div className="flex items-center gap-2 text-sm font-semibold text-white">
              <User className="w-4 h-4 text-[#42DDF2]" />
              <span>Client Information</span>
            </div>
            <div className="space-y-2 text-sm">
              <div>
                <div className="text-xs text-[#AAB9CC]">Client Name</div>
                <div className="text-white font-medium">{project.clientName}</div>
              </div>
              {project.clientEmail && (
                <div>
                  <div className="text-xs text-[#AAB9CC]">Email</div>
                  <div className="text-white">{project.clientEmail}</div>
                </div>
              )}
              <div>
                <div className="text-xs text-[#AAB9CC]">Created</div>
                <div className="text-white">{formatFirestoreDate(project.createdAt)}</div>
              </div>
            </div>
          </div>
        </div>
      )}

      {tab === 'requirements' && (
        <div className="cf-card rounded-2xl p-6 space-y-4">
          <h3 className="text-base font-semibold text-white">Latest Extracted Requirements</h3>
          {!latestAnalysis ? (
            <p className="text-sm text-[#AAB9CC]">No analysis has been run for this project yet.</p>
          ) : (
            <div className="space-y-3">
              {latestAnalysis.structuredAnalysis.requirements.map((req) => (
                <div key={req.id} className="cf-card-secondary rounded-xl p-4 space-y-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono-data text-xs text-[#AAB9CC]">{req.id}</span>
                    <StatusTag
                      label={req.classification}
                      tone={requirementTone(req.classification)}
                    />
                    {req.isConditional && <StatusTag label="CONDITIONAL" tone="purple" />}
                    <StatusTag
                      label={req.evidenceVerified ? 'QUOTE VERIFIED' : 'QUOTE UNVERIFIED'}
                      tone={req.evidenceVerified ? 'cyan' : 'rose'}
                    />
                  </div>
                  <p className="text-sm text-white font-medium">{req.description}</p>
                  {req.evidenceQuotation && (
                    <p className="text-xs text-[#AAB9CC] italic">
                      &ldquo;{req.evidenceQuotation}&rdquo;
                    </p>
                  )}
                  <p className="text-xs text-slate-400">{req.explanation}</p>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {tab === 'deliverables' && (
        <div className="cf-card rounded-2xl p-6 space-y-4">
          <h3 className="text-base font-semibold text-white">Requested Deliverables</h3>
          {!latestAnalysis || latestAnalysis.structuredAnalysis.requestedDeliverables.length === 0 ? (
            <p className="text-sm text-[#AAB9CC]">No deliverables extracted yet.</p>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {latestAnalysis.structuredAnalysis.requestedDeliverables.map((d) => (
                <div key={d.id} className="cf-card-secondary rounded-xl p-4 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-semibold text-white">{d.name}</span>
                    <StatusTag label={d.status} tone={deliverableTone(d.status)} />
                  </div>
                  <p className="text-xs text-[#AAB9CC]">{d.description}</p>
                  {d.supportingEvidence && (
                    <p className="text-xs text-slate-400 italic">
                      &ldquo;{d.supportingEvidence}&rdquo; ({d.evidenceVerified ? 'Exact quote' : 'Unverified'})
                    </p>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {tab === 'scope-versions' && (
        <div className="cf-card rounded-2xl p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-base font-semibold text-white">Approved Scope Versions</h3>
            <button
              type="button"
              onClick={() => onOpenBriefEditor(project.projectId)}
              className="text-xs font-medium text-[#42DDF2] hover:underline cursor-pointer"
            >
              Manage Scope Baseline
            </button>
          </div>
          {projectVersions.length === 0 ? (
            <p className="text-sm text-[#AAB9CC]">
              No approved scope baseline yet. Review confirmed requirements in Project Briefs to lock
              v1.
            </p>
          ) : (
            <div className="space-y-4">
              {projectVersions.map((ver) => (
                <div key={ver.versionId} className="cf-card-secondary rounded-xl p-4 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <CheckCircle2 className="w-4 h-4 text-[#42DDF2]" />
                      <span className="font-semibold text-sm text-white">
                        Scope Version v{ver.versionNumber}
                      </span>
                    </div>
                    <StatusTag
                      label={ver.approvalStatus.toUpperCase()}
                      tone={ver.approvalStatus === 'approved' ? 'emerald' : 'slate'}
                    />
                  </div>
                  <ul className="space-y-1.5 text-xs text-[#AAB9CC]">
                    {ver.approvedScope.map((item) => (
                      <li key={item.id}>
                        <span className="text-white font-medium">{item.title}:</span>{' '}
                        {item.description}
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {tab === 'change-requests' && (
        <div className="cf-card rounded-2xl p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-base font-semibold text-white">Scope Guard Change Requests</h3>
            <button
              type="button"
              onClick={() => onOpenScopeGuard(project.projectId)}
              className="text-xs font-medium text-[#42DDF2] hover:underline cursor-pointer"
            >
              Evaluate New Request
            </button>
          </div>
          {projectChanges.length === 0 ? (
            <p className="text-sm text-[#AAB9CC]">No change requests evaluated yet.</p>
          ) : (
            <div className="space-y-3">
              {projectChanges.map((chg) => (
                <div key={chg.changeRequestId} className="cf-card-secondary rounded-xl p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs text-[#AAB9CC]">
                      Submitted {formatFirestoreDate(chg.createdAt)}
                    </span>
                    <div className="flex items-center gap-2">
                      <StatusTag label={chg.status.toUpperCase()} tone="cyan" />
                      <StatusTag label={chg.freelancerDecision.toUpperCase()} tone="purple" />
                    </div>
                  </div>
                  <p className="text-xs text-white line-clamp-2">{chg.originalRequest}</p>
                  <div className="flex flex-wrap gap-2">
                    {chg.detectedChanges.map((dc) => (
                      <StatusTag
                        key={dc.id}
                        label={`${dc.classification}: ${dc.summary}`}
                        tone={scopeChangeTone(dc.classification)}
                      />
                    ))}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {tab === 'activity' && (
        <div className="cf-card rounded-2xl p-6 space-y-4">
          <h3 className="text-base font-semibold text-white">Activity History</h3>
          <div className="space-y-3 text-sm">
            {projectAnalyses.map((a) => (
              <div key={a.analysisId} className="flex items-center gap-3 text-xs text-[#AAB9CC]">
                <FileCheck2 className="w-4 h-4 text-[#42DDF2] shrink-0" />
                <span>
                  Brief analysis saved ({a.structuredAnalysis.requirements.length} requirements) on{' '}
                  {formatFirestoreDate(a.createdAt)}
                </span>
              </div>
            ))}
            {projectVersions.map((v) => (
              <div key={v.versionId} className="flex items-center gap-3 text-xs text-[#AAB9CC]">
                <CheckCircle2 className="w-4 h-4 text-emerald-300 shrink-0" />
                <span>
                  Approved Scope v{v.versionNumber} ({v.approvedScope.length} items) on{' '}
                  {formatFirestoreDate(v.approvedAt)}
                </span>
              </div>
            ))}
            {projectChanges.map((c) => (
              <div key={c.changeRequestId} className="flex items-center gap-3 text-xs text-[#AAB9CC]">
                <ShieldAlert className="w-4 h-4 text-[#A18BFF] shrink-0" />
                <span>
                  Scope Guard evaluation ({c.freelancerDecision}) on{' '}
                  {formatFirestoreDate(c.createdAt)}
                </span>
              </div>
            ))}
            <div className="flex items-center gap-3 text-xs text-[#AAB9CC]">
              <Clock className="w-4 h-4 text-slate-400 shrink-0" />
              <span>Project created on {formatFirestoreDate(project.createdAt)}</span>
            </div>
          </div>
        </div>
      )}

      {tab === 'intake' && (
        <div className="cf-card rounded-2xl p-6 space-y-5">
          <div className="space-y-1">
            <h3 className="text-base font-semibold text-white">Secure Shareable Intake Links</h3>
            <p className="text-xs text-[#AAB9CC] leading-relaxed">
              ClarityFlow stores only SHA-256 token hashes with expiry and revocation controls in
              Firestore. External unauthenticated client submissions remain{' '}
              <span className="text-amber-300 font-semibold">
                Pending Server Service-Account Configuration
              </span>{' '}
              so private workspace records are never exposed through open public Firestore rules.
            </p>
          </div>

          <div className="flex flex-col sm:flex-row gap-3">
            <input
              type="text"
              value={linkLabel}
              onChange={(e) => setLinkLabel(e.target.value)}
              maxLength={120}
              placeholder="Intake label (e.g. Discovery Questionnaire)"
              className="cf-glass-input flex-1 rounded-xl px-3.5 py-2 text-sm text-white"
            />
            <select
              value={expiresInDays}
              onChange={(e) => setExpiresInDays(Number(e.target.value))}
              aria-label="Token expiration window"
              className="cf-glass-input rounded-xl px-3 py-2 text-xs text-white"
            >
              <option value={7}>7 days</option>
              <option value={14}>14 days</option>
              <option value={30}>30 days</option>
            </select>
            <button
              type="button"
              onClick={() => void handleCreateIntakeToken()}
              disabled={creatingLink}
              className="cf-glass-btn px-4 py-2 rounded-xl text-xs font-semibold border-[#42DDF2]/40 text-[#42DDF2] hover:bg-[#42DDF2]/15 cursor-pointer whitespace-nowrap"
            >
              Generate Hashed Token Metadata
            </button>
          </div>

          {linkError && (
            <div className="rounded-xl bg-rose-500/10 border border-rose-500/30 px-4 py-3 text-xs text-rose-300">
              {linkError}
            </div>
          )}
          {generatedTokenNotice && (
            <div className="rounded-xl bg-amber-500/10 border border-amber-500/30 px-4 py-3 text-xs text-amber-200 leading-relaxed">
              {generatedTokenNotice}
            </div>
          )}

          {projectLinks.length > 0 && (
            <div className="space-y-2">
              {projectLinks.map((lnk) => (
                <div
                  key={lnk.linkId}
                  className="cf-card-secondary rounded-xl px-4 py-3 flex items-center justify-between gap-3 text-xs"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 text-white font-medium">
                      <KeyRound className="w-3.5 h-3.5 text-[#42DDF2]" />
                      <span>{lnk.label}</span>
                      <StatusTag
                        label={lnk.revoked ? 'REVOKED' : 'PUBLIC SUBMIT PENDING'}
                        tone={lnk.revoked ? 'rose' : 'amber'}
                      />
                    </div>
                    <div className="font-mono-data text-[11px] text-[#AAB9CC] truncate mt-0.5">
                      SHA-256: {lnk.tokenHash.slice(0, 24)}... · Expires{' '}
                      {formatFirestoreDate(lnk.expiresAt)}
                    </div>
                  </div>
                  {!lnk.revoked && (
                    <button
                      type="button"
                      onClick={async () => {
                        await revokeIntakeLink(lnk.linkId);
                        await onRefresh();
                      }}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-rose-500/15 text-rose-300 hover:bg-rose-500/25 cursor-pointer shrink-0"
                    >
                      <Link2Off className="w-3.5 h-3.5" />
                      <span>Revoke</span>
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}
        </motion.div>
      </AnimatePresence>
    </div>
  );
}
