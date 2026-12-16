import fs from 'node:fs';
import path from 'node:path';
import type { Server } from 'node:http';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../server.ts';
import {
  listClientRequestsForUser,
  MarketplaceUnavailableError,
} from '../server/requestDispatchStore.ts';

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

  it('exposes /api/health with model metadata and without leaking GEMINI_API_KEY', async () => {
    const res = await fetch(`${baseUrl}/api/health`);
    expect(res.status).toBe(200);
    const body = (await res.json()) as Record<string, unknown>;
    expect(body.ok).toBe(true);
    expect(body.service).toBe('ClarityFlow API');
    expect(typeof body.geminiConfigured).toBe('boolean');
    expect(typeof body.model).toBe('string');
    expect(['env', 'default']).toContain(body.modelSource);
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

  it('validates /api/public/contact input and fails honestly with 503 when relay is unconfigured', async () => {
    const statusRes = await fetch(`${baseUrl}/api/public/contact/status`);
    expect(statusRes.status).toBe(200);
    const statusData = (await statusRes.json()) as {
      ok: boolean;
      contactEnabled: boolean;
      newsletterEnabled: boolean;
    };
    expect(statusData.ok).toBe(true);
    expect(typeof statusData.contactEnabled).toBe('boolean');
    expect(typeof statusData.newsletterEnabled).toBe('boolean');

    const invalidRes = await fetch(`${baseUrl}/api/public/contact`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: '', email: 'not-an-email', message: 'short' }),
    });
    expect(invalidRes.status).toBe(400);

    const unconfiguredRes = await fetch(`${baseUrl}/api/public/contact`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'Jordan Blake',
        email: 'jordan@studio.com',
        message: 'Interested in agency workflow onboarding for our engineering team.',
      }),
    });
    if (!statusData.contactEnabled) {
      expect(unconfiguredRes.status).toBe(503);
      const data = (await unconfiguredRes.json()) as { ok: boolean; error: string };
      expect(data.ok).toBe(false);
      expect(data.error).toContain('unavailable');
      expect(JSON.stringify(data)).not.toContain('harshaabhosale123@gmail.com');
    }
  });

  it('validates /api/public/newsletter input and fails honestly with 503 when audience storage is unconfigured', async () => {
    const statusRes = await fetch(`${baseUrl}/api/public/contact/status`);
    const statusData = (await statusRes.json()) as { newsletterEnabled: boolean };

    const invalidRes = await fetch(`${baseUrl}/api/public/newsletter`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'bad' }),
    });
    expect(invalidRes.status).toBe(400);

    const unconfiguredRes = await fetch(`${baseUrl}/api/public/newsletter`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'updates@clarityflow.dev' }),
    });
    if (!statusData.newsletterEnabled) {
      expect(unconfiguredRes.status).toBe(503);
      const data = (await unconfiguredRes.json()) as { ok: boolean; error: string };
      expect(data.ok).toBe(false);
      expect(data.error).toContain('unavailable');
    }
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

  it('rejects unauthenticated access to rate-limited marketplace & proposal endpoints with 401', async () => {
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
    expect(listReqRes.headers.get('ratelimit-limit')).toBe('60');

    const acceptRes = await fetch(`${baseUrl}/api/requests/creq_demo/accept`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ freelancerName: 'Alex' }),
    });
    expect(acceptRes.status).toBe(401);
    expect(acceptRes.headers.get('ratelimit-limit')).toBe('60');

    const notifRes = await fetch(`${baseUrl}/api/notifications`);
    expect(notifRes.status).toBe(401);
    expect(notifRes.headers.get('ratelimit-limit')).toBe('60');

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
    expect(html).toContain('<title>ClarityFlow – AI Project Brief Reviewer | Evidence-Based Requirements</title>');
    expect(html).toContain(
      'Turn unclear client requests into reliable project briefs with ClarityFlow. Verify requirements against original evidence, detect contradictions, prioritize clarification questions, and create editable project briefs with AI.',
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

describe('Supabase Marketplace Persistence & Production Domain Redirect Configuration', () => {
  it('fails honestly with MarketplaceUnavailableError (503) instead of writing local JSON when caller JWT is missing', async () => {
    await expect(
      listClientRequestsForUser({
        uid: 'usr_demo',
        role: 'freelancer',
        accessToken: '',
      }),
    ).rejects.toBeInstanceOf(MarketplaceUnavailableError);
  });

  it('redirects www.clarityflow.cv permanently to https://clarityflow.cv/$1 in vercel.json without redirect loops', () => {
    const vercelConfigPath = path.resolve(process.cwd(), 'vercel.json');
    const raw = fs.readFileSync(vercelConfigPath, 'utf8');
    const parsed = JSON.parse(raw) as {
      redirects?: Array<{
        source?: string;
        destination?: string;
        permanent?: boolean;
        has?: Array<{ type?: string; value?: string }>;
      }>;
      rewrites?: Array<{
        source?: string;
        destination?: string;
      }>;
    };

    const wwwRedirect = parsed.redirects?.find(
      (r) =>
        r.has?.some((h) => h.type === 'host' && h.value === 'www.clarityflow.cv') &&
        r.destination === 'https://clarityflow.cv/$1',
    );
    expect(wwwRedirect).toBeDefined();
    expect(wwwRedirect?.permanent).toBe(true);
    expect(wwwRedirect?.source).toBe('/(.*)');

    const sitemapRewriteExclusion = parsed.rewrites?.some(
      (rew) => rew.source?.includes('sitemap\\.xml') && rew.destination === '/index.html',
    );
    // The index rewrite should exclude sitemap.xml
    const spaRewrite = parsed.rewrites?.find((rew) => rew.destination === '/index.html');
    expect(spaRewrite?.source).toContain('sitemap\\.xml');
    expect(spaRewrite?.source).toContain('robots\\.txt');
  });
});
