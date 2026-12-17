import fs from 'node:fs';
import path from 'node:path';
import type { Server } from 'node:http';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const { interactionsCreateMock, constructorOptionsSpy } = vi.hoisted(() => ({
  interactionsCreateMock: vi.fn(),
  constructorOptionsSpy: vi.fn(),
}));

vi.mock('@google/genai', () => {
  class MockApiError extends Error {
    status: number;
    constructor(opts: { message: string; status: number; name?: string }) {
      super(opts.message);
      this.name = opts.name || 'ApiError';
      this.status = opts.status;
    }
  }

  return {
    ApiError: MockApiError,
    GoogleGenAI: class MockGoogleGenAI {
      interactions = {
        create: interactionsCreateMock,
      };
      constructor(options: unknown) {
        constructorOptionsSpy(options);
      }
    },
  };
});

import { createApp } from '../server.ts';
import {
  analyzeProjectBrief,
  clarifyClientRequestWithAi,
  draftCoordinationEmail,
  draftProposalSections,
  evaluateScopeGuard,
  evaluateVoiceFollowUpWithGemini,
  getConfiguredModel,
  runClarityCoordinationChat,
} from '../server/geminiService.ts';

describe('ClarityFlow AI Integration & Timeout Reliability', () => {
  const originalApiKey = process.env.GEMINI_API_KEY;
  const originalModel = process.env.GEMINI_MODEL;

  beforeEach(() => {
    vi.clearAllMocks();
    process.env.GEMINI_API_KEY = 'test-server-secret-key';
    delete process.env.GEMINI_MODEL;
  });

  afterEach(() => {
    if (originalApiKey === undefined) {
      delete process.env.GEMINI_API_KEY;
    } else {
      process.env.GEMINI_API_KEY = originalApiKey;
    }
    if (originalModel === undefined) {
      delete process.env.GEMINI_MODEL;
    } else {
      process.env.GEMINI_MODEL = originalModel;
    }
  });

  it('fails fast with 503 when GEMINI_API_KEY is missing without hanging', async () => {
    delete process.env.GEMINI_API_KEY;
    await expect(
      analyzeProjectBrief('We need a five-page company website with a contact form.'),
    ).rejects.toMatchObject({
      statusCode: 503,
      message: expect.stringContaining('GEMINI_API_KEY is not configured'),
    });
    expect(interactionsCreateMock).not.toHaveBeenCalled();
  });

  it('configures GoogleGenAI with bounded 45s timeout and uses Interactions API with low thinking level', async () => {
    const clientRequest =
      'We need a responsive five-page marketing website with a contact form. Maybe add blog posts if budget allows. Launch must be web-only for now, though another email mentioned native iOS only.';

    interactionsCreateMock.mockResolvedValueOnce({
      output_text: JSON.stringify({
        projectOverview: {
          summary: 'Responsive marketing website with conditional blog and platform conflict.',
          supportingEvidence: 'responsive five-page marketing website with a contact form',
        },
        clientObjectives: [
          {
            text: 'Launch a responsive marketing website',
            supportingEvidence: 'We need a responsive five-page marketing website',
          },
        ],
        requirements: [
          {
            id: 'REQ-1',
            description: 'Build responsive five-page marketing website with contact form',
            classification: 'CONFIRMED',
            evidenceQuotation: 'We need a responsive five-page marketing website with a contact form.',
            isConditional: false,
            explanation: 'Explicitly requested in opening sentence.',
          },
          {
            id: 'REQ-2',
            description: 'Blog posts module',
            classification: 'CONFIRMED',
            evidenceQuotation: 'Maybe add blog posts if budget allows.',
            isConditional: false,
            explanation: 'Mentioned with conditional phrasing.',
          },
        ],
        missingInformation: [
          {
            category: 'Budget',
            description: 'Project budget range is missing.',
            whyItMatters: 'Determines feasibility of optional blog module.',
          },
        ],
        contradictions: [
          {
            id: 'CON-1',
            firstStatement: 'Launch must be web-only for now',
            firstEvidenceQuotation: 'Launch must be web-only for now',
            secondStatement: 'Native iOS only',
            secondEvidenceQuotation: 'native iOS only',
            category: 'platform',
            explanation: 'Web-only conflicts with native iOS only.',
            clarificationQuestion: 'Should v1 target web or native iOS?',
          },
        ],
        requestedDeliverables: [
          {
            id: 'DEL-1',
            name: 'Marketing Website',
            description: 'Five-page website with contact form',
            supportingEvidence: 'five-page marketing website with a contact form',
            status: 'CONFIRMED',
          },
        ],
        knownConstraints: [
          {
            text: 'Web-only launch preference stated initially',
            supportingEvidence: 'Launch must be web-only for now',
          },
        ],
        unresolvedDecisions: ['Confirm target platform (web vs native iOS)'],
        clarificationQuestions: [
          {
            id: 'Q-1',
            questionText: 'Should the initial launch target web or native iOS?',
            reason: 'Conflicting platform statements in request.',
            relatedRequirementId: 'REQ-1',
            priority: 'HIGH',
          },
        ],
      }),
    });

    const result = await analyzeProjectBrief(clientRequest, 'Acme Marketing Site');

    expect(getConfiguredModel()).toBe('gemini-4-hydrogen');
    expect(constructorOptionsSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        apiKey: 'test-server-secret-key',
        httpOptions: expect.objectContaining({
          timeout: 45_000,
          headers: expect.objectContaining({ 'User-Agent': 'aistudio-build' }),
        }),
      }),
    );

    expect(interactionsCreateMock).toHaveBeenCalledTimes(1);
    const callArg = interactionsCreateMock.mock.calls[0][0] as Record<string, unknown>;
    expect(callArg.model).toBe('gemini-4-hydrogen');
    expect(callArg.store).toBe(false);
    expect(callArg.generation_config).toEqual({ thinking_level: 'low' });
    expect(callArg.response_format).toMatchObject({
      type: 'text',
      mime_type: 'application/json',
      schema: expect.objectContaining({ type: 'object' }),
    });

    // Conditional safeguard must downgrade REQ-2 from CONFIRMED to UNCLEAR
    const req1 = result.requirements.find((r) => r.id === 'REQ-1');
    const req2 = result.requirements.find((r) => r.id === 'REQ-2');
    expect(req1?.classification).toBe('CONFIRMED');
    expect(req2?.classification).toBe('UNCLEAR');
    expect(req2?.isConditional).toBe(true);
    expect(result.contradictions[0]?.status).toBe('OPEN');
  });

  it('evaluates Scope Guard, Proposal Draft, Coordination Mail, and Voice Follow-Up via Interactions API', async () => {
    // Scope Guard
    interactionsCreateMock.mockResolvedValueOnce({
      output_text: JSON.stringify({
        detectedChanges: [
          {
            id: 'CHG-1',
            summary: 'Add Stripe customer billing portal',
            newRequestQuotation: 'add a Stripe customer billing portal',
            relatedApprovedScopeItem: '',
            reason: 'Not included in the approved 5-page marketing website baseline.',
            classification: 'NEW_SCOPE',
            suggestedClarificationQuestion: 'Should Stripe billing be quoted as a Phase 2 change order?',
          },
        ],
      }),
    });

    const scopeEval = await evaluateScopeGuard(
      [{ id: 'S-1', title: 'Marketing Pages', description: 'Five static marketing pages' }],
      'Please also add a Stripe customer billing portal before launch.',
      'Acme Site',
    );
    expect(scopeEval.detectedChanges[0]?.classification).toBe('NEW_SCOPE');
    expect(scopeEval.detectedChanges[0]?.quoteVerified).toBe(true);
    expect(scopeEval.detectedChanges[0]?.relatedApprovedScopeItem).toBeNull();
    expect(scopeEval.autoApproved).toBe(false);

    // Proposal Draft
    interactionsCreateMock.mockResolvedValueOnce({
      output_text: JSON.stringify({
        overview: 'Five-page marketing website scoped for Acme.',
        exclusions: ['Payment gateway integration'],
        assumptions: ['Client provides brand copy before kickoff'],
        acceptanceTerms: 'Client sign-off on staging environment.',
      }),
    });
    const proposal = await draftProposalSections({
      projectName: 'Acme Site',
      clientName: 'Jordan',
      confirmedScope: ['Five marketing pages'],
      deliverables: ['Responsive website'],
    });
    expect(proposal.exclusions).toContain('Payment gateway integration');

    // Mail Draft
    interactionsCreateMock.mockResolvedValueOnce({
      output_text: JSON.stringify({
        subject: 'Quick clarification on Acme Site scope',
        body: 'Hi Jordan,\n\n1. Could you confirm target launch platform?\n\nThanks!',
      }),
    });
    const mail = await draftCoordinationEmail({
      projectName: 'Acme Site',
      clientName: 'Jordan',
      category: 'clarification',
      openQuestions: ['Confirm target launch platform'],
    });
    expect(mail.subject).toContain('Acme Site');

    // Voice Follow-Up (must use valid response_format: { type: 'text', mime_type: 'application/json', schema })
    interactionsCreateMock.mockResolvedValueOnce({
      steps: [
        {
          type: 'model_output',
          content: [
            {
              type: 'text',
              text: JSON.stringify({
                needsFollowUp: true,
                uncertaintyReason: 'Answer used conditional phrasing "maybe".',
                followUpQuestion: 'Do you want Stripe Checkout required in Phase 1?',
              }),
            },
          ],
        },
      ],
    });
    const voiceEval = await evaluateVoiceFollowUpWithGemini({
      questionText: 'Which payment provider is needed?',
      clientTranscript: 'Maybe Stripe later, not sure yet.',
    });
    const voiceCallArg = interactionsCreateMock.mock.calls[3][0] as Record<string, unknown>;
    expect(voiceCallArg.response_format).toMatchObject({
      type: 'text',
      mime_type: 'application/json',
      schema: expect.objectContaining({ type: 'object' }),
    });
    expect(voiceCallArg.generation_config).toEqual({ thinking_level: 'low' });
    expect(voiceEval.needsFollowUp).toBe(true);
    expect(voiceEval.followUpQuestion).toContain('Stripe Checkout');
  });

  it('supports stateless Coordination Chat and resilient Client Request Clarification fallback', async () => {
    interactionsCreateMock.mockResolvedValueOnce({
      output_text: 'Please clarify whether the mobile app screens are required in v1 or Phase 2.',
    });

    const chatRes = await runClarityCoordinationChat({
      message: 'Client wants mobile app screens added before launch.',
      perspective: 'joint',
      history: [{ role: 'user', text: 'We approved 5 web pages.' }],
    });
    expect(chatRes.reply).toContain('Phase 2');
    expect(chatRes.model).toBe('gemini-4-hydrogen');

    // Clarify client request: structured analysis succeeds even if meta summary fails
    // Note: metaCallPromise invokes interactions.create before analyzeProjectBrief does
    interactionsCreateMock
      .mockRejectedValueOnce(new Error('400 INVALID_ARGUMENT'))
      .mockResolvedValueOnce({
        output_text: JSON.stringify({
          projectOverview: {
            summary: 'Client wants a booking web app for yoga instructors.',
            supportingEvidence: 'booking web app for yoga instructors',
          },
          clientObjectives: [],
          requirements: [
            {
              id: 'REQ-1',
              description: 'Booking web app for yoga instructors',
              classification: 'CONFIRMED',
              evidenceQuotation: 'booking web app for yoga instructors',
              isConditional: false,
              explanation: 'Explicitly stated.',
            },
            {
              id: 'REQ-2',
              description: 'Online payment collection',
              classification: 'UNCLEAR',
              evidenceQuotation: 'maybe online payments',
              isConditional: true,
              explanation: 'Conditional payment phrase.',
            },
          ],
          missingInformation: [],
          contradictions: [],
          requestedDeliverables: [],
          knownConstraints: [],
          unresolvedDecisions: [],
          clarificationQuestions: [
            {
              id: 'Q-1',
              questionText: 'Do instructors need online payment collection?',
              reason: 'Payment workflow was marked tentative.',
              relatedRequirementId: 'REQ-2',
              priority: 'HIGH',
            },
          ],
        }),
      });

    const clarified = await clarifyClientRequestWithAi({
      rawRequest:
        'I need a booking web app for yoga instructors with class schedules, and maybe online payments.',
    });
    expect(clarified.clarifiedSummary).toBe('Client wants a booking web app for yoga instructors.');
    expect(clarified.confirmedScope).toContain('Booking web app for yoga instructors');
    expect(clarified.clarificationQuestions[0]?.id).toBe('Q-1');
  });

  it('maps timeout and auth errors cleanly without slow retry amplification', async () => {
    interactionsCreateMock.mockRejectedValueOnce(new Error('Request timed out'));
    interactionsCreateMock.mockRejectedValueOnce(new Error('Request timed out'));

    await expect(
      runClarityCoordinationChat({
        message: 'Check timeline assumptions',
        perspective: 'freelancer',
        history: [],
      }),
    ).rejects.toMatchObject({
      statusCode: 504,
      message: expect.stringContaining('timed out'),
    });

    interactionsCreateMock.mockReset();
    interactionsCreateMock.mockRejectedValueOnce(new Error('400 API_KEY_INVALID'));
    await expect(
      runClarityCoordinationChat({
        message: 'Check key handling',
        perspective: 'client',
        history: [],
      }),
    ).rejects.toMatchObject({
      statusCode: 400,
    });
    // Non-transient 400 error must NOT retry
    expect(interactionsCreateMock).toHaveBeenCalledTimes(1);
  });

  it('serves /api/public/clarity-chat end-to-end through Express and returns 504 on timeout', async () => {
    const app = await createApp();
    let server: Server | undefined;
    let baseUrl = '';
    await new Promise<void>((resolve) => {
      server = app.listen(0, '127.0.0.1', () => {
        const addr = server?.address();
        if (addr && typeof addr === 'object') {
          baseUrl = `http://127.0.0.1:${addr.port}`;
        }
        resolve();
      });
    });

    try {
      interactionsCreateMock.mockResolvedValueOnce({
        output_text: 'Ask the client to confirm deadline and billing integration before quoting.',
      });

      const okRes = await fetch(`${baseUrl}/api/public/clarity-chat`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          perspective: 'freelancer',
          history: [],
          message: 'Client said maybe add Stripe asap.',
        }),
      });
      expect(okRes.status).toBe(200);
      const okData = (await okRes.json()) as { reply: string; model: string };
      expect(okData.reply).toContain('Ask the client');
      expect(okData.model).toBe('gemini-4-hydrogen');

      interactionsCreateMock.mockRejectedValue(new Error('Socket timeout'));
      const timeoutRes = await fetch(`${baseUrl}/api/public/clarity-chat`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          perspective: 'joint',
          history: [],
          message: 'Will this timeout return a clean 504 JSON error?',
        }),
      });
      expect(timeoutRes.status).toBe(504);
      const timeoutData = (await timeoutRes.json()) as { error: string };
      expect(timeoutData.error).toContain('timed out');
    } finally {
      if (server) {
        await new Promise<void>((resolve) => server!.close(() => resolve()));
      }
    }
  });

  it('maintains 60s Vercel serverless maxDuration and 120s client timeout guardrails', () => {
    const vercelConfig = JSON.parse(
      fs.readFileSync(path.resolve(process.cwd(), 'vercel.json'), 'utf8'),
    ) as {
      functions?: Record<string, { maxDuration?: number; memory?: number }>;
    };
    expect(vercelConfig.functions?.['api/index.ts']?.maxDuration).toBeGreaterThanOrEqual(60);

    const aiClientSrc = fs.readFileSync(
      path.resolve(process.cwd(), 'src/lib/aiClient.ts'),
      'utf8',
    );
    expect(aiClientSrc).toContain('AI_REQUEST_TIMEOUT_MS = 120_000');
  });

  it('extracts ApiError.status 503 across bundle boundaries, retries transients, and avoids 404 misclassification', async () => {
    process.env.GEMINI_MODEL = 'gemini-3.8-flash';
    const logSpy = vi.spyOn(console, 'error').mockImplementation(() => {});

    try {
      // Transient 503 ApiError-shaped object (without instanceof Error, status only, message mentions 404 id) followed by success
      const crossBoundary503 = {
        name: 'ApiError',
        status: 503,
        message: 'The model is overloaded on backend shard 404. Please try again later.',
      };
      interactionsCreateMock
        .mockRejectedValueOnce(crossBoundary503)
        .mockResolvedValueOnce({
          output_text: 'Clarify deliverables before confirming kickoff.',
        });

      const okAfterRetry = await runClarityCoordinationChat(
        {
          message: 'Client wants an urgent redesign.',
          perspective: 'freelancer',
          history: [],
        },
        { correlationId: 'corr-retry-ok', route: '/api/public/clarity-chat' },
      );

      expect(okAfterRetry.reply).toContain('Clarify deliverables');
      expect(okAfterRetry.model).toBe('gemini-3.8-flash');
      expect(interactionsCreateMock).toHaveBeenCalledTimes(2);

      // Retry exhaustion on 3 consecutive 503 ApiErrors preserves 503 status (never 502 or 404)
      interactionsCreateMock.mockReset();
      const exhausted503 = Object.assign(
        new Error('The model is currently overloaded (trace 404-edge).'),
        { name: 'ApiError', status: 503 },
      );
      interactionsCreateMock
        .mockRejectedValueOnce(exhausted503)
        .mockRejectedValueOnce(exhausted503)
        .mockRejectedValueOnce(exhausted503);

      await expect(
        analyzeProjectBrief('Need an online booking portal.', 'Booking App', {
          correlationId: 'corr-503-exhausted',
          route: '/api/ai/analyze-brief',
        }),
      ).rejects.toMatchObject({
        statusCode: 503,
        category: 'upstream_unavailable',
        message: expect.stringContaining('503'),
      });
      expect(interactionsCreateMock).toHaveBeenCalledTimes(3);
    } finally {
      logSpy.mockRestore();
    }
  });

  it('preserves 429, 403, 404, and network timeout statuses with accurate retry policies', async () => {
    process.env.GEMINI_MODEL = 'gemini-3.8-flash';
    const logSpy = vi.spyOn(console, 'error').mockImplementation(() => {});

    try {
      // 429 Resource Exhausted retries up to 3 attempts and preserves 429
      const err429 = {
        name: 'ApiError',
        status: 429,
        error: { code: 429, status: 'RESOURCE_EXHAUSTED', message: 'Quota exceeded.' },
      };
      interactionsCreateMock
        .mockRejectedValueOnce(err429)
        .mockRejectedValueOnce(err429)
        .mockRejectedValueOnce(err429);

      await expect(
        draftProposalSections({
          projectName: 'Portal',
          clientName: 'Taylor',
          confirmedScope: ['Auth flow'],
          deliverables: ['Web portal'],
        }),
      ).rejects.toMatchObject({
        statusCode: 429,
        category: 'rate_limited',
      });
      expect(interactionsCreateMock).toHaveBeenCalledTimes(3);

      // 403 Permission Denied does NOT retry and preserves 403
      interactionsCreateMock.mockReset();
      interactionsCreateMock.mockRejectedValueOnce({
        name: 'ApiError',
        status: 403,
        message: 'Permission denied on project key.',
      });
      await expect(
        evaluateScopeGuard(
          [{ id: 'S-1', title: 'Landing page', description: 'One page' }],
          'Add CRM sync',
        ),
      ).rejects.toMatchObject({
        statusCode: 403,
        category: 'permission_denied',
      });
      expect(interactionsCreateMock).toHaveBeenCalledTimes(1);

      // 404 Invalid Model does NOT retry and preserves 404 mentioning configured model
      interactionsCreateMock.mockReset();
      interactionsCreateMock.mockRejectedValueOnce({
        name: 'ApiError',
        status: 404,
        message: 'Requested entity was not found.',
      });
      await expect(
        draftCoordinationEmail({
          projectName: 'Portal',
          clientName: 'Taylor',
          category: 'clarification',
        }),
      ).rejects.toMatchObject({
        statusCode: 404,
        category: 'not_found',
        message: expect.stringContaining('gemini-3.8-flash'),
      });
      expect(interactionsCreateMock).toHaveBeenCalledTimes(1);

      // Network timeout (AbortError / ETIMEDOUT) maps to 504 cleanly
      interactionsCreateMock.mockReset();
      const abortErr = Object.assign(new Error('The operation was aborted due to timeout'), {
        name: 'AbortError',
        cause: { code: 'ETIMEDOUT' },
      });
      interactionsCreateMock
        .mockRejectedValueOnce(abortErr)
        .mockRejectedValueOnce(abortErr);
      await expect(
        evaluateVoiceFollowUpWithGemini({
          questionText: 'What is the target launch date?',
          clientTranscript: 'Maybe next month.',
        }),
      ).rejects.toMatchObject({
        statusCode: 504,
        category: 'timeout',
      });
      expect(interactionsCreateMock).toHaveBeenCalledTimes(2);
    } finally {
      logSpy.mockRestore();
    }
  });

  it('logs safe structured diagnostics without exposing API keys or client content and propagates 503 on Express route', async () => {
    process.env.GEMINI_API_KEY = 'AIzaSyTEST_SUPER_SECRET_KEY_VALUE_123';
    process.env.GEMINI_MODEL = 'gemini-3.8-flash';
    const loggedLines: string[] = [];
    const logSpy = vi.spyOn(console, 'error').mockImplementation((msg: unknown) => {
      loggedLines.push(String(msg));
    });

    const app = await createApp();
    let server: Server | undefined;
    let baseUrl = '';
    await new Promise<void>((resolve) => {
      server = app.listen(0, '127.0.0.1', () => {
        const addr = server?.address();
        if (addr && typeof addr === 'object') {
          baseUrl = `http://127.0.0.1:${addr.port}`;
        }
        resolve();
      });
    });

    try {
      const sensitiveClientText = 'PRIVATE_CLIENT_NDA_LAUNCH_BUDGET_95000';
      const leakyUpstream503 = {
        name: 'ApiError',
        status: 503,
        message: `Service unavailable for key AIzaSyTEST_SUPER_SECRET_KEY_VALUE_123 payload ${sensitiveClientText}`,
      };
      interactionsCreateMock
        .mockRejectedValueOnce(leakyUpstream503)
        .mockRejectedValueOnce(leakyUpstream503)
        .mockRejectedValueOnce(leakyUpstream503);

      const res = await fetch(`${baseUrl}/api/public/clarity-chat`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-request-id': 'req-diag-503',
        },
        body: JSON.stringify({
          perspective: 'freelancer',
          history: [],
          message: sensitiveClientText,
        }),
      });

      expect(res.status).toBe(503);
      expect(res.headers.get('x-correlation-id')).toBe('req-diag-503');
      const body = (await res.json()) as { error: string };
      // Must report temporary upstream 503 rather than falsely claiming GEMINI_API_KEY is missing
      expect(body.error).toContain('temporarily unavailable (503)');
      expect(body.error).not.toContain('AIzaSyTEST');
      expect(body.error).not.toContain(sensitiveClientText);

      expect(loggedLines.length).toBeGreaterThanOrEqual(3);
      const parsedLog = JSON.parse(loggedLines[0]) as Record<string, unknown>;
      expect(parsedLog).toMatchObject({
        event: 'gemini_api_failure',
        correlationId: 'req-diag-503',
        route: '/api/public/clarity-chat',
        model: 'gemini-3.8-flash',
        upstreamStatus: 503,
        mappedStatus: 503,
        sdkErrorName: 'ApiError',
        errorCategory: 'upstream_unavailable',
        retryAttempt: 1,
        willRetry: true,
      });
      expect(typeof parsedLog.elapsedMs).toBe('number');

      const serializedLogs = loggedLines.join('\n');
      expect(serializedLogs).not.toContain('AIzaSyTEST');
      expect(serializedLogs).not.toContain(sensitiveClientText);
    } finally {
      logSpy.mockRestore();
      if (server) {
        await new Promise<void>((resolve) => server!.close(() => resolve()));
      }
    }
  });
});
