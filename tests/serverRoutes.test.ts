import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { Server } from 'node:http';
import { createApp } from '../server.ts';
import {
  acceptClientRequestAtomically,
  createClientRequestDispatch,
  listClientRequestsForUser,
  listFreelancerNotifications,
  markAllFreelancerNotificationsRead,
  registerFreelancerPresence,
  resetDispatchStoreForTests,
} from '../server/requestDispatchStore.ts';
import type { StructuredAnalysis } from '../src/shared/types.ts';

describe('ClarityFlow Server Security & Endpoints', () => {
  let server: Server;
  let baseUrl = '';

  beforeAll(async () => {
    process.env.NODE_ENV = 'production';
    const app = await createApp();
    await new Promise<void>((resolve) => {
      server = app.listen(0, '127.0.0.1', () => {
        const addr = server.address();
        if (addr && typeof addr === 'object') {
          baseUrl = `http://127.0.0.1:${addr.port}`;
        }
        resolve();
      });
    });
  });

  afterAll(async () => {
    if (server) {
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
  });

  it('exposes /api/health without leaking GEMINI_API_KEY', async () => {
    const res = await fetch(`${baseUrl}/api/health`);
    expect(res.status).toBe(200);
    const body = (await res.json()) as Record<string, unknown>;
    expect(body.ok).toBe(true);
    expect(body.service).toBe('ClarityFlow API');
    expect(typeof body.geminiConfigured).toBe('boolean');
    expect(JSON.stringify(body)).not.toContain('AIza');
  });

  it('rejects unauthenticated requests to /api/ai/analyze-brief with 401', async () => {
    const res = await fetch(`${baseUrl}/api/ai/analyze-brief`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        originalClientRequest: 'Build a five page website with a contact form.',
      }),
    });
    expect(res.status).toBe(401);
  });

  it('rejects unauthenticated requests to /api/ai/scope-guard with 401', async () => {
    const res = await fetch(`${baseUrl}/api/ai/scope-guard`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        approvedScope: [{ id: '1', title: 'Pages', description: 'Five pages' }],
        newClientRequest: 'Add three more pages.',
      }),
    });
    expect(res.status).toBe(401);
  });

  it('rejects unauthenticated requests to /api/analysis/resolve-contradiction with 401', async () => {
    const res = await fetch(`${baseUrl}/api/analysis/resolve-contradiction`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contradictionId: 'CON-1',
        chosenOption: 'A',
        clarificationText: 'Confirmed A',
        resolvedByClient: true,
        analysis: { contradictions: [] },
      }),
    });
    expect(res.status).toBe(401);
  });

  it('rejects unauthenticated requests to /api/analysis/answer-question and /api/ai/voice-followup with 401', async () => {
    const res = await fetch(`${baseUrl}/api/analysis/answer-question`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        questionId: 'Q-1',
        answerText: 'We will use Stripe Checkout.',
        answeredByClient: true,
        analysis: { clarificationQuestions: [] },
      }),
    });
    expect(res.status).toBe(401);

    const followUpRes = await fetch(`${baseUrl}/api/ai/voice-followup`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        questionText: 'Which payment gateway should be used?',
        clientTranscript: 'Maybe later.',
      }),
    });
    expect(followUpRes.status).toBe(401);
  });

  it('rejects unauthenticated requests to /api/ai/draft-mail and /api/mail/send with 401', async () => {
    const draftRes = await fetch(`${baseUrl}/api/ai/draft-mail`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        projectName: 'Redesign',
        recipientName: 'Jordan',
        senderName: 'Alex',
        category: 'clarification',
        contextNotes: 'Clarify checkout requirements',
      }),
    });
    expect(draftRes.status).toBe(401);

    const sendRes = await fetch(`${baseUrl}/api/mail/send`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        projectId: 'proj-1',
        recipientEmail: 'client@example.com',
        recipientName: 'Jordan',
        subject: 'Clarification needed',
        body: 'Please confirm your preferred payment gateway.',
        category: 'clarification',
      }),
    });
    expect(sendRes.status).toBe(401);
  });

  it('validates and accepts contact inquiries on /api/public/contact', async () => {
    const invalidRes = await fetch(`${baseUrl}/api/public/contact`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: '', email: 'not-an-email', message: 'short' }),
    });
    expect(invalidRes.status).toBe(400);

    const validRes = await fetch(`${baseUrl}/api/public/contact`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'Jordan Blake',
        email: 'jordan@studio.com',
        message: 'Interested in agency workflow onboarding for our engineering team.',
      }),
    });
    expect(validRes.status).toBe(201);
    const data = (await validRes.json()) as { ok: boolean };
    expect(data.ok).toBe(true);
  });

  it('validates and accepts newsletter subscriptions on /api/public/newsletter', async () => {
    const invalidRes = await fetch(`${baseUrl}/api/public/newsletter`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'bad' }),
    });
    expect(invalidRes.status).toBe(400);

    const validRes = await fetch(`${baseUrl}/api/public/newsletter`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'updates@clarityflow.dev' }),
    });
    expect(validRes.status).toBe(201);
    const data = (await validRes.json()) as { ok: boolean };
    expect(data.ok).toBe(true);
  });

  it('validates input and never leaks API keys on /api/public/clarity-chat', async () => {
    const invalidRes = await fetch(`${baseUrl}/api/public/clarity-chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        perspective: 'joint',
        message: 'x',
      }),
    });
    expect(invalidRes.status).toBe(400);

    const unknownPerspectiveRes = await fetch(`${baseUrl}/api/public/clarity-chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        perspective: 'admin_override',
        message: 'Check this brief please.',
      }),
    });
    expect(unknownPerspectiveRes.status).toBe(400);
  });

  it('keeps public intake submission explicitly disabled without exposing private records', async () => {
    const statusRes = await fetch(`${baseUrl}/api/public/intake/status`);
    expect(statusRes.status).toBe(200);
    const statusBody = (await statusRes.json()) as Record<string, unknown>;
    expect(statusBody.publicSubmissionEnabled).toBe(false);

    const submitRes = await fetch(`${baseUrl}/api/public/intake/submit`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token: 'fake-token', requestText: 'New brief text' }),
    });
    expect(submitRes.status).toBe(503);
    const submitBody = (await submitRes.json()) as Record<string, unknown>;
    expect(submitBody.enabled).toBe(false);
  });

  it('serves the OAuth callback HTML on /auth/callback and /auth-callback.html', async () => {
    const callbackRes = await fetch(`${baseUrl}/auth/callback`);
    expect(callbackRes.status).toBe(200);
    const callbackHtml = await callbackRes.text();
    expect(callbackHtml).toContain('CLARITYFLOW_AUTH_SUCCESS');

    const htmlRes = await fetch(`${baseUrl}/auth-callback.html`);
    expect(htmlRes.status).toBe(200);
    const htmlContent = await htmlRes.text();
    expect(htmlContent).toContain('CLARITYFLOW_AUTH_SUCCESS');
  });

  it('rejects unauthenticated access to client request dispatch & notification endpoints with 401', async () => {
    const clarifyRes = await fetch(`${baseUrl}/api/ai/clarify-client-request`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        rawRequest: 'Need a customer onboarding portal with payments and email alerts.',
      }),
    });
    expect(clarifyRes.status).toBe(401);

    const listReqRes = await fetch(`${baseUrl}/api/requests?role=freelancer`);
    expect(listReqRes.status).toBe(401);

    const acceptRes = await fetch(`${baseUrl}/api/requests/creq_demo/accept`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ freelancerName: 'Alex' }),
    });
    expect(acceptRes.status).toBe(401);

    const notifRes = await fetch(`${baseUrl}/api/notifications`);
    expect(notifRes.status).toBe(401);

    const proposalRes = await fetch(`${baseUrl}/api/ai/draft-proposal`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer invalid.jwt.token',
      },
      body: JSON.stringify({
        projectName: 'Portal',
        clientName: 'Jordan',
        confirmedScope: ['Booking calendar'],
        deliverables: ['Web app'],
      }),
    });
    expect(proposalRes.status).toBe(401);
  });

  it('serves sitemap.xml, robots.txt, favicon.svg, and SEO metadata on / cleanly', async () => {
    const sitemapRes = await fetch(`${baseUrl}/sitemap.xml`);
    expect(sitemapRes.status).toBe(200);
    expect(sitemapRes.headers.get('content-type') || '').toMatch(/xml/i);
    const sitemapXml = await sitemapRes.text();
    expect(sitemapXml).toContain('<loc>https://clarityflow.cv/</loc>');
    expect(sitemapXml).not.toContain('#workspace');
    expect(sitemapXml).not.toContain('/auth');
    expect(sitemapXml).not.toContain('/api');

    const robotsRes = await fetch(`${baseUrl}/robots.txt`);
    expect(robotsRes.status).toBe(200);
    expect(robotsRes.headers.get('content-type') || '').toMatch(/text\/plain/i);
    const robotsTxt = await robotsRes.text();
    expect(robotsTxt).toContain('Allow: /');
    expect(robotsTxt).toContain('Disallow: /api/');
    expect(robotsTxt).toContain('Disallow: /auth/');
    expect(robotsTxt).toContain('Sitemap: https://clarityflow.cv/sitemap.xml');

    const faviconRes = await fetch(`${baseUrl}/favicon.svg`);
    expect(faviconRes.status).toBe(200);
    expect(faviconRes.headers.get('content-type') || '').toMatch(/svg/i);

    const homeRes = await fetch(`${baseUrl}/`);
    expect(homeRes.status).toBe(200);
    const html = await homeRes.text();
    expect(html).toContain('<title>ClarityFlow – AI-Powered Project Brief Reviewer</title>');
    expect(html).toContain(
      'Turn unclear client requests into clear project briefs with ClarityFlow. Verify requirements against original evidence, detect contradictions, and prioritize clarification questions.',
    );
    expect(html).toContain('<link rel="canonical" href="https://clarityflow.cv/" />');
    expect(html).toContain('<link rel="icon" type="image/svg+xml" href="/favicon.svg" />');
    expect(html).toContain('property="og:url" content="https://clarityflow.cv/"');
    expect(html).toMatch(
      /property="og:image"\s+content="https:\/\/clarityflow\.cv\/assets\/aistudio\/Screenshot_2026-12-09_220004_422410d9\.png"/,
    );
    expect(html).toContain('name="twitter:card" content="summary_large_image"');
    expect(html).toContain(
      '<meta name="google-site-verification" content="-8R7ZaEpKD6GATBCyZl4d44KIf07cFis9kJcEuQg7ak" />',
    );
    expect(html).toContain('"@type": "SoftwareApplication"');
    expect(html).toContain('"@type": "Organization"');
  });
});

describe('Client Request -> AI Dispatch -> Freelancer Accept & Proposal Expired Store', () => {
  const sampleAnalysis: StructuredAnalysis = {
    projectOverview: {
      summary: 'Client wants an AI-clarified SaaS booking and Stripe billing portal.',
      supportingEvidence: 'Build a SaaS booking and Stripe billing portal',
      evidenceVerified: true,
    },
    clientObjectives: [],
    requirements: [],
    missingInformation: [],
    contradictions: [],
    requestedDeliverables: [],
    knownConstraints: [],
    unresolvedDecisions: [],
    clarificationQuestions: [],
    inputBoundary: {
      serializedAsJson: true,
      systemInstructionsSeparated: true,
      promptInjectionGuaranteedBlocked: false,
    },
    analyzedAt: new Date().toISOString(),
  };

  beforeEach(() => {
    resetDispatchStoreForTests();
  });

  it('dispatches AI-clarified client requests to freelancers and notifies others Proposal Expired upon first acceptance', () => {
    // Register two active freelancers on the dashboard
    registerFreelancerPresence({ uid: 'free_a', email: 'alex@studio.dev', name: 'Alex' });
    registerFreelancerPresence({ uid: 'free_b', email: 'maya@studio.dev', name: 'Maya' });

    // Client publishes AI-clarified request
    const created = createClientRequestDispatch({
      clientUid: 'cli_1',
      clientName: 'Jordan',
      clientEmail: 'jordan@acme.com',
      companyName: 'Acme Corp',
      projectTitle: 'SaaS Booking & Billing Portal',
      rawRequest: 'Build a SaaS booking and Stripe billing portal for studio teams.',
      clarifiedSummary: 'Structured booking workflow with Stripe subscriptions and email reminders.',
      targetCategory: 'Web SaaS Application',
      budgetHint: '$4,000',
      timelineHint: '4 weeks',
      confirmedScope: ['Booking calendar', 'Stripe subscription billing'],
      deliverables: ['Production React app', 'Stripe webhook backend'],
      clarificationQuestions: [
        { id: 'q1', questionText: 'Do you need multi-currency billing?', priority: 'HIGH' },
      ],
      clientAnswers: { q1: 'USD and EUR only' },
      structuredAnalysis: sampleAnalysis,
    });

    // Both freelancers see the open request and new_request notification
    const freelancerFeed = listClientRequestsForUser({
      uid: 'free_a',
      email: 'alex@studio.dev',
      name: 'Alex',
      role: 'freelancer',
    });
    expect(freelancerFeed).toHaveLength(1);
    expect(freelancerFeed[0].status).toBe('open');

    const mayaInitialNotifs = listFreelancerNotifications({
      uid: 'free_b',
      email: 'maya@studio.dev',
      name: 'Maya',
    });
    expect(mayaInitialNotifs.some((n) => n.type === 'new_request')).toBe(true);

    // Freelancer A accepts the request first
    const acceptOutcome = acceptClientRequestAtomically({
      requestId: created.requestId,
      freelancerUid: 'free_a',
      freelancerName: 'Alex',
      freelancerEmail: 'alex@studio.dev',
    });
    expect(acceptOutcome.ok).toBe(true);
    if (acceptOutcome.ok) {
      expect(acceptOutcome.request.status).toBe('accepted');
      expect(acceptOutcome.request.acceptedByUid).toBe('free_a');
      expect(acceptOutcome.notifiedCount).toBe(1);
    }

    // Freelancer B tries to accept the same request -> rejected with 409 Proposal Expired
    const duplicateOutcome = acceptClientRequestAtomically({
      requestId: created.requestId,
      freelancerUid: 'free_b',
      freelancerName: 'Maya',
      freelancerEmail: 'maya@studio.dev',
    });
    expect(duplicateOutcome.ok).toBe(false);
    if (!duplicateOutcome.ok) {
      expect(duplicateOutcome.code).toBe(409);
      expect(duplicateOutcome.message).toContain('Proposal Expired');
    }

    // Freelancer B receives a Proposal Expired notification; Freelancer A does not
    const mayaNotifs = listFreelancerNotifications({
      uid: 'free_b',
      email: 'maya@studio.dev',
      name: 'Maya',
    });
    expect(
      mayaNotifs.some(
        (n) =>
          n.type === 'proposal_expired' &&
          n.requestId === created.requestId &&
          n.message.includes('Proposal Expired'),
      ),
    ).toBe(true);

    const alexNotifs = listFreelancerNotifications({
      uid: 'free_a',
      email: 'alex@studio.dev',
      name: 'Alex',
    });
    expect(alexNotifs.some((n) => n.type === 'proposal_expired')).toBe(false);

    // A newly active third freelancer who opens the dashboard afterward also gets Proposal Expired backfill
    const lateNotifs = listFreelancerNotifications({
      uid: 'free_c',
      email: 'sam@studio.dev',
      name: 'Sam',
    });
    expect(lateNotifs.some((n) => n.type === 'proposal_expired')).toBe(true);

    const marked = markAllFreelancerNotificationsRead('free_b');
    expect(marked).toBeGreaterThan(0);
  });
});
