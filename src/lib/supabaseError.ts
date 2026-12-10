export function formatFriendlySupabaseError(err: unknown): string {
  if (!err) return 'An unexpected database error occurred.';

  const rawMessage =
    err instanceof Error
      ? err.message
      : typeof err === 'object' && err !== null && 'message' in err
        ? String((err as { message?: unknown }).message)
        : String(err);

  const lower = rawMessage.toLowerCase();

  if (lower.includes('row-level security') || lower.includes('permission denied')) {
    return 'Permission denied while accessing your ClarityFlow records. Ensure your email is verified and you are signed in to the right account.';
  }
  if (lower.includes('jwt expired') || lower.includes('invalid jwt')) {
    return 'Your authentication session expired. Please sign in again.';
  }
  if (lower.includes('failed to fetch') || lower.includes('networkerror')) {
    return 'Unable to reach Supabase. Check your internet connection and Supabase configuration.';
  }
  if (lower.includes('relation') && lower.includes('does not exist')) {
    return 'Supabase database tables are not initialized yet. Run supabase/migrations/001_initial_schema.sql in your Supabase SQL Editor.';
  }

  return rawMessage || 'An unexpected database error occurred.';
}
