export const API_URL = import.meta.env.VITE_API_URL as string;

if (!API_URL) {
  throw new Error('Missing VITE_API_URL environment variable');
}

export class ApiError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

export function getStoredToken(): string | null {
  return localStorage.getItem('ss_token');
}

export function setStoredToken(token: string | null): void {
  if (token) {
    localStorage.setItem('ss_token', token);
  } else {
    localStorage.removeItem('ss_token');
  }
}

export async function apiFetch<T>(
  path: string,
  options: RequestInit = {}
): Promise<T> {
  const token = getStoredToken();
  const headers = new Headers(options.headers);
  if (token) {
    headers.set('Authorization', `Bearer ${token}`);
  }
  if (!(options.body instanceof FormData) && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  let response: Response;
  try {
    response = await fetch(`${API_URL}${path}`, {
      ...options,
      headers,
    });
  } catch {
    throw new ApiError(0, 'Unable to reach the server. Please check your connection.');
  }

  if (!response.ok) {
    let detail = `Request failed (${response.status})`;
    try {
      const errData = await response.json();
      if (typeof errData.detail === 'string') {
        detail = errData.detail;
      } else if (Array.isArray(errData.detail) && errData.detail[0]?.msg) {
        detail = errData.detail[0].msg;
      }
    } catch {
      // keep default message
    }
    throw new ApiError(response.status, detail);
  }

  if (response.status === 204) {
    return undefined as T;
  }
  return response.json() as Promise<T>;
}
