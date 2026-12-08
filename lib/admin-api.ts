/**
 * Small client-side helpers for admin pages: one place that turns failed
 * responses into friendly messages and signals an expired session.
 */

export const SESSION_EXPIRED_EVENT = 'admin-session-expired';
export const SESSION_EXPIRED_MESSAGE = 'Session expired, sign in again';

/** fetch() that tells the admin shell when the session has expired (401). */
export async function adminFetch(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
  const res = await fetch(input, init);
  if (res.status === 401 && typeof window !== 'undefined') {
    window.dispatchEvent(new Event(SESSION_EXPIRED_EVENT));
  }
  return res;
}

/** The server's error message for a failed response, or `fallback`. */
export async function responseError(res: Response, fallback: string): Promise<string> {
  if (res.status === 401) return SESSION_EXPIRED_MESSAGE;
  try {
    const data = (await res.json()) as { error?: unknown };
    if (typeof data?.error === 'string' && data.error) return data.error;
  } catch {
    // not JSON
  }
  return fallback;
}

/** Friendly message for a thrown error from a fetch call. */
export function errorMessage(error: unknown, fallback: string): string {
  return error instanceof Error && error.message ? error.message : fallback;
}

/** GET a JSON list; throws an Error carrying a user-facing message on failure. */
export async function loadList<T>(url: string, label: string): Promise<T[]> {
  let res: Response;
  try {
    res = await adminFetch(url);
  } catch {
    throw new Error(`Couldn't load ${label}. Check your connection and try again.`);
  }
  if (!res.ok) throw new Error(await responseError(res, `Couldn't load ${label}.`));
  const data = (await res.json()) as unknown;
  return Array.isArray(data) ? (data as T[]) : [];
}
