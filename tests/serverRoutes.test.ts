import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Server } from 'node:http';
import { createApp } from '../server';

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
});
