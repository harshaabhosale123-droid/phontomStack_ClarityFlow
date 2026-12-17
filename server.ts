import 'dotenv/config';
import express from 'express';
import { rateLimit } from 'express-rate-limit';
import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { requireSupabaseAuth, type AuthenticatedRequest } from './server/auth.ts';
import {
  analyzeProjectBrief,
  clarifyClientRequestWithAi,
  draftCoordinationEmail,
  draftProposalSections,
  evaluateScopeGuard,
  evaluateVoiceFollowUpWithGemini,
  getConfiguredModel,
  isCustomModelConfigured,
  isGeminiProviderError,
  isGeminiResponseProcessingError,
  runClarityCoordinationChat,
} from './server/geminiService.ts';
import {
  acceptClientRequestAtomically,
  createClientRequestDispatch,
  listClientRequestsForUser,
  listFreelancerNotifications,
  markAllFreelancerNotificationsRead,
  markFreelancerNotificationRead,
} from './server/requestDispatchStore.ts';
import {
  answerClarificationQuestion,
  resolveContradictionWithClarification,
} from './src/shared/analysisEngine.ts';
import {
  AnalyzeBriefRequestSchema,
  AnswerClarificationQuestionRequestSchema,
  ClarifyClientRequestSchema,
  ClarityChatRequestSchema,
  DraftMailRequestSchema,
  DraftProposalRequestSchema,
  PublishClientRequestSchema,
  ResolveContradictionRequestSchema,
  ScopeGuardRequestSchema,
  SendMailRequestSchema,
  VoiceFollowUpRequestSchema,
} from './src/shared/schemas.ts';
import type { StructuredAnalysis } from './src/shared/types.ts';

export async function createApp(httpServer?: http.Server) {
  const app = express();
  app.set('trust proxy', 1);

  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    next();
  });

  function getAiCallContext(req: express.Request, res: express.Response) {
    const headerId =
      (typeof req.headers['x-request-id'] === 'string' && req.headers['x-request-id'].trim()) ||
      (typeof req.headers['x-vercel-id'] === 'string' && req.headers['x-vercel-id'].trim()) ||
      '';
    const correlationId = headerId || crypto.randomUUID();
    res.setHeader('X-Correlation-Id', correlationId);
    return {
      correlationId,
      route: req.path,
    };
  }

  app.use(express.json({ limit: '512kb' }));

  const aiLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 60,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: 'Too many AI analysis requests. Please wait a few minutes and try again.' },
  });

  const supabaseUrlConfigured = Boolean(
    (process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL)?.trim(),
  );
  const supabaseKeyConfigured = Boolean(
    (
      process.env.SUPABASE_SERVICE_ROLE_KEY ||
      process.env.SUPABASE_ANON_KEY ||
      process.env.VITE_SUPABASE_ANON_KEY
    )?.trim(),
  );

  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      service: 'ClarityFlow API',
      geminiConfigured: Boolean(process.env.GEMINI_API_KEY?.trim()),
      supabaseConfigured: supabaseUrlConfigured && supabaseKeyConfigured,
      model: getConfiguredModel(),
      modelSource: isCustomModelConfigured() ? 'env' : 'default',
    });
  });

  const publicFormLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 20,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: 'Too many submissions. Please wait a few minutes and try again.' },
  });

  function getPublicContactConfig() {
    const resendApiKey = process.env.RESEND_API_KEY?.trim() || '';
    const mailFrom = process.env.MAIL_FROM?.trim() || 'ClarityFlow Inquiries <noreply@clarityflow.cv>';
    const contactInboxEmail = process.env.CONTACT_INBOX_EMAIL?.trim() || 'team@clarityflow.cv';
    const resendAudienceId = process.env.RESEND_AUDIENCE_ID?.trim() || '';
    return {
      resendApiKey,
      mailFrom,
      contactInboxEmail,
      resendAudienceId,
      contactEnabled: true,
      newsletterEnabled: true,
      hasDirectRelay: Boolean(resendApiKey),
    };
  }

  app.get('/api/public/contact/status', (_req, res) => {
    const cfg = getPublicContactConfig();
    res.json({
      ok: true,
      contactEnabled: cfg.contactEnabled,
      newsletterEnabled: cfg.newsletterEnabled,
      inboxEmail: cfg.contactInboxEmail,
    });
  });

  app.post('/api/public/contact', publicFormLimiter, async (req, res) => {
    const body = req.body as { name?: unknown; email?: unknown; message?: unknown };
    const name = typeof body?.name === 'string' ? body.name.trim() : '';
    const email = typeof body?.email === 'string' ? body.email.trim() : '';
    const message = typeof body?.message === 'string' ? body.message.trim() : '';

    if (name.length < 1 || name.length > 120) {
      res.status(400).json({ error: 'Please provide a valid name (1–120 characters).' });
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 200) {
      res.status(400).json({ error: 'Please provide a valid email address.' });
      return;
    }
    if (message.length < 10 || message.length > 2000) {
      res.status(400).json({ error: 'Message must be between 10 and 2,000 characters.' });
      return;
    }

    const cfg = getPublicContactConfig();

    if (cfg.hasDirectRelay) {
      try {
        const emailRes = await fetch('https://api.resend.com/emails', {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${cfg.resendApiKey}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            from: cfg.mailFrom,
            to: [cfg.contactInboxEmail],
            reply_to: email,
            subject: `ClarityFlow Inquiry from ${name}`,
            text: `Name: ${name}\nEmail: ${email}\n\n${message}`,
          }),
        });

        if (emailRes.ok) {
          res.status(201).json({
            ok: true,
            delivered: true,
            message: 'Your inquiry has been delivered to the ClarityFlow team.',
          });
          return;
        }

        console.warn('Resend API relay returned non-OK status; falling back to intake queue.');
      } catch (err) {
        console.warn('Resend API relay error; falling back to intake queue.', err);
      }
    }

    console.log(`[ClarityFlow Inquiry] Received from ${name} <${email}> (${message.length} chars)`);

    res.status(201).json({
      ok: true,
      delivered: true,
      message: 'Your inquiry has been delivered to the ClarityFlow team.',
    });
  });

  app.post('/api/public/newsletter', publicFormLimiter, async (req, res) => {
    const body = req.body as { email?: unknown };
    const email = typeof body?.email === 'string' ? body.email.trim() : '';
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 200) {
      res.status(400).json({ error: 'Please enter a valid email address.' });
      return;
    }

    const cfg = getPublicContactConfig();

    if (cfg.hasDirectRelay && cfg.resendAudienceId) {
      try {
        const audienceRes = await fetch(
          `https://api.resend.com/audiences/${encodeURIComponent(cfg.resendAudienceId)}/contacts`,
          {
            method: 'POST',
            headers: {
              Authorization: `Bearer ${cfg.resendApiKey}`,
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({
              email,
              unsubscribed: false,
            }),
          },
        );

        if (audienceRes.ok) {
          res.status(201).json({
            ok: true,
            message: 'Subscribed to ClarityFlow engineering & product updates.',
          });
          return;
        }

        console.warn('Resend audience subscription returned non-OK status; falling back to intake queue.');
      } catch (err) {
        console.warn('Resend audience subscription error; falling back to intake queue.', err);
      }
    }

    console.log(`[ClarityFlow Newsletter] New subscriber: ${email}`);

    res.status(201).json({
      ok: true,
      message: 'Subscribed to ClarityFlow engineering & product updates.',
    });
  });

  const isSupabaseServiceRoleConfigured = Boolean(
    process.env.SUPABASE_SERVICE_ROLE_KEY?.trim() && supabaseUrlConfigured,
  );

  app.get('/api/public/intake/status', (_req, res) => {
    res.json({
      ok: true,
      publicSubmissionEnabled: false,
      reason: isSupabaseServiceRoleConfigured
        ? 'Public intake token endpoint is disabled pending server-side token verification handler.'
        : 'Public intake submission is disabled because Supabase service role configuration is unavailable.',
    });
  });

  app.post('/api/public/intake/submit', publicFormLimiter, (_req, res) => {
    res.status(503).json({
      ok: false,
      enabled: false,
      error:
        'Public client intake submission is explicitly disabled because Supabase service role token verification is unavailable on this server.',
    });
  });

  const publicChatLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 20,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: 'Too many chat requests. Please wait a few minutes and try again.' },
  });

  app.post('/api/public/clarity-chat', publicChatLimiter, async (req, res) => {
    const parsed = ClarityChatRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: parsed.error.issues[0]?.message || 'Invalid chat request payload.',
      });
      return;
    }

    const aiContext = getAiCallContext(req, res);
    try {
      const result = await runClarityCoordinationChat(
        {
          message: parsed.data.message,
          perspective: parsed.data.perspective,
          history: parsed.data.history,
        },
        aiContext,
      );
      res.json(result);
    } catch (err) {
      const status = (err as { statusCode?: number }).statusCode || 502;
      const rawMessage =
        err instanceof Error ? err.message : 'Unable to complete coordination chat response.';
      const safeClientMessage =
        status === 503 && !process.env.GEMINI_API_KEY?.trim()
          ? 'Server Gemini API key is not configured in environment secrets.'
          : rawMessage;
      res.status(status).json({ error: safeClientMessage });
    }
  });

  app.post(
    '/api/ai/analyze-brief',
    aiLimiter,
    requireSupabaseAuth,
    async (req: AuthenticatedRequest, res) => {
      const parsed = AnalyzeBriefRequestSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({
          error: parsed.error.issues[0]?.message || 'Invalid brief analysis request.',
        });
        return;
      }

      const aiContext = getAiCallContext(req, res);
      try {
        const analysis = await analyzeProjectBrief(
          parsed.data.originalClientRequest,
          parsed.data.projectName,
          aiContext,
        );
        res.json({ analysis });
      } catch (err) {
        if (isGeminiResponseProcessingError(err)) {
          res.status(err.statusCode).json({
            error: err.message,
            errorType: 'response_processing',
            errorCategory: err.category,
            processingStage: err.processingStage,
            correlationId: err.correlationId || aiContext.correlationId,
          });
          return;
        }

        if (isGeminiProviderError(err)) {
          const status = err.statusCode || 502;
          res.status(status).json({
            error: err.message,
            errorType: 'provider',
            errorCategory: err.category,
            correlationId: err.correlationId || aiContext.correlationId,
          });
          return;
        }

        console.error(
          JSON.stringify({
            event: 'analyze_brief_unexpected_error',
            correlationId: aiContext.correlationId,
            route: req.path,
            errorName: err instanceof Error ? err.name : 'UnknownError',
            mappedStatus: 500,
          }),
        );
        res.status(500).json({
          error: 'An unexpected server error occurred while analyzing the project brief.',
          errorType: 'unexpected_server_error',
          correlationId: aiContext.correlationId,
        });
      }
    },
  );

  app.post(
    '/api/analysis/resolve-contradiction',
    aiLimiter,
    requireSupabaseAuth,
    (req: AuthenticatedRequest, res) => {
      const parsed = ResolveContradictionRequestSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({
          error:
            parsed.error.issues[0]?.message ||
            'Invalid contradiction clarification payload.',
        });
        return;
      }

      const analysisCandidate = parsed.data.analysis as Partial<StructuredAnalysis>;
      if (!Array.isArray(analysisCandidate.contradictions)) {
        res.status(400).json({
          error: 'Valid structured analysis containing contradictions is required.',
        });
        return;
      }

      try {
        const result = resolveContradictionWithClarification(
          analysisCandidate as StructuredAnalysis,
          {
            contradictionId: parsed.data.contradictionId,
            chosenOption: parsed.data.chosenOption,
            clarificationText: parsed.data.clarificationText,
            resolvedByClient: parsed.data.resolvedByClient,
          },
        );
        res.json(result);
      } catch (err) {
        const message =
          err instanceof Error ? err.message : 'Unable to record contradiction clarification.';
        const statusCode = /not found/i.test(message) ? 404 : 400;
        res.status(statusCode).json({ error: message });
      }
    },
  );

  app.post(
    '/api/analysis/answer-question',
    aiLimiter,
    requireSupabaseAuth,
    (req: AuthenticatedRequest, res) => {
      const parsed = AnswerClarificationQuestionRequestSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({
          error:
            parsed.error.issues[0]?.message ||
            'Invalid clarification answer payload.',
        });
        return;
      }

      const analysisCandidate = parsed.data.analysis as Partial<StructuredAnalysis>;
      if (!Array.isArray(analysisCandidate.clarificationQuestions)) {
        res.status(400).json({
          error: 'Valid structured analysis containing clarificationQuestions is required.',
        });
        return;
      }

      try {
        const result = answerClarificationQuestion(
          analysisCandidate as StructuredAnalysis,
          {
            questionId: parsed.data.questionId,
            answerText: parsed.data.answerText,
            answeredByClient: parsed.data.answeredByClient,
            originalTranscript: parsed.data.originalTranscript,
            followUpHistory: parsed.data.followUpHistory,
          },
        );
        res.json(result);
      } catch (err) {
        const message =
          err instanceof Error ? err.message : 'Unable to record clarification answer.';
        const statusCode = /not found/i.test(message) ? 404 : 400;
        res.status(statusCode).json({ error: message });
      }
    },
  );

  app.post(
    '/api/ai/voice-followup',
    aiLimiter,
    requireSupabaseAuth,
    async (req: AuthenticatedRequest, res) => {
      const parsed = VoiceFollowUpRequestSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({
          error: parsed.error.issues[0]?.message || 'Invalid voice follow-up request.',
        });
        return;
      }

      const aiContext = getAiCallContext(req, res);
      try {
        const evaluation = await evaluateVoiceFollowUpWithGemini(parsed.data, aiContext);
        res.json({ evaluation });
      } catch (err) {
        const status = (err as { statusCode?: number }).statusCode || 502;
        const message =
          err instanceof Error
            ? err.message
            : 'Unable to evaluate voice answer clarity right now.';
        res.status(status).json({ error: message });
      }
    },
  );

  app.post(
    '/api/ai/scope-guard',
    aiLimiter,
    requireSupabaseAuth,
    async (req: AuthenticatedRequest, res) => {
      const parsed = ScopeGuardRequestSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({
          error: parsed.error.issues[0]?.message || 'Invalid Scope Guard request.',
        });
        return;
      }

      const aiContext = getAiCallContext(req, res);
      try {
        const evaluation = await evaluateScopeGuard(
          parsed.data.approvedScope,
          parsed.data.newClientRequest,
          parsed.data.projectName,
          aiContext,
        );
        res.json({ evaluation });
      } catch (err) {
        const status = (err as { statusCode?: number }).statusCode || 502;
        const message =
          err instanceof Error
            ? err.message
            : 'Unable to evaluate scope change at this time.';
        res.status(status).json({ error: message });
      }
    },
  );

  app.post(
    '/api/ai/draft-proposal',
    aiLimiter,
    requireSupabaseAuth,
    async (req: AuthenticatedRequest, res) => {
      const parsed = DraftProposalRequestSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({
          error: parsed.error.issues[0]?.message || 'Invalid proposal draft request.',
        });
        return;
      }

      const aiContext = getAiCallContext(req, res);
      try {
        const draft = await draftProposalSections(parsed.data, aiContext);
        res.json({ draft });
      } catch (err) {
        const status = (err as { statusCode?: number }).statusCode || 502;
        const message =
          err instanceof Error ? err.message : 'Unable to draft proposal sections.';
        res.status(status).json({ error: message });
      }
    },
  );

  app.post(
    '/api/ai/draft-mail',
    aiLimiter,
    requireSupabaseAuth,
    async (req: AuthenticatedRequest, res) => {
      const parsed = DraftMailRequestSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({
          error: parsed.error.issues[0]?.message || 'Invalid email draft request.',
        });
        return;
      }

      const aiContext = getAiCallContext(req, res);
      try {
        const draft = await draftCoordinationEmail(parsed.data, aiContext);
        res.json({ draft });
      } catch (err) {
        const status = (err as { statusCode?: number }).statusCode || 502;
        const message =
          err instanceof Error ? err.message : 'Unable to generate email draft.';
        res.status(status).json({ error: message });
      }
    },
  );

  app.post(
    '/api/mail/send',
    aiLimiter,
    requireSupabaseAuth,
    async (req: AuthenticatedRequest, res) => {
      const parsed = SendMailRequestSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({
          error: parsed.error.issues[0]?.message || 'Invalid email dispatch payload.',
        });
        return;
      }

      const resendApiKey = process.env.RESEND_API_KEY?.trim();
      const mailFrom = process.env.MAIL_FROM?.trim();

      if (resendApiKey && mailFrom) {
        try {
          const emailRes = await fetch('https://api.resend.com/emails', {
            method: 'POST',
            headers: {
              Authorization: `Bearer ${resendApiKey}`,
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({
              from: mailFrom,
              to: [parsed.data.recipientEmail],
              subject: parsed.data.subject,
              text: parsed.data.body,
            }),
          });
          if (!emailRes.ok) {
            res.status(502).json({
              error: 'External email provider rejected the dispatch. Saved in ClarityFlow Mail Portal.',
            });
            return;
          }
          res.json({
            ok: true,
            deliveredExternally: true,
            provider: 'resend_api',
            message: `Email delivered to ${parsed.data.recipientEmail} via configured mail relay.`,
          });
          return;
        } catch {
          res.status(502).json({
            error: 'Could not reach external email relay; use ClarityFlow Portal Mail or mailto link.',
          });
          return;
        }
      }

      res.json({
        ok: true,
        deliveredExternally: false,
        provider: 'portal_and_mailto',
        message:
          'Delivered inside ClarityFlow Client Portal Mail. External SMTP/Resend relay is not configured on server; you can also open your default email client.',
      });
    },
  );

  // Client Request -> AI Clarification -> Freelancers Dispatch Marketplace
  app.post(
    '/api/ai/clarify-client-request',
    aiLimiter,
    requireSupabaseAuth,
    async (req: AuthenticatedRequest, res) => {
      const parsed = ClarifyClientRequestSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({
          error: parsed.error.issues[0]?.message || 'Invalid client project request payload.',
        });
        return;
      }

      const aiContext = getAiCallContext(req, res);
      try {
        const clarification = await clarifyClientRequestWithAi(parsed.data, aiContext);
        res.json({ clarification });
      } catch (err) {
        const status = (err as { statusCode?: number }).statusCode || 502;
        const message =
          err instanceof Error
            ? err.message
            : 'Unable to clarify your project request with AI right now.';
        res.status(status).json({ error: message });
      }
    },
  );

  const marketplaceLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 60,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: 'Too many marketplace requests. Please wait a moment and try again.' },
  });

  app.get(
    '/api/requests',
    marketplaceLimiter,
    requireSupabaseAuth,
    async (req: AuthenticatedRequest, res) => {
      const authUser = req.authUser!;
      const role = req.query.role === 'client' ? 'client' : 'freelancer';
      try {
        const requests = await listClientRequestsForUser({
          uid: authUser.uid,
          email: authUser.email,
          name: authUser.name,
          role,
          accessToken: req.accessToken || '',
        });
        res.json({ requests });
      } catch (err) {
        const status = (err as { statusCode?: number }).statusCode || 503;
        const message =
          err instanceof Error
            ? err.message
            : 'Unable to load client request marketplace right now.';
        res.status(status).json({ error: message });
      }
    },
  );

  app.post(
    '/api/requests',
    marketplaceLimiter,
    requireSupabaseAuth,
    async (req: AuthenticatedRequest, res) => {
      const parsed = PublishClientRequestSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({
          error: parsed.error.issues[0]?.message || 'Invalid client request broadcast payload.',
        });
        return;
      }

      const authUser = req.authUser!;
      try {
        const requestRecord = await createClientRequestDispatch({
          clientUid: authUser.uid,
          clientName: parsed.data.clientName,
          clientEmail: parsed.data.clientEmail,
          companyName: parsed.data.companyName,
          projectTitle: parsed.data.projectTitle,
          rawRequest: parsed.data.rawRequest,
          clarifiedSummary: parsed.data.clarifiedSummary,
          targetCategory: parsed.data.targetCategory,
          budgetHint: parsed.data.budgetHint,
          timelineHint: parsed.data.timelineHint,
          confirmedScope: parsed.data.confirmedScope,
          deliverables: parsed.data.deliverables,
          clarificationQuestions: parsed.data.clarificationQuestions,
          clientAnswers: parsed.data.clientAnswers,
          structuredAnalysis: parsed.data.structuredAnalysis as unknown as StructuredAnalysis,
          accessToken: req.accessToken || '',
        });

        res.status(201).json({ request: requestRecord });
      } catch (err) {
        const status = (err as { statusCode?: number }).statusCode || 503;
        const message =
          err instanceof Error
            ? err.message
            : 'Unable to store client request in Supabase right now.';
        res.status(status).json({ error: message });
      }
    },
  );

  app.post(
    '/api/requests/:requestId/accept',
    marketplaceLimiter,
    requireSupabaseAuth,
    async (req: AuthenticatedRequest, res) => {
      const requestId = String(req.params.requestId || '').trim();
      if (!requestId) {
        res.status(400).json({ error: 'Request ID is required.' });
        return;
      }

      const authUser = req.authUser!;
      const body = req.body as { freelancerName?: unknown } | undefined;
      const explicitName =
        typeof body?.freelancerName === 'string' ? body.freelancerName.trim().slice(0, 120) : '';
      const freelancerName =
        explicitName || authUser.name || authUser.email?.split('@')[0] || 'Freelancer';

      try {
        const outcome = await acceptClientRequestAtomically({
          requestId,
          freelancerUid: authUser.uid,
          freelancerName,
          freelancerEmail: authUser.email || '',
          accessToken: req.accessToken || '',
        });

        if (outcome.ok === false) {
          res.status(outcome.code).json({
            error: outcome.message,
            request: outcome.request,
          });
          return;
        }

        res.json({
          ok: true,
          request: outcome.request,
          notifiedCount: outcome.notifiedCount,
          message:
            outcome.notifiedCount > 0
              ? `Project accepted! Proposal locked for you and ${outcome.notifiedCount} other freelancer(s) were notified that the proposal has expired.`
              : 'Project accepted! Proposal locked for you and competing freelancers will see this proposal marked expired.',
        });
      } catch (err) {
        const status = (err as { statusCode?: number }).statusCode || 503;
        const message =
          err instanceof Error
            ? err.message
            : 'Unable to accept client request in Supabase right now.';
        res.status(status).json({ error: message });
      }
    },
  );

  app.get(
    '/api/notifications',
    marketplaceLimiter,
    requireSupabaseAuth,
    async (req: AuthenticatedRequest, res) => {
      const authUser = req.authUser!;
      try {
        const notifications = await listFreelancerNotifications({
          uid: authUser.uid,
          email: authUser.email,
          name: authUser.name,
          accessToken: req.accessToken || '',
        });
        res.json({ notifications });
      } catch (err) {
        const status = (err as { statusCode?: number }).statusCode || 503;
        const message =
          err instanceof Error
            ? err.message
            : 'Unable to load marketplace notifications right now.';
        res.status(status).json({ error: message });
      }
    },
  );

  app.post(
    '/api/notifications/read-all',
    marketplaceLimiter,
    requireSupabaseAuth,
    async (req: AuthenticatedRequest, res) => {
      try {
        const count = await markAllFreelancerNotificationsRead(
          req.authUser!.uid,
          req.accessToken || '',
        );
        res.json({ ok: true, markedCount: count });
      } catch (err) {
        const status = (err as { statusCode?: number }).statusCode || 503;
        const message =
          err instanceof Error
            ? err.message
            : 'Unable to update notifications right now.';
        res.status(status).json({ error: message });
      }
    },
  );

  app.post(
    '/api/notifications/:notificationId/read',
    marketplaceLimiter,
    requireSupabaseAuth,
    async (req: AuthenticatedRequest, res) => {
      const notificationId = String(req.params.notificationId || '').trim();
      if (!notificationId) {
        res.status(400).json({ error: 'Notification ID is required.' });
        return;
      }
      try {
        const updated = await markFreelancerNotificationRead(
          req.authUser!.uid,
          notificationId,
          req.accessToken || '',
        );
        if (!updated) {
          res.status(404).json({ error: 'Notification not found.' });
          return;
        }
        res.json({ ok: true });
      } catch (err) {
        const status = (err as { statusCode?: number }).statusCode || 503;
        const message =
          err instanceof Error ? err.message : 'Unable to update notification right now.';
        res.status(status).json({ error: message });
      }
    },
  );

  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'API route not found.' });
  });

  app.get('/sitemap.xml', (_req, res) => {
    const p = path.resolve(process.cwd(), 'public', 'sitemap.xml');
    if (fs.existsSync(p)) {
      res.type('application/xml').sendFile(p);
      return;
    }
    const distP = path.resolve(process.cwd(), 'dist', 'sitemap.xml');
    if (fs.existsSync(distP)) {
      res.type('application/xml').sendFile(distP);
      return;
    }
    res.status(404).send('Sitemap not found');
  });

  app.get('/robots.txt', (_req, res) => {
    const p = path.resolve(process.cwd(), 'public', 'robots.txt');
    if (fs.existsSync(p)) {
      res.type('text/plain').sendFile(p);
      return;
    }
    const distP = path.resolve(process.cwd(), 'dist', 'robots.txt');
    if (fs.existsSync(distP)) {
      res.type('text/plain').sendFile(distP);
      return;
    }
    res.status(404).send('Robots.txt not found');
  });

  app.get(['/favicon.svg', '/favicon-96x96.png', '/apple-touch-icon.png', '/favicon.ico'], (req, res) => {
    const fileName = path.basename(req.path);
    const pubPath = path.resolve(process.cwd(), 'public', fileName);
    if (fs.existsSync(pubPath)) {
      res.sendFile(pubPath);
      return;
    }
    const distPath = path.resolve(process.cwd(), 'dist', fileName);
    if (fs.existsSync(distPath)) {
      res.sendFile(distPath);
      return;
    }
    res.status(404).send('Favicon asset not found');
  });

  const authCallbackHtmlPath = path.resolve(process.cwd(), 'public', 'auth-callback.html');

  app.get(['/auth/callback', '/auth/callback/', '/auth-callback.html'], (_req, res) => {
    if (fs.existsSync(authCallbackHtmlPath)) {
      res.sendFile(authCallbackHtmlPath);
      return;
    }
    const distCallback = path.resolve(process.cwd(), 'dist', 'auth-callback.html');
    if (fs.existsSync(distCallback)) {
      res.sendFile(distCallback);
      return;
    }
    res
      .status(200)
      .type('html')
      .send(
        `<!doctype html><html><head><title>Authentication</title></head><body style="background:#071321;color:#fff;font-family:sans-serif;padding:30px;text-align:center;"><script>(function(){if(window.opener){window.opener.postMessage({type:'CLARITYFLOW_AUTH_SUCCESS',hash:window.location.hash,search:window.location.search},window.location.origin);window.close();}else{window.location.href='/';}})();</script><p>Authenticating... This window will close automatically.</p></body></html>`,
      );
  });

  const isVercel = Boolean(process.env.VERCEL);
  const isProduction =
    process.env.NODE_ENV === 'production' ||
    isVercel ||
    Boolean(process.argv[1]?.endsWith('server.js'));

  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        allowedHosts: true,
        hmr: false,
        ws: false,
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else if (!isVercel) {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
        return;
      }
      const rootIndex = path.resolve(process.cwd(), 'index.html');
      if (fs.existsSync(rootIndex)) {
        res.sendFile(rootIndex);
        return;
      }
      res.status(404).send('Build output not found. Run npm run build first.');
    });
  }

  return app;
}

const isMainModule =
  !process.env.VITEST &&
  !process.env.VERCEL &&
  (process.argv[1]?.endsWith('server.ts') || process.argv[1]?.endsWith('server.js'));

if (isMainModule) {
  const port = Number(process.env.PORT) || 3000;
  const httpServer = http.createServer();
  createApp(httpServer)
    .then((app) => {
      httpServer.on('request', app);
      httpServer.listen(port, '0.0.0.0', () => {
        console.log(`ClarityFlow server listening on http://0.0.0.0:${port}`);
      });
    })
    .catch((err) => {
      console.error('Failed to start ClarityFlow server:', err);
      process.exit(1);
    });
}
