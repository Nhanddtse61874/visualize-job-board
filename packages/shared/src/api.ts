export interface ApiErrorBody {
  error: { code: string; message: string };
}

export interface HealthResponse {
  status: 'ok';
  version: string;
  demo: boolean;
  /** Address the server listens on, e.g. `127.0.0.1:4000`. */
  address: string;
  /** The frozen "current time" of demo mode (ISO); null when the real clock is used. */
  now: string | null;
}
