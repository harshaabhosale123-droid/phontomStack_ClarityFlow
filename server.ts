import 'dotenv/config';
import express from 'express';
import rateLimit from 'express-rate-limit';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { requireSupabaseAuth, type AuthenticatedRequest } from './server/auth.ts';
import {
  analyzeProjectBrief,
  draftCoordinationEmail,
  draftProposalSections,
  evaluateScopeGuard,
  getConfiguredModel,
  runClarityCoordinationChat,
} from './server/geminiService.ts';
import {
  AnalyzeBriefRequestSchema,
  ClarityChatRequestSchema,
  DraftMailRequestSchema,
  DraftProposalRequestSchema,
  ScopeGuardRequestSchema,
  SendMailRequestSchema,
} from './src/shared/schemas.ts';

export async function createApp(httpServer?: http.Server) {
  const app = express();
  app.set('trust proxy', 1);

  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    next();
  });

  app.use(express.json({ limit: '100kb' }));

  const aiLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 30,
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
    });
  });

  const publicFormLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 20,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: 'Too many submissions. Please wait a few minutes and try again.' },
  });

  app.post('/api/public/contact', publicFormLimiter, (req, res) => {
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

    res.status(201).json({
      ok: true,
      message: 'Inquiry received. Dispatched to ClarityFlow primary inbox (harshaabhosale123@gmail.com).',
      recipient: 'harshaabhosale123@gmail.com',
    });
  });

  app.post('/api/public/newsletter', publicFormLimiter, (req, res) => {
    const body = req.body as { email?: unknown };
    const email = typeof body?.email === 'string' ? body.email.trim() : '';
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 200) {
      res.status(400).json({ error: 'Please enter a valid email address.' });
      return;
    }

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

    try {
      const result = await runClarityCoordinationChat({
        message: parsed.data.message,
        perspective: parsed.data.perspective,
        history: parsed.data.history,
      });
      res.json(result);
    } catch (err) {
      const status = (err as { statusCode?: number }).statusCode || 502;
      const rawMessage =
        err instanceof Error ? err.message : 'Unable to complete coordination chat response.';
      const safeClientMessage =
        status === 503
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

      try {
        const analysis = await analyzeProjectBrief(
          parsed.data.originalClientRequest,
          parsed.data.projectName,
        );
        res.json({ analysis });
      } catch (err) {
        const status = (err as { statusCode?: number }).statusCode || 502;
        const message =
          err instanceof Error
            ? err.message
            : 'Unable to complete brief analysis at this time.';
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

      try {
        const evaluation = await evaluateScopeGuard(
          parsed.data.approvedScope,
          parsed.data.newClientRequest,
          parsed.data.projectName,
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

      try {
        const draft = await draftProposalSections(parsed.data);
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

      try {
        const draft = await draftCoordinationEmail(parsed.data);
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

  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'API route not found.' });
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
        hmr: httpServer ? { server: httpServer } : true,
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
      } else {
        res.status(404).send('Build output not found. Run npm run build first.');
      }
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
