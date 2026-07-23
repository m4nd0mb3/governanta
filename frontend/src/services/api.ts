import axios, { AxiosInstance, AxiosError } from "axios";
import toast from "react-hot-toast";

const BASE_URL = import.meta.env.VITE_API_URL || "http://localhost:8000/api/v1";

const api: AxiosInstance = axios.create({
  baseURL: BASE_URL,
  headers: { "Content-Type": "application/json" },
  timeout: 15000,
});

// Attach token
api.interceptors.request.use((config) => {
  const token = localStorage.getItem("access_token");
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

// Auto refresh on 401
api.interceptors.response.use(
  (res) => res,
  async (error: AxiosError) => {
    const original = error.config as any;
    if (error.response?.status === 401 && !original._retry) {
      original._retry = true;
      const refresh = localStorage.getItem("refresh_token");
      if (refresh) {
        try {
          const { data } = await axios.post(`${BASE_URL}/auth/refresh`, { refresh_token: refresh });
          localStorage.setItem("access_token", data.access_token);
          localStorage.setItem("refresh_token", data.refresh_token);
          original.headers.Authorization = `Bearer ${data.access_token}`;
          return api(original);
        } catch {
          localStorage.clear();
          window.location.href = "/login";
        }
      }
    }
    const msg = (error.response?.data as any)?.detail || "Erro inesperado";
    toast.error(msg);
    return Promise.reject(error);
  }
);

export default api;

// ── Auth ──────────────────────────────────────────────────────────────────────
export const authApi = {
  login: (email: string, password: string) =>
    api.post("/auth/login", { email, password }),
  register: (name: string, email: string, password: string) =>
    api.post("/auth/register", { name, email, password }),
  me: () => api.get("/auth/me"),
  changePassword: (current_password: string, new_password: string) =>
    api.post("/auth/change-password", { current_password, new_password }),
  changeEmail: (new_email: string, current_password: string) =>
    api.post("/auth/change-email", { new_email, current_password }),
};

// ── Dashboard ─────────────────────────────────────────────────────────────────
export const dashboardApi = {
  stats: () => api.get("/dashboard/stats"),
};

// Rule: trailing slash ONLY on root collection/create endpoints (defined as "/" in router).
// Sub-routes (/summary, /{id}, /{id}/action, /subpath) have NO trailing slash.

// ── Transactions ──────────────────────────────────────────────────────────────
export const transactionsApi = {
  list: (params?: object) => api.get("/transactions/", { params }),
  create: (data: object) => api.post("/transactions/", data),
  update: (id: number, data: object) => api.put(`/transactions/${id}`, data),
  delete: (id: number) => api.delete(`/transactions/${id}`),
  summary: (month?: number, year?: number) =>
    api.get("/transactions/summary", { params: { month, year } }),
};

// ── Categories ────────────────────────────────────────────────────────────────
export const categoriesApi = {
  list: () => api.get("/categories/"),
  create: (data: object) => api.post("/categories/", data),
  delete: (id: number) => api.delete(`/categories/${id}`),
};

// ── Contracts ─────────────────────────────────────────────────────────────────
export const contractsApi = {
  list: (params?: object) => api.get("/contracts/", { params }),
  create: (data: object) => api.post("/contracts/", data),
  get: (id: number) => api.get(`/contracts/${id}`),
  update: (id: number, data: object) => api.put(`/contracts/${id}`, data),
  delete: (id: number) => api.delete(`/contracts/${id}`),
  listPayments: (id: number) => api.get(`/contracts/${id}/payments`),
  registerPayment: (id: number, data: object) =>
    api.post(`/contracts/${id}/payments`, data),
};

// ── Debts ─────────────────────────────────────────────────────────────────────
export const debtsApi = {
  list: (params?: object) => api.get("/debts/", { params }),
  create: (data: object) => api.post("/debts/", data),
  update: (id: number, data: object) => api.put(`/debts/${id}`, data),
  delete: (id: number) => api.delete(`/debts/${id}`),
  addPayment: (id: number, data: object) => api.post(`/debts/${id}/payments`, data),
};

// ── Events ────────────────────────────────────────────────────────────────────
export const eventsApi = {
  list: (params?: object) => api.get("/events/", { params }),
  create: (data: object) => api.post("/events/", data),
  update: (id: number, data: object) => api.put(`/events/${id}`, data),
  delete: (id: number) => api.delete(`/events/${id}`),
  complete: (id: number) => api.post(`/events/${id}/complete`),
};

// ── Properties ────────────────────────────────────────────────────────────────
export const propertiesApi = {
  list: () => api.get("/properties/"),
  create: (data: object) => api.post("/properties/", data),
  get: (id: number) => api.get(`/properties/${id}`),
  update: (id: number, data: object) => api.put(`/properties/${id}`, data),
  delete: (id: number) => api.delete(`/properties/${id}`),
  addMaintenance: (id: number, data: object) =>
    api.post(`/properties/${id}/maintenances`, data),
  uploadPhoto: (id: number, file: File) => {
    const form = new FormData();
    form.append("file", file);
    return api.post(`/properties/${id}/photos`, form, {
      headers: { "Content-Type": "multipart/form-data" },
    });
  },
};

// ── Documents ─────────────────────────────────────────────────────────────────
export const documentsApi = {
  list: (params?: object) => api.get("/documents/", { params }),
  upload: (file: File, meta: object) => {
    const form = new FormData();
    form.append("file", file);
    form.append("meta", JSON.stringify(meta));
    return api.post("/documents/", form, {
      headers: { "Content-Type": "multipart/form-data" },
    });
  },
  delete: (id: number) => api.delete(`/documents/${id}`),
  download: (id: number) => api.get(`/documents/${id}/download`, { responseType: "blob" }),
};

// ── Training ── (no root "/" route — all paths are named, no trailing slash)
export const trainingApi = {
  sessions: (params?: object) => api.get("/training/sessions", { params }),
  createSession: (data: object) => api.post("/training/sessions", data),
  updateSession: (id: number, data: object) => api.put(`/training/sessions/${id}`, data),
  completeSession: (id: number, data: object) =>
    api.post(`/training/sessions/${id}/complete`, data),
  stats: () => api.get("/training/stats"),
  weightLogs: () => api.get("/training/weight-logs"),
  addWeightLog: (data: object) => api.post("/training/weight-logs", data),
};

// ── Notifications ─────────────────────────────────────────────────────────────
export const notificationsApi = {
  list: (unreadOnly?: boolean) =>
    api.get("/notifications/", { params: { unread_only: unreadOnly } }),
  unreadCount: () => api.get("/notifications/unread-count"),
  markRead: (id: number) => api.post(`/notifications/${id}/read`),
  markAllRead: () => api.post("/notifications/mark-all-read"),
  updatePushToken: (token: string) =>
    api.post("/notifications/push-token", { expo_push_token: token }),
};

// ── Users ─────────────────────────────────────────────────────────────────────
export const usersApi = {
  list: () => api.get("/users/"),
  invite: (data: object) => api.post("/users/", data),
  update: (id: number, data: object) => api.put(`/users/${id}`, data),
  deactivate: (id: number) => api.delete(`/users/${id}`),
  updateProfile: (data: object) => api.put("/users/me", data),
};

// ── App Version ───────────────────────────────────────────────────────────────
export const appVersionApi = {
  get: () => api.get("/app/admin"),
  update: (data: object) => api.put("/app", data),
  notify: () => api.post("/app/notify"),
};
