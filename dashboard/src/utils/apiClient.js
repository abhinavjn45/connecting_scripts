/**
 * Centralized API Client for the Connecting Scripts Dashboard.
 *
 * Usage:
 *   import api from "@/utils/apiClient";
 *   const data = await api.get("/api/profile");
 *   const data = await api.post("/api/invoices", { client_id: 1 });
 *
 * Why use this instead of raw fetch()?
 * 1. Automatically sends credentials: include so the HttpOnly auth cookie is
 *    always attached - no need to remember this on every call.
 * 2. Automatically sends X-Requested-With: XMLHttpRequest which enables the
 *    backend CSRF layer-2 defence (MED-03).
 * 3. Automatically sets Content-Type: application/json for POST/PUT bodies.
 * 4. Centralizes error handling - a single place to add logging, retry logic, etc.
 */

const BASE_URL = process.env.NEXT_PUBLIC_API_URL || 'http://127.0.0.1:5000';

const DEFAULT_HEADERS = {
  'Content-Type': 'application/json',
  'X-Requested-With': 'XMLHttpRequest',
};

async function request(method, path, body = null, customOptions = {}) {
  const url = path.startsWith('http') ? path : `${BASE_URL}${path}`;

  const options = {
    method,
    credentials: 'include',
    headers: {
      ...DEFAULT_HEADERS,
      ...customOptions.headers,
    },
    ...customOptions,
  };

  if (body && (method === 'POST' || method === 'PUT' || method === 'PATCH' || method === 'DELETE')) {
    options.body = JSON.stringify(body);
  }

  const response = await fetch(url, options);
  return response;
}

const api = {
  get:    (path, options = {}) => request('GET', path, null, options),
  post:   (path, body, options = {}) => request('POST', path, body, options),
  put:    (path, body, options = {}) => request('PUT', path, body, options),
  patch:  (path, body, options = {}) => request('PATCH', path, body, options),
  delete: (path, body, options = {}) => request('DELETE', path, body, options),
};

export default api;
