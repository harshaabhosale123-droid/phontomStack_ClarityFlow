import type { PlanId } from './types';

export interface SaaSPlanConfig {
  id: PlanId;
  name: string;
  audience: string;
  billingStatus: 'Current Tier' | 'Coming Soon';
  pricingLabel: string;
  description: string;
  highlights: string[];
  billingConfigured: boolean;
}

export const SAAS_PLANS: SaaSPlanConfig[] = [
  {
    id: 'starter',
    name: 'Starter',
    audience: 'For solo freelancers',
    billingStatus: 'Current Tier',
    pricingLabel: 'Free Preview',
    description:
      'Essential project brief analysis, evidence verification, and scope tracking for independent builders.',
    highlights: [
      'Structured AI requirement extraction',
      'Exact evidence quotation verification',
      'Contradiction & missing info detection',
      'Project brief editor & PDF export',
    ],
    billingConfigured: false,
  },
  {
    id: 'professional',
    name: 'Professional',
    audience: 'For full-time consultants',
    billingStatus: 'Coming Soon',
    pricingLabel: 'Coming Soon',
    description:
      'Expanded capacity for high-volume client proposals, multi-version scope baselines, and change tracking.',
    highlights: [
      'Everything in Starter',
      'Unlimited versioned Scope Guard comparisons',
      'Client proposal & Scope of Work export',
      'Priority AI brief processing',
    ],
    billingConfigured: false,
  },
  {
    id: 'agency',
    name: 'Agency / Team',
    audience: 'For digital studios & PMs',
    billingStatus: 'Coming Soon',
    pricingLabel: 'Coming Soon',
    description:
      'Shared agency standards, multi-client intake workflows, and configurable team governance.',
    highlights: [
      'Everything in Professional',
      'Multi-client intake workflow management',
      'Agency-ready brief templates',
      'Dedicated team workspace controls',
    ],
    billingConfigured: false,
  },
];
