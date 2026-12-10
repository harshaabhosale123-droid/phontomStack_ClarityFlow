import { createClient } from '@supabase/supabase-js';
import type { NextFunction, Request, Response } from 'express';

export interface VerifiedAuthUser {
  uid: string;
  email?: string;
  emailVerified: boolean;
}

export interface AuthenticatedRequest extends Request {
  authUser?: VerifiedAuthUser;
}

function getSupabaseServerConfig(): { url: string; apiKey: string } {
  const url = (process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || '').trim();
  const apiKey = (
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    process.env.SUPABASE_ANON_KEY ||
    process.env.VITE_SUPABASE_ANON_KEY ||
    ''
  ).trim();
  return { url, apiKey };
}

export async function verifySupabaseAccessToken(token: string): Promise<VerifiedAuthUser> {
  const { url, apiKey } = getSupabaseServerConfig();
  if (!url || !apiKey) {
    throw new Error('Supabase URL or API key is not configured on the server.');
  }

  const parts = token.split('.');
  if (parts.length !== 3) {
    throw new Error('Malformed authentication token.');
  }

  const client = createClient(url, apiKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
  });

  const { data, error } = await client.auth.getUser(token);
  if (error || !data.user) {
    throw new Error(error?.message || 'Invalid or expired authentication session.');
  }

  const user = data.user;
  const emailVerified = Boolean(user.email_confirmed_at || user.confirmed_at);

  return {
    uid: user.id,
    email: user.email,
    emailVerified,
  };
}

export async function requireSupabaseAuth(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction,
): Promise<void> {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Authentication required. Please sign in to ClarityFlow.' });
    return;
  }

  const token = authHeader.slice('Bearer '.length).trim();
  if (!token || token.length > 8192) {
    res.status(401).json({ error: 'Invalid authentication token.' });
    return;
  }

  try {
    const user = await verifySupabaseAccessToken(token);
    if (!user.emailVerified) {
      res.status(403).json({
        error: 'Please verify your email address before running AI analysis.',
      });
      return;
    }
    req.authUser = user;
    next();
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Invalid authentication session.';
    res.status(401).json({ error: message });
  }
}
