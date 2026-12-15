import type {
  DeliverableStatus,
  ProjectStatus,
  QuestionPriority,
  RequirementClassification,
  ScopeChangeClassification,
} from '../shared/types';

export function StatusTag({
  label,
  tone,
  title,
}: {
  label: string;
  tone: 'cyan' | 'purple' | 'emerald' | 'amber' | 'rose' | 'slate';
  title?: string;
}) {
  const styles: Record<typeof tone, string> = {
    cyan: 'text-[#42DDF2] bg-[#42DDF2]/10 border-[#42DDF2]/30',
    purple: 'text-[#A18BFF] bg-[#A18BFF]/10 border-[#A18BFF]/30',
    emerald: 'text-emerald-300 bg-emerald-500/10 border-emerald-500/30',
    amber: 'text-amber-300 bg-amber-500/10 border-amber-500/30',
    rose: 'text-rose-300 bg-rose-500/10 border-rose-500/30',
    slate: 'text-[#AAB9CC] bg-slate-500/10 border-slate-400/25',
  };

  return (
    <span
      title={title}
      className={`inline-flex items-center px-2 py-0.5 rounded-md border text-[11px] font-semibold tracking-wide whitespace-nowrap ${styles[tone]}`}
    >
      {label}
    </span>
  );
}

export function requirementTone(c: RequirementClassification) {
  if (c === 'CONFIRMED') return 'emerald' as const;
  if (c === 'UNCLEAR') return 'amber' as const;
  return 'rose' as const;
}

export function deliverableTone(s: DeliverableStatus) {
  if (s === 'CONFIRMED') return 'emerald' as const;
  if (s === 'CONDITIONAL') return 'purple' as const;
  return 'amber' as const;
}

export function priorityTone(p: QuestionPriority) {
  if (p === 'HIGH') return 'rose' as const;
  if (p === 'MEDIUM') return 'amber' as const;
  return 'cyan' as const;
}

export function projectStatusTone(s: ProjectStatus) {
  switch (s) {
    case 'approved':
      return 'emerald' as const;
    case 'clarifying':
      return 'amber' as const;
    case 'analyzing':
      return 'cyan' as const;
    case 'archived':
      return 'slate' as const;
    default:
      return 'purple' as const;
  }
}

export function scopeChangeTone(c: ScopeChangeClassification) {
  switch (c) {
    case 'IN_SCOPE':
      return 'emerald' as const;
    case 'NEW_SCOPE':
      return 'amber' as const;
    case 'POTENTIAL_CONFLICT':
      return 'rose' as const;
    default:
      return 'purple' as const;
  }
}
