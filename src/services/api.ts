/**
 * Centralized API Service for Bussy Bee
 * Automatically resolves and normalizes backend base URL from Vite environment variables.
 */

const getApiBaseUrl = (): string => {
  // Check for standard VITE_API_URL or legacy VITE_API_BASE_URL
  const rawUrl = (
    import.meta.env.VITE_API_URL ||
    import.meta.env.VITE_API_BASE_URL ||
    ''
  ).trim();

  if (rawUrl) {
    // Strip trailing slashes
    const sanitized = rawUrl.replace(/\/+$/, '');
    // Ensure /api path is present
    return sanitized.endsWith('/api') ? sanitized : `${sanitized}/api`;
  }

  // Safe development fallback: ONLY used during local `vite dev`
  if (import.meta.env.DEV) {
    return 'http://localhost:5035/api';
  }

  // In production builds when no environment variable is provided,
  // use relative '/api' endpoint rather than failing or targeting localhost
  return '/api';
};

export const API_BASE_URL = getApiBaseUrl();

export interface ApiResponse<T> {
  success: boolean;
  count?: number;
  data: T;
  error?: string;
  message?: string;
}

// Generic Request Helper
async function request<T>(endpoint: string, options: RequestInit = {}): Promise<T> {
  const normalizedEndpoint = endpoint.startsWith('/') ? endpoint : `/${endpoint}`;
  const url = `${API_BASE_URL}${normalizedEndpoint}`;

  // Retrieve auth token if stored
  const token = typeof window !== 'undefined'
    ? localStorage.getItem('bussy_bee_auth_token')
    : null;

  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...((options.headers as Record<string, string>) || {}),
  };

  try {
    const response = await fetch(url, {
      ...options,
      headers,
    });

    let json: any = {};
    const text = await response.text();
    if (text) {
      try {
        json = JSON.parse(text);
      } catch {
        json = { error: text };
      }
    }

    if (!response.ok) {
      throw new Error(json.error || json.message || `HTTP error! Status: ${response.status}`);
    }

    return json.data !== undefined ? json.data : json;
  } catch (error) {
    console.error(`[API Error] Request to ${endpoint} failed:`, error);
    throw error;
  }
}

// Customers API
export const CustomersApi = {
  getAll: () => request<any[]>('/customers'),
  getById: (id: string) => request<any>(`/customers/${id}`),
  create: (data: any) => request<any>('/customers', { method: 'POST', body: JSON.stringify(data) }),
  update: (id: string, data: any) => request<any>(`/customers/${id}`, { method: 'PUT', body: JSON.stringify(data) }),
  delete: (id: string) => request<any>(`/customers/${id}`, { method: 'DELETE' }),
};

// Companies API
export const CompaniesApi = {
  getAll: () => request<any[]>('/companies'),
  getById: (id: string) => request<any>(`/companies/${id}`),
  create: (data: any) => request<any>('/companies', { method: 'POST', body: JSON.stringify(data) }),
  update: (id: string, data: any) => request<any>(`/companies/${id}`, { method: 'PUT', body: JSON.stringify(data) }),
  delete: (id: string) => request<any>(`/companies/${id}`, { method: 'DELETE' }),
};

// Products API
export const ProductsApi = {
  getAll: () => request<any[]>('/products'),
  getById: (id: string) => request<any>(`/products/${id}`),
  create: (data: any) => request<any>('/products', { method: 'POST', body: JSON.stringify(data) }),
  update: (id: string, data: any) => request<any>(`/products/${id}`, { method: 'PUT', body: JSON.stringify(data) }),
  delete: (id: string) => request<any>(`/products/${id}`, { method: 'DELETE' }),
};

// Particulars API
export const ParticularsApi = {
  getAll: (customerName?: string) =>
    request<any[]>(`/particulars${customerName && customerName !== 'ALL' ? `?customerName=${encodeURIComponent(customerName)}` : ''}`),
  getNextBillNo: () => request<{ nextBillNo: string }>('/particulars/next-bill-no'),
  getById: (id: string) => request<any>(`/particulars/${id}`),
  create: (data: any) => request<any>('/particulars', { method: 'POST', body: JSON.stringify(data) }),
  update: (id: string, data: any) => request<any>(`/particulars/${id}`, { method: 'PUT', body: JSON.stringify(data) }),
  delete: (id: string) => request<any>(`/particulars/${id}`, { method: 'DELETE' }),
  uploadPdf: (id: string, pdfData: string, pdfName: string) =>
    request<any>(`/particulars/${id}/pdf`, {
      method: 'POST',
      body: JSON.stringify({ pdfData, pdfName }),
    }),
  deletePdf: (id: string) =>
    request<any>(`/particulars/${id}/pdf`, {
      method: 'DELETE',
    }),
};

// Account / Ledger API
export const AccountsApi = {
  getAll: (customerName?: string) =>
    request<any[]>(`/accounts${customerName && customerName !== 'ALL' ? `?customerName=${encodeURIComponent(customerName)}` : ''}`),
  addCredit: (data: {
    customerId?: string;
    customerName: string;
    companyName?: string;
    creditAmount: string | number;
    date: string;
    paymentMode?: string;
    paymentType?: string;
    transferredTo?: string;
    reference?: string;
    notes?: string;
  }) => request<any>('/accounts/credit', { method: 'POST', body: JSON.stringify(data) }),
  delete: (id: string) => request<any>(`/accounts/${id}`, { method: 'DELETE' }),
};

// Auth API
export const AuthApi = {
  login: (credentials: { username: string; password: string; role?: string }) =>
    request<{ token: string; user: { username: string; role: string } }>('/auth/login', {
      method: 'POST',
      body: JSON.stringify(credentials),
    }),
  getMe: () => request<any>('/auth/me'),
  getUsers: () => request<any[]>('/auth/users'),
  updateUser: (role: 'admin' | 'superadmin', data: { username?: string; password?: string }) =>
    request<{ success: boolean; message: string; data: any }>(`/auth/users/${role}`, {
      method: 'PUT',
      body: JSON.stringify(data),
    }),
};

// System Settings API
export const SettingsApi = {
  getSettings: () => request<Record<string, any>>('/settings'),
  updateSettings: (settings: Record<string, any>) =>
    request<{ success: boolean; message: string; data: Record<string, any> }>('/settings', {
      method: 'PUT',
      body: JSON.stringify(settings),
    }),
};

// Health Check API
export const HealthApi = {
  check: () => request<{ status: string; message: string; timestamp: string }>('/health'),
};

export interface WhatsAppStatusResponse {
  status: 'disconnected' | 'connecting' | 'qr' | 'pairing' | 'connected';
  qrDataUrl: string | null;
  pairingCode: string | null;
  pairingPhone: string | null;
  connectedPhone: string | null;
  connectedName: string | null;
  lastError: string | null;
}

// Direct WhatsApp Connection & Sending API (Baileys)
export const WhatsAppApi = {
  getStatus: () => request<WhatsAppStatusResponse>('/whatsapp/status'),
  connect: () => request<WhatsAppStatusResponse>('/whatsapp/connect', { method: 'POST' }),
  pair: (phone: string) =>
    request<WhatsAppStatusResponse>('/whatsapp/pair', {
      method: 'POST',
      body: JSON.stringify({ phone }),
    }),
  disconnect: () => request<WhatsAppStatusResponse>('/whatsapp/disconnect', { method: 'POST' }),
  send: (data: { phone: string; text: string; pdfBase64?: string; fileName?: string }) =>
    request<{ sent: boolean; notConnected?: boolean; jid?: string; error?: string }>('/whatsapp/send', {
      method: 'POST',
      body: JSON.stringify(data),
    }),
};
