import type { ApiErrorBody } from '@dev-cockpit/shared';

export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
  ) {
    super(message);
  }
}

async function request<T>(method: string, url: string, body?: unknown, signal?: AbortSignal): Promise<T> {
  const response = await fetch(url, {
    method,
    headers: body === undefined ? undefined : { 'content-type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
    signal,
  });
  if (!response.ok) {
    const parsed = (await response.json().catch(() => null)) as ApiErrorBody | null;
    throw new ApiError(
      response.status,
      parsed?.error.code ?? 'unknown',
      parsed?.error.message ?? response.statusText,
    );
  }
  return (await response.json()) as T;
}

/** An optional `signal` aborts the request; the promise then rejects with an AbortError. */
export const api = {
  get: <T>(url: string, signal?: AbortSignal) => request<T>('GET', url, undefined, signal),
  post: <T>(url: string, body?: unknown, signal?: AbortSignal) => request<T>('POST', url, body, signal),
  patch: <T>(url: string, body: unknown, signal?: AbortSignal) => request<T>('PATCH', url, body, signal),
  put: <T>(url: string, body: unknown, signal?: AbortSignal) => request<T>('PUT', url, body, signal),
  delete: <T>(url: string, signal?: AbortSignal) => request<T>('DELETE', url, undefined, signal),
};
