import CryptoJS from 'crypto-js';
import type { Order, OrderStatus, Role, User, WeChatAccount } from './types';

type ApiEnvelope<T> = {
  code: number;
  success: boolean;
  message: string;
  data: T;
};

const rawBase = (import.meta.env.VITE_API_BASE_URL || '/api/v1').trim();
const BASE = rawBase.replace(/\/+$/, '');

/** 401 时同步清空 React 登录态（由 App 注册），避免与 localStorage 不一致导致路由闪烁 */
let onUnauthorized: (() => void) | null = null;
export function setUnauthorizedHandler(fn: (() => void) | null) {
  onUnauthorized = fn;
}

function getToken() {
  return localStorage.getItem('token') || '';
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers);
  if (!headers.has('Content-Type') && !(init.body instanceof FormData)) {
    headers.set('Content-Type', 'application/json');
  }
  const token = getToken();
  if (token) headers.set('Authorization', `Bearer ${token}`);

  const res = await fetch(`${BASE}${path}`, {
    ...init,
    headers,
  });

  // 统一处理 401：先清存储，再通知 React 清内存态，最后改路由
  if (res.status === 401) {
    localStorage.removeItem('token');
    localStorage.removeItem('refreshToken');
    localStorage.removeItem('user');
    localStorage.removeItem('permissions');
    try {
      onUnauthorized?.();
    } catch {
      /* ignore */
    }
    window.location.hash = '#/login';
    throw new Error('未授权/Token失效');
  }

  if (res.status === 204) {
    return null as T;
  }

  const text = await res.text();

  // 针对文件过大这种常见上传错误做一次特殊兜底识别，
  // 无论后端是否返回标准 JSON，都尽量给出明确的中文提示。
  if (res.status >= 400) {
    if (text && text.includes('File too large')) {
      throw new Error('文件过大，请删除后重新上传');
    }
  }

  if (!text) {
    // Empty body but not 204
    return null as T;
  }

  let json: ApiEnvelope<T>;
  try {
    json = JSON.parse(text);
  } catch (e) {
    throw new Error('接口返回格式错误: 无法解析 JSON');
  }

  if (!json || typeof json.code !== 'number') throw new Error('接口返回格式错误');
  if (!json.success || json.code !== 200) throw new Error(json.message || '请求失败');
  return json.data;
}

export function md5(text: string) {
  return CryptoJS.MD5(text).toString();
}

// ===== Auth =====
export const authApi = {
  async login(username: string, plainPassword: string) {
    const password = md5(plainPassword);
    return request<{
      token: string;
      refreshToken: string;
      user: {
        id: string;
        username: string;
        name: string;
        role: Role;
        avatar: string;
        phone: string;
        commissionRate: number;
      };
      permissions: string[];
    }>('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ username, password }),
    });
  },
  async logout() {
    return request<null>('/auth/logout', { method: 'POST' });
  },
  async refreshToken(refreshToken: string) {
    return request<{ token: string; refreshToken: string }>('/auth/refresh-token', {
      method: 'POST',
      body: JSON.stringify({ refreshToken }),
    });
  },
};

// ===== User =====
export const userApi = {
  async getProfile() {
    return request<User>('/user/profile', { method: 'GET' });
  },
  async updateProfile(payload: { name?: string; phone?: string; avatar?: string }) {
    return request<User>('/user/profile', { method: 'PUT', body: JSON.stringify(payload) });
  },
  async changePassword(oldPlain: string, newPlain: string) {
    return request<null>('/user/change-password', {
      method: 'PUT',
      body: JSON.stringify({ oldPassword: md5(oldPlain), newPassword: md5(newPlain) }),
    });
  },
  async myPermissions() {
    return request<string[]>('/user/my-permissions', { method: 'GET' });
  },
  async uploadAvatar(file: File) {
    const fd = new FormData();
    fd.append('avatar', file);
    return request<{ url: string }>('/user/upload/avatar', {
      method: 'POST',
      body: fd,
    });
  },

  // Admin users
  async listUsers(params?: { page?: number; limit?: number; role?: string; keyword?: string }) {
    const qs = params ? `?${new URLSearchParams(Object.entries(params).filter(([, v]) => v !== undefined) as any)}` : '';
    return request<{ list: User[]; pagination: any }>(`/users/users${qs}`, { method: 'GET' });
  },
  async createUser(payload: { username: string; passwordPlain: string; name: string; phone?: string; role?: Role; commissionRate?: number }) {
    return request<User>('/users/users', {
      method: 'POST',
      body: JSON.stringify({
        username: payload.username,
        password: md5(payload.passwordPlain),
        name: payload.name,
        phone: payload.phone,
        role: payload.role,
        commissionRate: payload.commissionRate,
      }),
    });
  },
  async updateUser(id: string, payload: { name?: string; phone?: string; role?: Role; commissionRate?: number; status?: string; passwordPlain?: string }) {
    const { passwordPlain, ...rest } = payload;
    const body: Record<string, unknown> = { ...rest };
    if (passwordPlain != null && String(passwordPlain).trim() !== '') {
      body.password = md5(passwordPlain);
    }
    return request<User>(`/users/users/${id}`, { method: 'PUT', body: JSON.stringify(body) });
  },
  /** 按件数阶梯提成（每件固定金额），仅管理员 */
  async getCommissionTiers(userId: string) {
    return request<{ id: string; minQuantity: number; maxQuantity: number | null; amountPerPiece: number }[]>(`/users/users/${userId}/commission-tiers`, { method: 'GET' });
  },
  async setCommissionTiers(userId: string, tiers: { minQuantity: number; maxQuantity?: number | null; amountPerPiece: number }[]) {
    return request<{ id: string; minQuantity: number; maxQuantity: number | null; amountPerPiece: number }[]>(`/users/users/${userId}/commission-tiers`, { method: 'PUT', body: JSON.stringify({ tiers }) });
  },
  async deleteUser(id: string) {
    return request<null>(`/users/users/${id}`, { method: 'DELETE' });
  },
};

// ===== WeChat Accounts =====
export const wechatAccountApi = {
  async list(userId?: string) {
    const qs = userId ? `?${new URLSearchParams({ userId })}` : '';
    return request<WeChatAccount[]>(`/user/wechat-accounts${qs}`, { method: 'GET' });
  },
  async create(payload: { userId?: string; wechatId: string; accountName: string }) {
    return request<WeChatAccount>('/user/wechat-accounts', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },
  async update(id: string, payload: { userId?: string; wechatId?: string; accountName?: string }) {
    return request<WeChatAccount>(`/user/wechat-accounts/${id}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
  },
  async delete(id: string) {
    return request<null>(`/user/wechat-accounts/${id}`, { method: 'DELETE' });
  },
};

// ===== Orders =====
export const orderApi = {
  async list(params?: { page?: number; limit?: number; status?: OrderStatus | string; keyword?: string; startDate?: string; endDate?: string; wechatAccountId?: string; brand?: string }) {
    const qs = params ? `?${new URLSearchParams(Object.entries(params).filter(([, v]) => v !== undefined) as any)}` : '';
    return request<{ list: Order[]; pagination: any }>(`/orders${qs}`, { method: 'GET' });
  },
  async get(id: string) {
    return request<Order & { logs?: any[]; shippingModifyLogs?: import('./types').ShippingModifyLogItem[] }>(`/orders/${id}`, { method: 'GET' });
  },
  /** 获取同客户的其他待发货订单（发货前提醒用） */
  async getSameCustomerOrders(orderId: string) {
    return request<Order[]>(`/orders/${orderId}/same-customer-orders`, { method: 'GET' });
  },
  async create(payload: {
    customerName: string;
    productName: string;
    price: number;
    quantity: number;
    notes?: string;
    images?: File[];
    wechatAccountId?: string;
    stockType?: string;
    brand?: string;
  }) {
    const fd = new FormData();
    fd.append('customerName', payload.customerName);
    fd.append('productName', payload.productName);
    fd.append('price', String(payload.price));
    fd.append('quantity', String(payload.quantity));
    if (payload.notes) fd.append('notes', payload.notes);
    // 多图上传
    if (payload.images && payload.images.length > 0) {
      payload.images.forEach((file) => {
        fd.append('images', file);
      });
    }
    if (payload.wechatAccountId) fd.append('wechatAccountId', payload.wechatAccountId);
    if (payload.stockType) fd.append('stockType', payload.stockType);
    if (payload.brand) fd.append('brand', payload.brand);
    return request<Order>('/orders', { method: 'POST', body: fd });
  },
  async update(
    id: string,
    payload: any,
    files?: {
      trackingImage?: File;
      paymentImage?: File;
      refundImage?: File;
      exceptionImage?: File;
      toOrderImage?: File;
      images?: File[]; // 编辑订单新增的截图
    }
  ) {
    const fd = new FormData();
    Object.entries(payload || {}).forEach(([k, v]) => {
      if (v === undefined || v === null) return;
      fd.append(k, String(v));
    });
    if (files?.trackingImage) fd.append('trackingImage', files.trackingImage);
    if (files?.paymentImage) fd.append('paymentImage', files.paymentImage);
    if (files?.refundImage) fd.append('refundImage', files.refundImage);
    if (files?.exceptionImage) fd.append('exceptionImage', files.exceptionImage);
    if (files?.toOrderImage) fd.append('toOrderImage', files.toOrderImage);
    if (files?.images && files.images.length > 0) {
      files.images.forEach((file) => fd.append('images', file));
    }
    return request<Order>(`/orders/${id}`, { method: 'PUT', body: fd });
  },
  /** 发货（仅更新状态+物流/发货图，需 order:ship 权限，供发货员使用） */
  async ship(
    id: string,
    payload: { trackingNumber?: string },
    files?: { trackingImage?: File }
  ) {
    const fd = new FormData();
    if (payload.trackingNumber != null) fd.append('trackingNumber', payload.trackingNumber);
    if (files?.trackingImage) fd.append('trackingImage', files.trackingImage);
    return request<Order>(`/orders/${id}/ship`, { method: 'PUT', body: fd });
  },
  async delete(id: string) {
    return request<null>(`/orders/${id}`, { method: 'DELETE' });
  },
  async updateCost(id: string, payload: { costPrice: number; shippingCost: number }) {
    return request<any>(`/orders/${id}/cost`, { method: 'PUT', body: JSON.stringify(payload) });
  },
  /** 管理员清零发货/凭证修改次数（超过 3 次后可清零，该订单可再修改 3 次） */
  async resetShippingModifyCount(id: string) {
    return request<Order>(`/orders/${id}/reset-shipping-modify-count`, { method: 'PUT' });
  },
  async getAlerts() {
    return request<{ exception: number; refund: number; toOrder: number }>('/orders/alerts', { method: 'GET' });
  },
  /** 订单统计：总数、待发货、已发货、已结账、未结账 */
  async getStats() {
    return request<{ total: number; pendingShip: number; shipped: number; settled: number; unsettled: number }>('/orders/stats', { method: 'GET' });
  },
  async getHomeStats(range: 'today' | 'yesterday' | 'last7' | 'last30', wechatAccountId?: string) {
    const qs = new URLSearchParams({ range });
    if (wechatAccountId) qs.set('wechatAccountId', wechatAccountId);
    return request<{
      range: string;
      ordersCount: number;
      shippedCount: number;
      returnCount: number;
      refundCount: number;
      soldQuantity: number;
      soldAmount: number;
      swapQuantity: number;
      toOrderQuantity: number;
    }>(`/orders/home-stats?${qs}`, { method: 'GET' });
  },
  /** 订单结账（需 order:settle 权限） */
  async settle(id: string, payload: { settled: boolean; settledNote?: string }) {
    return request<Order>(`/orders/${id}/settle`, { method: 'PUT', body: JSON.stringify(payload) });
  },
  /** 拿货结账（需 order:settle 权限） */
  async pickupSettle(id: string, payload: { pickupSettled: boolean; pickupSettledNote?: string }) {
    return request<Order>(`/orders/${id}/pickup-settle`, { method: 'PUT', body: JSON.stringify(payload) });
  },
  async exportCount(params: { startDate?: string; endDate?: string }) {
    const qs = new URLSearchParams();
    if (params.startDate) qs.set('startDate', params.startDate);
    if (params.endDate) qs.set('endDate', params.endDate);
    return request<{ total: number }>(`/orders/export/count?${qs.toString()}`, { method: 'GET' });
  },
};

export async function fetchOrdersExportExcel(
  params: { startDate?: string; endDate?: string },
  onProgress?: (loaded: number, total: number) => void
): Promise<{ blob: Blob; filename: string }> {
  const qs = new URLSearchParams();
  if (params.startDate) qs.set('startDate', params.startDate);
  if (params.endDate) qs.set('endDate', params.endDate);
  const token = getToken();
  const res = await fetch(`${BASE}/orders/export?${qs}`, {
    method: 'GET',
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  });
  if (res.status === 401) {
    localStorage.removeItem('token');
    localStorage.removeItem('refreshToken');
    localStorage.removeItem('user');
    localStorage.removeItem('permissions');
    window.location.hash = '#/login';
    throw new Error('未授权/Token失效');
  }
  if (!res.ok) {
    const text = await res.text();
    let msg = '导出失败';
    try {
      const j = JSON.parse(text) as { message?: string };
      if (j?.message) msg = j.message;
    } catch {
      if (text) msg = text.slice(0, 200);
    }
    throw new Error(msg);
  }
  const cd = res.headers.get('Content-Disposition');
  let filename = '订单导出.xlsx';
  const star = cd?.match(/filename\*=UTF-8''([^;]+)/i);
  if (star?.[1]) {
    try {
      filename = decodeURIComponent(star[1].trim());
    } catch {
      filename = star[1].trim();
    }
  }
  const total = parseInt(res.headers.get('Content-Length') || '0', 10);
  const reader = res.body?.getReader();
  if (!reader) {
    const blob = await res.blob();
    onProgress?.(blob.size, Math.max(blob.size, 1));
    return { blob, filename };
  }
  const chunks: BlobPart[] = [];
  let loaded = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    chunks.push(value);
    loaded += value.length;
    onProgress?.(loaded, total > 0 ? total : loaded);
  }
  return { blob: new Blob(chunks), filename };
}

// ===== Finance =====
export const financeApi = {
  async stats(params?: { startDate?: string; endDate?: string }) {
    const qs = params ? `?${new URLSearchParams(Object.entries(params).filter(([, v]) => v !== undefined) as any)}` : '';
    return request<{
      totalRevenue: number;
      totalCost: number;
      totalShipping: number;
      totalCommission: number;
      totalProfit: number;
      totalOrders: number;
      chartData: Array<{ date: string; revenue: number; profit: number; orders: number }>;
    }>(`/finance/stats${qs}`, { method: 'GET' });
  },
  async records(params?: { page?: number; limit?: number; type?: string; startDate?: string; endDate?: string }) {
    const qs = params ? `?${new URLSearchParams(Object.entries(params).filter(([, v]) => v !== undefined) as any)}` : '';
    return request<{ list: any[]; pagination: any }>(`/finance/records${qs}`, { method: 'GET' });
  },
  /** 我的页面：盈利与结账统计（今日/7日/30日：盈利、成本、销售额、已结账、未结账） */
  async getProfileStats() {
    return request<{
      totalProfit: number;
      todayProfit: number;
      totalCost: number;
      todayCost: number;
      costLast7Days: number;
      costLast30Days: number;
      todayRevenue: number;
      revenueLast7Days: number;
      revenueLast30Days: number;
      settledCount: number;
      settledAmount: number;
      unsettledCount: number;
      unsettledAmount: number;
      todaySettledCount: number;
      todaySettledAmount: number;
      settledCountLast7Days: number;
      settledAmountLast7Days: number;
      settledCountLast30Days: number;
      settledAmountLast30Days: number;
      todayUnsettledCount: number;
      todayUnsettledAmount: number;
      unsettledCountLast7Days: number;
      unsettledAmountLast7Days: number;
      unsettledCountLast30Days: number;
      unsettledAmountLast30Days: number;
      profitLast7Days: number;
      profitLast30Days: number;
    }>('/finance/profile-stats', { method: 'GET' });
  },
};

// ===== Commission Rules =====
export const commissionApi = {
  async list(params?: { page?: number; limit?: number; userId?: string; isActive?: boolean }) {
    const qs = params ? `?${new URLSearchParams(Object.entries(params).filter(([, v]) => v !== undefined) as any)}` : '';
    return request<{ list: any[]; pagination: any }>(`/commission-rules${qs}`, { method: 'GET' });
  },
  async create(payload: { userIds?: string[]; minOrders?: number; maxOrders?: number; commissionRate: number; description?: string; isActive?: boolean }) {
    return request<any>('/commission-rules', { method: 'POST', body: JSON.stringify(payload) });
  },
  async update(id: string, payload: any) {
    return request<any>(`/commission-rules/${id}`, { method: 'PUT', body: JSON.stringify(payload) });
  },
  async remove(id: string) {
    return request<null>(`/commission-rules/${id}`, { method: 'DELETE' });
  },
};

// ===== System Settings =====
export const systemSettingApi = {
  async getTodayBrands() {
    return request<string[]>('/system-settings/today-brands', { method: 'GET' });
  },
  async saveTodayBrands(brands: string[]) {
    return request<null>('/system-settings/today-brands', { method: 'POST', body: JSON.stringify({ brands }) });
  },
  /** 获取发货超时异常时间（分钟） */
  async getShipExceptionTimeout() {
    return request<{ minutes: number }>('/system-settings/ship-exception-timeout', { method: 'GET' });
  },
  /** 保存发货超时异常时间（总分钟数）。也可传 { hours, minutes } 由后端合并 */
  async saveShipExceptionTimeout(payload: { minutes: number } | { hours: number; minutes: number }) {
    return request<{ minutes: number }>('/system-settings/ship-exception-timeout', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },
};

// ===== Roles & Permissions =====
export interface RoleWithPermissions {
  id: string;
  roleName: string;
  roleCode: string;
  description: string | null;
  isSystem: boolean;
  permissions: { id: string; permissionCode: string; permissionName: string; module: string; action: string }[];
}

export interface PermissionItem {
  id: string;
  permissionCode: string;
  permissionName: string;
  module: string;
  action: string;
  description: string | null;
}

export const roleApi = {
  async listRoles() {
    return request<RoleWithPermissions[]>('/roles', { method: 'GET' });
  },
  async listPermissions() {
    return request<PermissionItem[]>('/roles/permissions', { method: 'GET' });
  },
  async updateRolePermissions(roleId: string, permissionIds: string[]) {
    return request<RoleWithPermissions>(`/roles/${roleId}/permissions`, {
      method: 'PUT',
      body: JSON.stringify({ permissionIds }),
    });
  },
};
