// frontend/src/config.js
// Central API client for all frontend requests

import { toast } from 'sonner';

export const API_BASE_URL =
  import.meta.env.VITE_API_URL || 'http://localhost:8000';

// ── Token-refresh coordination ──────────────────────────────────────────
// One refresh at a time: concurrent callers share the same in-flight promise,
// which resolves to a plain {ok, status, accessToken} object (never a Response,
// whose body can only be read once). Rotated tokens are stored here, in one
// place. A failed refresh backs off for 30s so we never spam /auth/refresh.
let _refreshInFlight = null;
let _refreshFailedUntil = 0;
function _refreshBlockedUntil() {
  return Date.now() < _refreshFailedUntil;
}
function _storeTokens(access, refresh) {
  if (access) {
    localStorage.setItem('polynous_token', access);
    window.__POLYNOUS_ACCESS_TOKEN__ = access;
  }
  if (refresh) {
    localStorage.setItem('polynous_refresh_token', refresh);
    window.__POLYNOUS_REFRESH_TOKEN__ = refresh;
  }
}
async function _sharedRefresh() {
  if (_refreshInFlight) return _refreshInFlight;
  // The stored refresh token goes in a Bearer header too, because browsers that
  // block the cross-site refresh cookie would otherwise sign the user out.
  const stored = localStorage.getItem('polynous_refresh_token') || window.__POLYNOUS_REFRESH_TOKEN__ || '';
  _refreshInFlight = fetch(`${API_BASE_URL}/auth/refresh`, {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json', ...(stored ? { Authorization: `Bearer ${stored}` } : {}) },
  })
    .then(async (res) => {
      if (!res.ok) {
        _refreshFailedUntil = Date.now() + 30000;
        return { ok: false, status: res.status, accessToken: null };
      }
      const data = await res.json().catch(() => ({}));
      _storeTokens(data.access_token, data.refresh_token);
      return { ok: !!data.access_token, status: res.status, accessToken: data.access_token || null };
    })
    // Network error / server down (e.g. a redeploy): NOT an expired session.
    .catch(() => ({ ok: false, status: 0, accessToken: null }))
    .finally(() => { _refreshInFlight = null; });
  return _refreshInFlight;
}

/** True only when the server definitively rejected the refresh token. */
function _sessionTrulyExpired(result) {
  return result && (result.status === 401 || result.status === 403);
}

/** Refresh the session now. Returns the shared result object. */
export function refreshSession() {
  return _sharedRefresh();
}

function _tokenExpiresInMs(token) {
  try {
    const payload = JSON.parse(atob(token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')));
    return payload.exp * 1000 - Date.now();
  } catch {
    return Infinity; // not a JWT (e.g. guest token): leave it alone
  }
}

/**
 * Access token that is valid for at least the next 2 minutes, refreshing first
 * if needed. Use this for raw fetch/EventSource calls (the research and debate
 * streams): an expired token there makes the backend treat the run as a guest,
 * so it never reaches the user's history, graph, memory or analytics.
 */
export async function getValidToken() {
  const token = localStorage.getItem('polynous_token') || window.__POLYNOUS_ACCESS_TOKEN__ || '';
  if (!token || token.startsWith('guest_')) return token;
  if (_tokenExpiresInMs(token) > 120000) return token;
  const result = await _sharedRefresh();
  return (result && result.accessToken) || token;
}

function _expireSession() {
  try {
    toast.error('Session expired', {
      id: 'session-expired',
      description: 'Please sign in again to continue.',
    });
  } catch (_) { /* toast host may not be mounted yet */ }
  localStorage.removeItem('polynous_token');
  localStorage.removeItem('polynous_refresh_token');
  localStorage.removeItem('polynous_user');
  delete window.__POLYNOUS_ACCESS_TOKEN__;
  delete window.__POLYNOUS_REFRESH_TOKEN__;
  setTimeout(() => { if (!window.location.pathname.startsWith('/auth')) window.location.href = '/auth'; }, 1100);
}
export { _expireSession as expireSession };

/**
 * Wrapper around fetch that:
 * - uses the correct API base URL
 * - attaches the JWT access token automatically
 * - sends cookies (refresh_token) cross‑site
 * - silently refreshes the access token on 401
 * - handles 500 errors gracefully
 */
export async function apiFetch(url, options = {}) {
  const token = await getValidToken();

  const headers = {
    'Content-Type': 'application/json',
    ...(options.headers || {}),
  };

  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }

  try {
    // First attempt
    let response = await fetch(`${API_BASE_URL}${url}`, {
      ...options,
      headers,
      credentials: 'include', // required for cross‑site cookie
    });

    // Guests can't make authed calls — never try to refresh/logout them.
    const isGuest = (token || '').startsWith('guest_');

    // If 401 and we had a real token, try refreshing it. Concurrent 401s share a
    // single in-flight refresh, and a recent failure is cached briefly, so we
    // never spam /auth/refresh (which produced a wall of console 401s).
    if (response.status === 401 && token && !isGuest && !_refreshBlockedUntil()) {
      const result = await _sharedRefresh();
      if (result.ok) {
        headers['Authorization'] = `Bearer ${result.accessToken}`;
        response = await fetch(`${API_BASE_URL}${url}`, {
          ...options,
          headers,
          credentials: 'include',
        });
      } else if (_sessionTrulyExpired(result)) {
        // Only a definitive 401/403 from /auth/refresh signs the user out.
        // A network error or 5xx (e.g. the API redeploying) keeps the session.
        _expireSession();
        throw new Error('Session expired');
      }
    }

    // Handle 500 errors
    if (response.status === 500) {
      const errorData = await response.json().catch(() => ({}));
      const errorMessage = errorData.message || errorData.detail || 'Internal server error';
      throw new Error(errorMessage);
    }

    return response;
    
  } catch (error) {
    // Network errors (offline, DNS failure, etc.)
    if (error.name === 'TypeError' && error.message === 'Failed to fetch') {
      console.error('Network error - backend may be offline');
      try { toast.error('Connection problem', { id: 'net-offline', description: 'Cannot reach the server. Check your connection and try again.' }); } catch (_) {}
      throw new Error('Unable to connect to server. Please check your connection.');
    }
    throw error;
  }
}

/**
 * Helper: Get current auth token
 */
export function getAuthToken() {
  return window.__POLYNOUS_ACCESS_TOKEN__ || localStorage.getItem('polynous_token') || '';
}

/**
 * Helper: Check if user is authenticated
 */
export function isAuthenticated() {
  return !!getAuthToken();
}

/**
 * Helper: Clear all auth data and redirect to login
 */
export function logout() {
  localStorage.clear();
  delete window.__POLYNOUS_ACCESS_TOKEN__;
  delete window.__POLYNOUS_REFRESH_TOKEN__;
  window.location.href = '/auth';
}