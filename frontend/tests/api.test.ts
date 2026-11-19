import { beforeEach, describe, expect, it, vi } from 'vitest';
import axios, { AxiosError, type AxiosAdapter, type InternalAxiosRequestConfig } from 'axios';


let store: Map<string, string>;
const installStorage = () => {
  store = new Map();
  vi.stubGlobal('localStorage', {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => { store.set(k, String(v)); },
    removeItem: (k: string) => { store.delete(k); },
  });
};

type ApiModule = typeof import('../src/lib/api');

const openTab = async (): Promise<ApiModule> => {
  vi.resetModules();
  return import('../src/lib/api');
};

const respond = (config: InternalAxiosRequestConfig, status: number, data: unknown = {}) => {
  if (status >= 400) {
    const res = { status, data, statusText: '', headers: {}, config };
    return Promise.reject(new AxiosError(`HTTP ${status}`, String(status), config, null, res));
  }
  return Promise.resolve({ status, data, statusText: 'OK', headers: {}, config });
};

const backend = (validAccess: () => string, statusFor?: (url: string) => number): AxiosAdapter =>
  (config) => {
    const forced = statusFor?.(config.url ?? '');
    if (forced) return respond(config, forced);
    const auth = String(config.headers?.Authorization ?? '');
    return respond(config, auth === `Bearer ${validAccess()}` ? 200 : 401, { data: 'ok' });
  };

const rotatingRefresh = () => {
  const live = new Set(['rt1']);
  let n = 1;
  const calls: string[] = [];
  const post = vi.spyOn(axios, 'post').mockImplementation(async (_url, body) => {
    const rt = (body as { refreshToken: string }).refreshToken;
    calls.push(rt);
    await new Promise((r) => setTimeout(r, 5));
    if (!live.delete(rt)) {
      throw new AxiosError('HTTP 401', '401', undefined, null,
        { status: 401, data: {}, statusText: '', headers: {}, config: {} as InternalAxiosRequestConfig });
    }
    n += 1;
    live.add(`rt${n}`);
    return { data: { data: { token: `at${n}`, refreshToken: `rt${n}` } } };
  });
  return { post, calls, current: () => `at${n}` };
};

beforeEach(() => {
  vi.restoreAllMocks();
  installStorage();
});

describe('api session handling', () => {
  it('refreshes an expired token once and retries the request with the new one', async () => {
    const { api, tokens } = await openTab();
    tokens.set('at-expired', 'rt1');
    const server = rotatingRefresh();
    api.defaults.adapter = backend(server.current);

    const res = await api.get('/api/v1/x');
    expect(res.status).toBe(200);
    expect(server.calls).toEqual(['rt1']);
    expect(tokens.access()).toBe('at2');
    expect(tokens.refresh()).toBe('rt2');
  });

  it('shares one refresh between requests that expire together', async () => {
    const { api, tokens } = await openTab();
    tokens.set('at-expired', 'rt1');
    const server = rotatingRefresh();
    api.defaults.adapter = backend(server.current);

    const all = await Promise.all([api.get('/api/v1/x'), api.get('/api/v1/x'), api.get('/api/v1/x')]);
    expect(all.map((r) => r.status)).toEqual([200, 200, 200]);
    expect(server.calls).toEqual(['rt1']);
  });

  it('signs out when the refresh itself is refused', async () => {
    const { api, tokens, onAuthFailure } = await openTab();
    tokens.set('at-expired', 'rt-revoked');
    rotatingRefresh();
    api.defaults.adapter = backend(() => 'never');
    const signedOut = vi.fn();
    onAuthFailure(signedOut);

    await expect(api.get('/api/v1/x')).rejects.toMatchObject({ response: { status: 401 } });
    expect(signedOut).toHaveBeenCalledTimes(1);
    expect(tokens.access()).toBeNull();
    expect(tokens.refresh()).toBeNull();
  });

  it('does not refresh on a 403 (a real permission refusal)', async () => {
    const { api, tokens } = await openTab();
    tokens.set('at1', 'rt1');
    const server = rotatingRefresh();
    api.defaults.adapter = backend(() => 'at1', () => 403);

    await expect(api.get('/api/v1/x')).rejects.toMatchObject({ response: { status: 403 } });
    expect(server.calls).toEqual([]);
    expect(tokens.refresh()).toBe('rt1');
  });

  it('retries at most once, even if the retried request is refused again', async () => {
    const { api, tokens } = await openTab();
    tokens.set('at-expired', 'rt1');
    const server = rotatingRefresh();
    api.defaults.adapter = backend(() => 'never');

    await expect(api.get('/api/v1/x')).rejects.toMatchObject({ response: { status: 401 } });
    expect(server.calls).toEqual(['rt1']);
  });

  it('never tries to refresh a failed login', async () => {
    const { api, tokens } = await openTab();
    tokens.set('at1', 'rt1');
    const server = rotatingRefresh();
    api.defaults.adapter = backend(() => 'x', (url) => (url.startsWith('/api/auth/login') ? 401 : 0));

    await expect(api.post('/api/auth/login', {})).rejects.toMatchObject({ response: { status: 401 } });
    expect(server.calls).toEqual([]);
  });

  it('two tabs refreshing at the same moment do not sign each other out', async () => {
    const tabA = await openTab();
    const tabB = await openTab();
    tabA.tokens.set('at-expired', 'rt1');
    const server = rotatingRefresh();
    tabA.api.defaults.adapter = backend(server.current);
    tabB.api.defaults.adapter = backend(server.current);

    const [a, b] = await Promise.allSettled([tabA.api.get('/api/v1/x'), tabB.api.get('/api/v1/x')]);

    expect(server.calls).toEqual(['rt1', 'rt1']);
    expect(a.status === 'fulfilled' || b.status === 'fulfilled').toBe(true);
    expect(store.get('finotero_refresh_token')).toBe('rt2');
    expect(b.status).toBe('fulfilled');
  });

  it('errorMessage prefers the backend message, then explains a dead server', async () => {
    const { errorMessage } = await openTab();
    const cfg = {} as InternalAxiosRequestConfig;
    const withBody = new AxiosError('x', '400', cfg, null,
      { status: 400, data: { message: 'Company name is required' }, statusText: '', headers: {}, config: cfg });
    expect(errorMessage(withBody)).toBe('Company name is required');
    expect(errorMessage(new AxiosError('Network Error', 'ERR_NETWORK', cfg))).toMatch(/Cannot reach the server/);
    expect(errorMessage(new Error(''), 'fallback')).toBe('fallback');
  });
});

describe('errorMessage', () => {
  const axiosError = (status: number, data: unknown) => {
    const config = { headers: {} } as InternalAxiosRequestConfig;
    return new AxiosError(`Request failed with status code ${status}`, String(status), config, null,
      { status, data, statusText: '', headers: {}, config });
  };

  it('explains a CORS rejection instead of a bare 403', async () => {
    installStorage();
    vi.stubGlobal('window', { location: { origin: 'https://crm.example.com' } });
    const { errorMessage } = await openTab();
    const msg = errorMessage(axiosError(403, 'Invalid CORS request'));
    expect(msg).toContain('CORS_ALLOWED_ORIGINS');
    expect(msg).toContain('https://crm.example.com');
  });

  it('explains a 413 from the proxy', async () => {
    installStorage();
    const { errorMessage } = await openTab();
    expect(errorMessage(axiosError(413, '<html>413 Request Entity Too Large</html>'))).toContain('10 MB');
  });

  it('still prefers the server message for an ordinary 403', async () => {
    installStorage();
    const { errorMessage } = await openTab();
    expect(errorMessage(axiosError(403, { message: 'Access denied' }))).toBe('Access denied');
  });
});
