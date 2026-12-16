export const API_BASE_URL = (
  import.meta.env.VITE_API_BASE_URL || "http://127.0.0.1:8080"
).replace(/\/+$/, "");

const API_V1 = `${API_BASE_URL}/api/v1`;

const ACCESS_TOKEN_KEY = "b2b_access_token";
const REFRESH_TOKEN_KEY = "b2b_refresh_token";
const USER_KEY = "b2b_user";

let refreshInFlight = null;
let unauthorizedHandler = null;
let sessionRefreshedHandler = null;

export function setAuthHandlers({ onUnauthorized, onSessionRefreshed } = {}) {
  unauthorizedHandler = onUnauthorized || null;
  sessionRefreshedHandler = onSessionRefreshed || null;
}

export function getAccessToken() {
  return sessionStorage.getItem(ACCESS_TOKEN_KEY) || "";
}

export function getRefreshToken() {
  return sessionStorage.getItem(REFRESH_TOKEN_KEY) || "";
}

export function getStoredUser() {
  try {
    const raw = sessionStorage.getItem(USER_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export function saveSession(payload) {
  if (!payload) return;
  const accessToken = payload.accessToken || payload.access_token || "";
  const refreshToken = payload.refreshToken || payload.refresh_token || "";
  const user = payload.user || null;

  if (accessToken) sessionStorage.setItem(ACCESS_TOKEN_KEY, accessToken);
  if (refreshToken) sessionStorage.setItem(REFRESH_TOKEN_KEY, refreshToken);
  if (user) sessionStorage.setItem(USER_KEY, JSON.stringify(user));
  sessionStorage.removeItem("demoRole");
}

export function saveStoredUser(user) {
  if (user) {
    sessionStorage.setItem(USER_KEY, JSON.stringify(user));
  }
}

export function clearSession() {
  sessionStorage.removeItem(ACCESS_TOKEN_KEY);
  sessionStorage.removeItem(REFRESH_TOKEN_KEY);
  sessionStorage.removeItem(USER_KEY);
  sessionStorage.removeItem("demoRole");
}

export function normalizeRole(role) {
  return String(role || "")
    .replace(/^ROLE_/, "")
    .trim()
    .toUpperCase();
}

export function isManagerRole(role) {
  return ["PROJECT_MANAGER", "HR", "ADMIN"].includes(normalizeRole(role));
}

export function getHomeRouteForRole(role) {
  return isManagerRole(role) ? "/manager" : "/employee";
}

export function extractErrorMessage(data, statusCode) {
  if (!data) return `Request failed (HTTP ${statusCode})`;
  if (typeof data === "string") return data;

  const pickField = (val) => {
    if (!val) return "";
    if (typeof val === "string") return val.trim();
    if (Array.isArray(val) && val.length > 0) {
      return val
        .map((item) => {
          if (typeof item === "string") return item;
          if (item && typeof item === "object") {
            const loc = Array.isArray(item.loc)
              ? item.loc.filter((p) => p !== "body").join(".")
              : "";
            const msg = item.msg || item.message || JSON.stringify(item);
            return loc ? `${loc}: ${msg}` : msg;
          }
          return String(item);
        })
        .join("; ");
    }
    if (typeof val === "object") return JSON.stringify(val);
    return String(val);
  };

  const msg =
    pickField(data.message) ||
    pickField(data.detail) ||
    pickField(data.error);

  if (msg) {
    return data.code && !msg.includes(data.code)
      ? `[${data.code}] ${msg}`
      : msg;
  }
  return `Request failed (HTTP ${statusCode})`;
}

async function parseResponseBody(response) {
  if (response.status === 204) return null;
  const text = await response.text();
  if (!text) return null;
  try {
    return JSON.parse(text);
  } catch {
    return { detail: text };
  }
}

async function refreshTokensOnce() {
  if (refreshInFlight) return refreshInFlight;

  const refreshToken = getRefreshToken();
  if (!refreshToken) {
    throw new Error("Session expired. Please sign in again.");
  }

  refreshInFlight = (async () => {
    const res = await fetch(`${API_V1}/auth/refresh`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ refreshToken }),
    });
    const data = await parseResponseBody(res);
    if (!res.ok) {
      throw new Error(extractErrorMessage(data, res.status));
    }
    saveSession(data);
    if (sessionRefreshedHandler && data?.user) {
      sessionRefreshedHandler(data.user);
    }
    return data;
  })().finally(() => {
    refreshInFlight = null;
  });

  return refreshInFlight;
}

export async function apiFetch(path, options = {}) {
  const {
    json,
    headers: customHeaders,
    skipAuthRefresh = false,
    _retried = false,
    ...restOptions
  } = options;

  const headers = new Headers(customHeaders || {});
  const token = getAccessToken();
  if (token && !headers.has("Authorization")) {
    headers.set("Authorization", `Bearer ${token}`);
  }

  let body = restOptions.body;
  if (json !== undefined) {
    headers.set("Content-Type", "application/json");
    body = JSON.stringify(json);
  }

  const normalizedPath = path.startsWith("/") ? path : `/${path}`;
  let response;
  try {
    response = await fetch(`${API_V1}${normalizedPath}`, {
      ...restOptions,
      headers,
      body,
    });
  } catch (networkErr) {
    const err = new Error(
      `Cannot reach API Gateway at ${API_BASE_URL}. Ensure services are running.`
    );
    err.status = 0;
    err.cause = networkErr;
    throw err;
  }

  const isAuthEndpoint =
    normalizedPath.startsWith("/auth/login") ||
    normalizedPath.startsWith("/auth/register") ||
    normalizedPath.startsWith("/auth/refresh");

  if (
    response.status === 401 &&
    !_retried &&
    !skipAuthRefresh &&
    !isAuthEndpoint &&
    getRefreshToken()
  ) {
    try {
      await refreshTokensOnce();
      return apiFetch(path, {
        ...options,
        _retried: true,
      });
    } catch (refreshErr) {
      clearSession();
      if (unauthorizedHandler) unauthorizedHandler();
      const err = new Error(refreshErr.message || "Session expired.");
      err.status = 401;
      throw err;
    }
  }

  const data = await parseResponseBody(response);
  if (!response.ok) {
    const message = extractErrorMessage(data, response.status);
    const err = new Error(message);
    err.status = response.status;
    err.code = data?.code || null;
    err.data = data;
    throw err;
  }

  return data;
}

export const authApi = {
  login: (email, password, role) =>
    apiFetch("/auth/login", {
      method: "POST",
      json: role ? { email, password, role } : { email, password },
      skipAuthRefresh: true,
    }),
  register: ({ username, email, password, fullName, employeeId, role }) =>
    apiFetch("/auth/register", {
      method: "POST",
      json: {
        username: username || undefined,
        email,
        password,
        fullName,
        employeeId: employeeId || undefined,
        role: role || "EMPLOYEE",
      },
      skipAuthRefresh: true,
    }),
  me: () => apiFetch("/auth/me"),
  refresh: (refreshToken) =>
    apiFetch("/auth/refresh", {
      method: "POST",
      json: { refreshToken },
      skipAuthRefresh: true,
    }),
  logout: (refreshToken) =>
    apiFetch("/auth/logout", {
      method: "POST",
      json: refreshToken ? { refreshToken } : undefined,
      skipAuthRefresh: true,
    }),
};

export const profileApi = {
  getMe: () => apiFetch("/profiles/me"),
  createOwn: (payload) =>
    apiFetch("/profiles/employees", {
      method: "POST",
      json: payload,
    }),
  updateMe: (payload) =>
    apiFetch("/profiles/me", {
      method: "PATCH",
      json: payload,
    }),
  uploadResumeFile: (file, selfIntroClaim) => {
    const formData = new FormData();
    formData.append("file", file);
    if (selfIntroClaim && selfIntroClaim.trim()) {
      formData.append("selfIntroClaim", selfIntroClaim.trim());
    }
    return apiFetch("/profiles/me/resume", {
      method: "POST",
      body: formData,
    });
  },
  uploadResumeText: (rawResumeText, selfIntroClaim) =>
    apiFetch("/profiles/me/resume", {
      method: "POST",
      json: {
        rawResumeText,
        selfIntroClaim: selfIntroClaim?.trim() || undefined,
      },
    }),
  listEmployees: ({ availabilityStatus, verifiedOnly } = {}) => {
    const params = new URLSearchParams();
    if (availabilityStatus && availabilityStatus !== "ALL") {
      params.set("availabilityStatus", availabilityStatus);
    }
    if (verifiedOnly) {
      params.set("verifiedOnly", "true");
    }
    const qs = params.toString();
    return apiFetch(`/profiles/employees${qs ? `?${qs}` : ""}`);
  },
  getEmployee: (employeeId) =>
    apiFetch(`/profiles/employees/${encodeURIComponent(employeeId)}`),
  updateAvailability: (employeeId, availabilityStatus) =>
    apiFetch(
      `/profiles/employees/${encodeURIComponent(employeeId)}/availability`,
      {
        method: "PATCH",
        json: { availabilityStatus },
      }
    ),
};

export const jobApi = {
  listJobs: (statusFilter) => {
    const qs = statusFilter
      ? `?status=${encodeURIComponent(statusFilter)}`
      : "";
    return apiFetch(`/jobs${qs}`);
  },
  getJob: (jobId) => apiFetch(`/jobs/${encodeURIComponent(jobId)}`),
  createJob: (payload) =>
    apiFetch("/jobs", {
      method: "POST",
      json: payload,
    }),
  updateJob: (jobId, payload) =>
    apiFetch(`/jobs/${encodeURIComponent(jobId)}`, {
      method: "PATCH",
      json: payload,
    }),
  publishJob: (jobId) =>
    apiFetch(`/jobs/${encodeURIComponent(jobId)}/publish`, {
      method: "POST",
    }),
  closeJob: (jobId) =>
    apiFetch(`/jobs/${encodeURIComponent(jobId)}/close`, {
      method: "POST",
    }),
  apply: (jobId, coverNote = "") =>
    apiFetch(`/jobs/${encodeURIComponent(jobId)}/applications`, {
      method: "POST",
      json: { coverNote },
    }),
  myApplications: () => apiFetch("/applications/me"),
  withdrawApplication: (appId) =>
    apiFetch(`/applications/${encodeURIComponent(appId)}/withdraw`, {
      method: "POST",
    }),
  jobApplications: (jobId) =>
    apiFetch(`/jobs/${encodeURIComponent(jobId)}/applications`),
  updateApplicationStatus: (appId, status) =>
    apiFetch(`/applications/${encodeURIComponent(appId)}/status`, {
      method: "PATCH",
      json: { status },
    }),
  runRecommendations: (jobId, options = { topK: 10, verifiedOnly: false }) =>
    apiFetch(`/jobs/${encodeURIComponent(jobId)}/recommendations/run`, {
      method: "POST",
      json: options,
    }),
  getRecommendations: (jobId) =>
    apiFetch(`/jobs/${encodeURIComponent(jobId)}/recommendations`),
};

export const aiApi = {
  employeeAssist: (question) =>
    apiFetch("/ai/employee/assist", {
      method: "POST",
      json: { question },
    }),
  jobRag: (jobId, question) =>
    apiFetch("/ai/job/rag", {
      method: "POST",
      json: { jobId, question },
    }),
};

export const gatewayApi = {
  servicesHealth: () => apiFetch("/gateway/services-health"),
};
