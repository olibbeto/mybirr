export type State = { error?: string; ok?: string; otpEmail?: string };
type DbError = { code?: string; message: string } | null;

export function dbState(error: DbError, ok: string): State {
  if (!error) return { ok };
  if (error.code === 'P0001') return { error: error.message };
  if (error.code === '23505') return { error: 'You already have one with that name.' };
  if (error.code === '23503') return { error: 'This is still used by transactions, so it cannot be removed.' };
  console.error(error);
  return { error: 'Could not save. Check the values and try again.' };
}
