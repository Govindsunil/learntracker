export type FilterRule =
  | string
  | number
  | boolean
  | null
  | {
      equals?: string | number | boolean | null;
      contains?: string;
      gte?: string | number;
      lte?: string | number;
    };

export interface ListOptions {
  filters?: Record<string, FilterRule>;
  search?: string;
  sort?: { field: string; ascending?: boolean }[];
  limit?: number;
}

export interface AuthUser {
  id: string;
  email: string;
}

export interface AuthResult {
  user: AuthUser;
  token: string;
}

let sessionToken: string | null = null;

export function setSessionToken(token: string | null) {
  sessionToken = token;
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`/api${path}`, {
    ...init,
    credentials: init?.credentials ?? 'omit',
    headers: {
      'Content-Type': 'application/json',
      ...(sessionToken ? { Authorization: `Bearer ${sessionToken}` } : {}),
      ...init?.headers,
    },
  });
  const payload = await response.json().catch(() => null) as { error?: string } | T | null;

  if (!response.ok) {
    const message = payload && typeof payload === 'object' && 'error' in payload
      ? payload.error
      : `API request failed (${response.status})`;
    throw new Error(message || `API request failed (${response.status})`);
  }

  return payload as T;
}

export function getCurrentUser() {
  return request<{ user: AuthUser }>('/auth/me');
}

export function getAuthSetup() {
  return request<{ requiresInitialSetup: boolean }>('/auth/setup', { credentials: 'same-origin' });
}

export function login(email: string, password: string) {
  return request<AuthResult>('/auth/login', {
    method: 'POST',
    body: JSON.stringify({ email, password }),
  });
}

export function register(email: string, password: string, setupToken: string) {
  return request<AuthResult>('/auth/register', {
    method: 'POST',
    body: JSON.stringify({ email, password, setupToken }),
  });
}

export function requestPasswordReset(email: string) {
  return request<{ message: string }>('/auth/forgot-password', {
    method: 'POST',
    body: JSON.stringify({ email }),
  });
}

export function resetPassword(token: string, password: string) {
  return request<{ message: string }>('/auth/reset-password', {
    method: 'POST',
    body: JSON.stringify({ token, password }),
  });
}

export function logout() {
  return request<{ ok: boolean }>('/auth/logout', { method: 'POST' })
    .then((result) => {
      setSessionToken(null);
      return result;
    });
}

export function list<T>(collection: string, options: ListOptions = {}) {
  const params = new URLSearchParams();
  if (options.filters) params.set('filters', JSON.stringify(options.filters));
  if (options.search) params.set('search', options.search);
  if (options.sort?.length) {
    params.set('sort', options.sort.map(({ field, ascending = true }) => `${field}:${ascending ? 'asc' : 'desc'}`).join(','));
  }
  if (options.limit !== undefined) params.set('limit', String(options.limit));

  const query = params.size ? `?${params.toString()}` : '';
  return request<T[]>(`/${encodeURIComponent(collection)}${query}`);
}

export function create<T>(collection: string, document: Partial<T>) {
  return request<T>(`/${encodeURIComponent(collection)}`, {
    method: 'POST',
    body: JSON.stringify(document),
  });
}

export function createMany<T>(collection: string, documents: Partial<T>[]) {
  return request<T[]>(`/${encodeURIComponent(collection)}`, {
    method: 'POST',
    body: JSON.stringify(documents),
  });
}

export function update<T>(collection: string, id: string, changes: Partial<T>) {
  return request<T>(`/${encodeURIComponent(collection)}/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    body: JSON.stringify(changes),
  });
}

export function remove(collection: string, id: string) {
  return request<void>(`/${encodeURIComponent(collection)}/${encodeURIComponent(id)}`, {
    method: 'DELETE',
  });
}

export function clearChatMessages() {
  return request<{ deletedCount: number }>('/chat_messages', { method: 'DELETE' });
}

export function askTutor(payload: {
  messages: { role: string; content: string }[];
  contextSubject?: string;
  contextTopic?: string;
  contextEntryIds?: string[];
}) {
  return request<{ reply: string }>('/ai-tutor', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}
