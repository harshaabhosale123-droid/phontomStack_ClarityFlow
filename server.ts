import 'dotenv/config';
import express from 'express';
import rateLimit from 'express-rate-limit';
import fs from 'node:fs';
import path from 'node:path';
import { requireFirebaseAuth, type AuthenticatedRequest } from './server/auth.ts';
import {
  analyzeProjectBrief,
  draftProposalSections,
  evaluateScopeGuard,
  getConfiguredModel,
} from './server/geminiService.ts';
import {
  AnalyzeBriefRequestSchema,
  DraftProposalRequestSchema,
  ScopeGuardRequestSchema,
} from './src/shared/schemas.ts';

export async function createApp() {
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

  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      service: 'ClarityFlow API',
      geminiConfigured: Boolean(process.env.GEMINI_API_KEY?.trim()),
      model: getConfiguredModel(),
    });
  });

  app.post(
    '/api/ai/analyze-brief',
    aiLimiter,
    requireFirebaseAuth,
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
    requireFirebaseAuth,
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
    requireFirebaseAuth,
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

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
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
  (process.argv[1]?.endsWith('server.ts') || process.argv[1]?.endsWith('server.js'));

if (isMainModule) {
  const port = Number(process.env.PORT) || 3000;
  createApp()
    .then((app) => {
      app.listen(port, '0.0.0.0', () => {
        console.log(`ClarityFlow server listening on http://0.0.0.0:${port}`);
      });
    })
    .catch((err) => {
      console.error('Failed to start ClarityFlow server:', err);
      process.exit(1);
    });
}
