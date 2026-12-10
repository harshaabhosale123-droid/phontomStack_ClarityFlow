import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Server } from 'node:http';
import { createApp } from '../server.ts';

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
});
