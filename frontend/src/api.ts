const TOKEN_KEY = 'sic_auth_token';

let activeRequests = 0;

function emitLoading() {
  window.dispatchEvent(new CustomEvent('sic:loading', { detail: activeRequests > 0 }));
}

export function getToken(): string | null {
  return localStorage.getItem(TOKEN_KEY);
}

export function setToken(token: string) {
  localStorage.setItem(TOKEN_KEY, token);
}

export function clearToken() {
  localStorage.removeItem(TOKEN_KEY);
}

export async function apiFetch<T = unknown>(url: string, options: RequestInit = {}): Promise<T> {
  activeRequests += 1;
  emitLoading();

  try {
    const token = getToken();
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      ...(options.headers as Record<string, string> | undefined),
    };
    if (token) {
      headers.Authorization = `Bearer ${token}`;
    }

    const res = await fetch(url, { ...options, headers });
    if (res.status === 401) {
      clearToken();
      window.dispatchEvent(new Event('sic:unauthorized'));
    }
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error((data as { error?: string }).error || `Error ${res.status}`);
    }
    return data as T;
  } finally {
    activeRequests = Math.max(0, activeRequests - 1);
    emitLoading();
  }
}
