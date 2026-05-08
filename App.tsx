import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { HashRouter, Routes, Route, Navigate } from 'react-router-dom';
import { Layout } from './components/Layout';
import { Dashboard } from './views/Dashboard';
import { OrderUpload, OrderList, type DateRangeFilter } from './views/OrderManagement';
import { ReturnsList } from './views/ReturnsList';
import { FinanceView } from './views/Finance';
import { Profile } from './views/Profile';
import { UserManagement } from './views/UserManagement';
import { WeChatAdmin } from './views/WeChatAdmin';
import { RoleManagement } from './views/RoleManagement';
import { User, Role, Order, OrderStatus } from './types';
import { Lock, Eye, EyeOff } from 'lucide-react';
import { authApi, orderApi, userApi, setUnauthorizedHandler } from './api';
import { RefreshAlertsContext } from './context/RefreshAlertsContext';
import { ORDER_LIST_RESTORE_KEY, type OrderListRestoreV1 } from './constants';
import { CustomDialogProvider, DialogContextCapture } from './components/CustomDialog';

// ── Login Component ─────────────────────────────────────────
const Login: React.FC<{ onLogin: () => void | Promise<void> }> = ({ onLogin }) => {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    try {
      setLoading(true);
      const result = await authApi.login(username, password);
      localStorage.setItem('token', result.token);
      localStorage.setItem('refreshToken', result.refreshToken);
      localStorage.setItem('user', JSON.stringify(result.user));
      localStorage.setItem('permissions', JSON.stringify(result.permissions || []));
      await onLogin();
    } catch (err: any) {
      setError(err?.message || '账号或密码错误，请重试');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-blue-50 to-indigo-100 flex items-center justify-center p-4">
      <div className="w-full max-w-sm">
        {/* Logo */}
        <div className="text-center mb-8">
          <div className="inline-flex items-center justify-center w-16 h-16 bg-blue-600 rounded-2xl shadow-lg mb-4">
            <Lock className="w-8 h-8 text-white" />
          </div>
          <h1 className="text-2xl font-bold text-gray-900">老张代购管理</h1>
          <p className="text-sm text-gray-500 mt-1">请登录以继续使用</p>
        </div>

        {/* Card */}
        <div className="bg-white rounded-3xl shadow-xl p-8 space-y-5">
          {error && (
            <div className="bg-red-50 border border-red-100 text-red-700 text-sm rounded-xl px-4 py-3">
              {error}
            </div>
          )}
          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="block text-xs font-semibold text-gray-500 uppercase mb-1.5">用户名</label>
              <input
                type="text"
                required
                autoComplete="username"
                className="form-input"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="请输入用户名"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-gray-500 uppercase mb-1.5">密码</label>
              <div className="relative">
                <input
                  type={showPassword ? 'text' : 'password'}
                  required
                  autoComplete="current-password"
                  className="form-input pr-11"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="请输入密码"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 transition-colors"
                >
                  {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                </button>
              </div>
            </div>
            <button
              type="submit"
              disabled={loading}
              className="w-full py-3.5 rounded-2xl bg-blue-600 text-white font-semibold text-base shadow-sm active:bg-blue-700 disabled:opacity-60 disabled:cursor-not-allowed mt-2"
            >
              {loading ? (
                <span className="flex items-center justify-center gap-2">
                  <span className="inline-block w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                  登录中…
                </span>
              ) : '登录'}
            </button>
          </form>
        </div>
        <p className="text-center text-xs text-gray-400 mt-6">© 2024 老张代购管理系统</p>
      </div>
    </div>
  );
};

// --- Main App ---

function getStoredPermissions(): string[] {
  try {
    const raw = localStorage.getItem('permissions');
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

/** 无「首页」权限时，返回应跳转的默认 tab 路径（按：订单 → 添加 → 发货 → 我的） */
function getDefaultTab(permissions: string[]): string {
  if (permissions.includes('order:view')) return '/orders';
  if (permissions.includes('order:add')) return '/upload';
  if (permissions.includes('order:ship')) return '/delivery';
  return '/profile';
}

const App: React.FC = () => {
  const [user, setUser] = useState<User | null>(null);
  const [permissions, setPermissions] = useState<string[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [users, setUsers] = useState<User[]>([]);
  const [authInitializing, setAuthInitializing] = useState(true);
  const [refreshAlertsTrigger, setRefreshAlertsTrigger] = useState(0);
  const refreshAlerts = useCallback(() => setRefreshAlertsTrigger((t) => t + 1), []);
  const [orderDateRange, setOrderDateRange] = useState<{ startDate?: string; endDate?: string }>({});
  const orderDateRangeRef = useRef<{ startDate?: string; endDate?: string }>({});
  const [orderPage, setOrderPage] = useState(1);
  const [orderHasMore, setOrderHasMore] = useState(true);
  const [orderLoadingMore, setOrderLoadingMore] = useState(false);
  const [orderWechatFilter, setOrderWechatFilter] = useState<string>('');
  const [orderBrandFilter, setOrderBrandFilter] = useState<string>('');
  const ORDER_PAGE_SIZE = 100;
  const orderPageRef = useRef(1);
  const orderWechatFilterRef = useRef('');
  const orderBrandFilterRef = useRef('');
  useEffect(() => {
    orderPageRef.current = orderPage;
  }, [orderPage]);
  useEffect(() => {
    orderWechatFilterRef.current = orderWechatFilter;
  }, [orderWechatFilter]);
  useEffect(() => {
    orderBrandFilterRef.current = orderBrandFilter;
  }, [orderBrandFilter]);

  const persistOrderListPagination = useCallback(() => {
    const dr = orderDateRangeRef.current;
    const payload: OrderListRestoreV1 = {
      v: 1,
      orderPage: orderPageRef.current,
      startDate: dr.startDate,
      endDate: dr.endDate,
      wechat: orderWechatFilterRef.current || '',
      brand: orderBrandFilterRef.current || '',
    };
    try {
      sessionStorage.setItem(ORDER_LIST_RESTORE_KEY, JSON.stringify(payload));
    } catch {
      /* quota */
    }
  }, []);

  useEffect(() => {
    const onHidden = () => {
      if (document.visibilityState === 'hidden') persistOrderListPagination();
    };
    const onPageHide = () => persistOrderListPagination();
    document.addEventListener('visibilitychange', onHidden);
    window.addEventListener('pagehide', onPageHide);
    return () => {
      document.removeEventListener('visibilitychange', onHidden);
      window.removeEventListener('pagehide', onPageHide);
    };
  }, [persistOrderListPagination]);

  const clearSession = useCallback(() => {
    setUser(null);
    setPermissions([]);
    setOrders([]);
    setUsers([]);
    try {
      sessionStorage.removeItem(ORDER_LIST_RESTORE_KEY);
    } catch {
      /* ignore */
    }
  }, []);

  useEffect(() => {
    setUnauthorizedHandler(() => {
      clearSession();
    });
    return () => setUnauthorizedHandler(null);
  }, [clearSession]);

  /** 启动：仅当存在 token 时用接口校验会话，不信任本地缓存的 user JSON */
  useEffect(() => {
    let cancelled = false;
    (async () => {
      const token = localStorage.getItem('token');
      if (!token) {
        setAuthInitializing(false);
        return;
      }
      try {
        const me = await userApi.getProfile();
        if (cancelled) return;
        setUser(me);
        localStorage.setItem('user', JSON.stringify(me));
        const perms = await userApi.myPermissions().catch(() => getStoredPermissions());
        const permList = Array.isArray(perms) ? perms : getStoredPermissions();
        localStorage.setItem('permissions', JSON.stringify(permList));
        setPermissions(permList);
        if (permList.includes('user:view')) {
          try {
            const usersRes = await userApi.listUsers({ page: 1, limit: 100 });
            if (!cancelled) setUsers(usersRes.list || []);
          } catch {
            if (!cancelled) setUsers([]);
          }
        } else if (!cancelled) {
          setUsers([]);
        }
        let restore: OrderListRestoreV1 | null = null;
        try {
          const raw = sessionStorage.getItem(ORDER_LIST_RESTORE_KEY);
          if (raw) {
            const p = JSON.parse(raw) as OrderListRestoreV1;
            if (p && p.v === 1 && typeof p.orderPage === 'number' && p.orderPage >= 1) restore = p;
          }
        } catch {
          restore = null;
        }
        if (restore) {
          orderDateRangeRef.current = { startDate: restore.startDate, endDate: restore.endDate };
          setOrderDateRange({ startDate: restore.startDate, endDate: restore.endDate });
          setOrderWechatFilter(restore.wechat || '');
          setOrderBrandFilter(restore.brand || '');
        }
        const dr = orderDateRangeRef.current;
        const wx = restore?.wechat || undefined;
        const br = restore?.brand || undefined;
        const res = await orderApi.list({
          page: 1,
          limit: ORDER_PAGE_SIZE,
          startDate: dr.startDate,
          endDate: dr.endDate,
          wechatAccountId: wx || undefined,
          brand: br || undefined,
        });
        if (cancelled) return;
        let list = res.list || [];
        let page = 1;
        let hasMore = list.length >= ORDER_PAGE_SIZE;
        const targetPage = restore?.orderPage ?? 1;
        const MAX_RESTORE_PAGES = 50;
        while (!cancelled && targetPage > page && page < MAX_RESTORE_PAGES && hasMore) {
          page += 1;
          const next = await orderApi.list({
            page,
            limit: ORDER_PAGE_SIZE,
            startDate: dr.startDate,
            endDate: dr.endDate,
            wechatAccountId: wx || undefined,
            brand: br || undefined,
          });
          if (cancelled) return;
          const chunk = next.list || [];
          list = [...list, ...chunk];
          hasMore = chunk.length >= ORDER_PAGE_SIZE;
        }
        if (cancelled) return;
        setOrders(list);
        setOrderPage(page);
        setOrderHasMore(hasMore);
      } catch {
        if (!cancelled) clearSession();
      } finally {
        if (!cancelled) setAuthInitializing(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const fetchOrdersPage1 = useCallback((wechatId?: string, brand?: string) => {
    const dr = orderDateRangeRef.current;
    return orderApi.list({ page: 1, limit: ORDER_PAGE_SIZE, startDate: dr.startDate, endDate: dr.endDate, wechatAccountId: wechatId || undefined, brand: brand || undefined })
      .then((res) => {
        setOrders(res.list || []);
        setOrderPage(1);
        setOrderHasMore((res.list?.length ?? 0) >= ORDER_PAGE_SIZE);
      })
      .catch(() => {});
  }, []);

  /** 仅刷新订单列表（操作后调用，避免重复拉用户/权限） */
  const reloadOrders = useCallback(async () => {
    try {
      await fetchOrdersPage1(orderWechatFilter || undefined, orderBrandFilter || undefined);
    } catch {}
  }, [fetchOrdersPage1, orderWechatFilter, orderBrandFilter]);

  /** 刷新用户信息+权限+用户列表（仅登录后/Profile 页使用） */
  const reloadUserInfo = useCallback(async () => {
    try {
      const me = await userApi.getProfile();
      setUser(me);
      localStorage.setItem('user', JSON.stringify(me));
      const perms = await userApi.myPermissions().catch(() => getStoredPermissions());
      const permList = Array.isArray(perms) ? perms : getStoredPermissions();
      localStorage.setItem('permissions', JSON.stringify(permList));
      setPermissions(permList);
      if (permList.includes('user:view')) {
        const usersRes = await userApi.listUsers({ page: 1, limit: 100 });
        setUsers(usersRes.list || []);
      } else {
        setUsers([]);
      }
    } catch {}
  }, []);

  /** 全量刷新（登录时用） */
  const reloadAll = useCallback(async () => {
    await Promise.allSettled([reloadOrders(), reloadUserInfo()]);
  }, [reloadOrders, reloadUserInfo]);

  const handleOrderDateRangeChange = useCallback((range: DateRangeFilter) => {
    orderDateRangeRef.current = range;
    setOrderDateRange(range);
    orderApi.list({ page: 1, limit: ORDER_PAGE_SIZE, startDate: range.startDate, endDate: range.endDate, wechatAccountId: orderWechatFilter || undefined, brand: orderBrandFilter || undefined })
      .then((res) => {
        setOrders(res.list || []);
        setOrderPage(1);
        setOrderHasMore((res.list?.length ?? 0) >= ORDER_PAGE_SIZE);
      })
      .catch(() => {});
  }, [orderWechatFilter, orderBrandFilter]);

  const handleOrderWechatFilterChange = useCallback((wechatId: string) => {
    setOrderWechatFilter(wechatId);
    const dr = orderDateRangeRef.current;
    orderApi.list({ page: 1, limit: ORDER_PAGE_SIZE, startDate: dr.startDate, endDate: dr.endDate, wechatAccountId: wechatId || undefined, brand: orderBrandFilter || undefined })
      .then((res) => {
        setOrders(res.list || []);
        setOrderPage(1);
        setOrderHasMore((res.list?.length ?? 0) >= ORDER_PAGE_SIZE);
      })
      .catch(() => {});
  }, [orderBrandFilter]);

  const handleOrderBrandFilterChange = useCallback((brand: string) => {
    setOrderBrandFilter(brand);
    const dr = orderDateRangeRef.current;
    orderApi.list({ page: 1, limit: ORDER_PAGE_SIZE, startDate: dr.startDate, endDate: dr.endDate, wechatAccountId: orderWechatFilter || undefined, brand: brand || undefined })
      .then((res) => {
        setOrders(res.list || []);
        setOrderPage(1);
        setOrderHasMore((res.list?.length ?? 0) >= ORDER_PAGE_SIZE);
      })
      .catch(() => {});
  }, [orderWechatFilter]);

  const loadMoreOrders = useCallback(async () => {
    if (orderLoadingMore || !orderHasMore) return;
    const dr = orderDateRangeRef.current;
    setOrderLoadingMore(true);
    try {
      const nextPage = orderPage + 1;
      const res = await orderApi.list({ page: nextPage, limit: ORDER_PAGE_SIZE, startDate: dr.startDate, endDate: dr.endDate, wechatAccountId: orderWechatFilter || undefined, brand: orderBrandFilter || undefined });
      const list = res.list || [];
      setOrders((prev) => [...prev, ...list]);
      setOrderPage(nextPage);
      setOrderHasMore(list.length >= ORDER_PAGE_SIZE);
    } catch {
      // keep hasMore true so user can retry by scrolling again
    } finally {
      setOrderLoadingMore(false);
    }
  }, [orderPage, orderHasMore, orderLoadingMore, orderWechatFilter, orderBrandFilter]);

  // 订单页面：除「已发货」外的全部订单
  const ordersForOrderPage = useMemo(
    () => orders.filter((o) => o.status !== OrderStatus.SHIPPED),
    [orders]
  );
  // 发货页面：仅「已发货」订单
  const ordersForDeliveryPage = useMemo(
    () => orders.filter((o) => o.status === OrderStatus.SHIPPED),
    [orders]
  );

  // 异步轮询：每30s仅刷新订单列表，不重复拉用户/权限（减少冗余请求）
  useEffect(() => {
    if (!user) return;
    const interval = setInterval(reloadOrders, 30000);
    return () => clearInterval(interval);
  }, [user, reloadOrders]);

  const handleLogin = async () => {
    // 登录接口已把 user/permissions 写入 localStorage；先同步到 state，避免 reloadAll 里某请求失败被 catch 掉后仍无 user，路由一直停在 /login
    try {
      const rawUser = localStorage.getItem('user');
      const rawPerms = localStorage.getItem('permissions');
      if (rawUser) setUser(JSON.parse(rawUser) as User);
      if (rawPerms) setPermissions(JSON.parse(rawPerms) as string[]);
    } catch {
      /* ignore */
    }
    await reloadAll();
  };

  const handleLogout = async () => {
    try {
      await authApi.logout();
    } catch {
      /* ignore */
    }
    localStorage.removeItem('token');
    localStorage.removeItem('refreshToken');
    localStorage.removeItem('user');
    localStorage.removeItem('permissions');
    clearSession();
  };

  const handleUpdateUser = async (updated: { name?: string; phone?: string; avatarFile?: File }) => {
    let avatarUrl: string | undefined = undefined;
    if (updated.avatarFile) {
      const up = await userApi.uploadAvatar(updated.avatarFile);
      avatarUrl = up.url;
    }
    const me = await userApi.updateProfile({ name: updated.name, phone: updated.phone, avatar: avatarUrl });
    setUser(me);
    localStorage.setItem('user', JSON.stringify(me));
  };

  // --- Order Actions ---

  const addOrder = async (payload: {
    wechatId: string;
    customerName: string;
    productName: string;
    quantity: number;
    price: number;
    notes?: string;
    images?: File[];
    wechatAccountId?: string;
    stockType?: string;
    stockQuantity?: number;
  }) => {
    await orderApi.create(payload);
    await reloadOrders(); // 新增订单只刷订单列表
    refreshAlerts();
  };

  const updateOrder = async (
    id: string,
    payload: any,
    files?: {
      trackingImage?: File;
      paymentImage?: File;
      refundImage?: File;
      exceptionImage?: File;
      toOrderImage?: File;
      images?: File[];
    }
  ) => {
    await orderApi.update(id, payload, files);
    await reloadOrders(); // 更新订单只刷订单列表
    refreshAlerts();
  };

  const shipOrder = async (
    id: string,
    payload: { trackingNumber?: string },
    files?: { trackingImage?: File }
  ) => {
    await orderApi.ship(id, payload, files);
    await reloadOrders(); // 发货只刷订单列表
    refreshAlerts();
  };

  const deleteOrder = async (id: string) => {
    await orderApi.delete(id);
    await reloadOrders(); // 删除只刷订单列表
    refreshAlerts();
  };

  /** 管理员清零发货/凭证修改次数，返回更新后的订单 */
  const resetShippingModifyCount = async (id: string) => {
    const order = await orderApi.resetShippingModifyCount(id);
    await reloadOrders();
    return order;
  };

  /** 订单结账（需 order:settle） */
  const settleOrder = async (id: string, payload: { settled: boolean; settledNote?: string }) => {
    return orderApi.settle(id, payload);
  };

  /** 拿货结账（需 order:settle） */
  const pickupSettleOrder = async (id: string, payload: { pickupSettled: boolean; pickupSettledNote?: string }) => {
    return orderApi.pickupSettle(id, payload);
  };

  /** 成本录入（需 order:cost） */
  const updateCost = async (id: string, payload: { costPrice: number; shippingCost: number }) => {
    return orderApi.updateCost(id, payload);
  };

  // --- User Management Actions ---

  const handleAddUser = async (payload: { username: string; password: string; name: string; phone?: string; role?: Role; commissionRate?: number }) => {
    const newUser = await userApi.createUser({ username: payload.username, passwordPlain: payload.password, name: payload.name, phone: payload.phone, role: payload.role, commissionRate: payload.commissionRate });
    await reloadUserInfo(); // 用户管理操作只刷用户数据
    return newUser;
  };

  const handleUpdateUserList = async (id: string, payload: { name?: string; phone?: string; role?: Role; commissionRate?: number; status?: string; passwordPlain?: string }) => {
    await userApi.updateUser(id, payload);
    await reloadUserInfo();
  };

  const handleDeleteUser = async (id: string) => {
    await userApi.deleteUser(id);
    await reloadUserInfo();
  };

  // 初始化中，不进行任何跳转
  if (authInitializing) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-blue-50 to-indigo-100 flex items-center justify-center">
        <div className="text-center">
          <div className="w-12 h-12 border-4 border-blue-600 border-t-transparent rounded-full animate-spin mx-auto mb-4" />
          <p className="text-gray-500 text-sm">正在初始化…</p>
        </div>
      </div>
    );
  }

  return (
    <CustomDialogProvider>
      <DialogContextCapture />
      <RefreshAlertsContext.Provider value={{ refreshTrigger: refreshAlertsTrigger, refreshAlerts }}>
      <HashRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
        <Routes>
        <Route path="/login" element={!user ? <Login onLogin={handleLogin} /> : <Navigate to={permissions.includes('dashboard:view') ? '/' : getDefaultTab(permissions)} replace />} />
        
        <Route path="/" element={user ? (permissions.includes('dashboard:view') ? <Layout user={user} permissions={permissions} onLogout={handleLogout}><Dashboard orders={orders} user={user} /></Layout> : <Navigate to={getDefaultTab(permissions)} replace />) : <Navigate to="/login" />} />
        
        <Route path="/orders" element={
            user ? (permissions.includes('order:view') ? (
            <Layout user={user} permissions={permissions} onLogout={handleLogout}>
                <OrderList orders={ordersForOrderPage} role={user.role} permissions={permissions} onRefresh={reloadAll} dateRange={orderDateRange} onDateRangeChange={handleOrderDateRangeChange} wechatAccountFilter={orderWechatFilter} onWechatAccountFilterChange={handleOrderWechatFilterChange} brandFilter={orderBrandFilter} onBrandFilterChange={handleOrderBrandFilterChange} onLoadMore={loadMoreOrders} hasMore={orderHasMore} loadingMore={orderLoadingMore} onUpdateOrder={updateOrder} onShipOrder={shipOrder} onDeleteOrder={deleteOrder} onResetShippingModifyCount={resetShippingModifyCount} onSettleOrder={settleOrder} onPickupSettleOrder={pickupSettleOrder} onUpdateCost={updateCost} />
            </Layout>) : <Navigate to={getDefaultTab(permissions)} replace />) : <Navigate to="/login" />
        } />
        
        <Route path="/upload" element={
            user ? (permissions.includes('order:add') ? (
            <Layout user={user} permissions={permissions} onLogout={handleLogout}>
                <OrderUpload onUpload={addOrder} userRole={user.role} />
            </Layout>) : <Navigate to={getDefaultTab(permissions)} replace />) : <Navigate to="/login" />
        } />
        
        <Route path="/delivery" element={
            user ? (permissions.includes('order:ship') ? (
            <Layout user={user} permissions={permissions} onLogout={handleLogout}>
                <OrderList orders={ordersForDeliveryPage} role={user.role} permissions={permissions} mode="delivery" onRefresh={reloadAll} dateRange={orderDateRange} onDateRangeChange={handleOrderDateRangeChange} wechatAccountFilter={orderWechatFilter} onWechatAccountFilterChange={handleOrderWechatFilterChange} brandFilter={orderBrandFilter} onBrandFilterChange={handleOrderBrandFilterChange} onLoadMore={loadMoreOrders} hasMore={orderHasMore} loadingMore={orderLoadingMore} onUpdateOrder={updateOrder} onShipOrder={shipOrder} onDeleteOrder={deleteOrder} onResetShippingModifyCount={resetShippingModifyCount} onSettleOrder={settleOrder} onPickupSettleOrder={pickupSettleOrder} onUpdateCost={updateCost} />
            </Layout>) : <Navigate to={getDefaultTab(permissions)} replace />) : <Navigate to="/login" />
        } />

        <Route path="/returns" element={
            user ? (permissions.includes('order:view') ? (
            <Layout user={user} permissions={permissions} onLogout={handleLogout}>
                <ReturnsList role={user.role} />
            </Layout>) : <Navigate to={getDefaultTab(permissions)} replace />) : <Navigate to="/login" />
        } />
        
        <Route path="/finance" element={
            user ? 
            <Layout user={user} permissions={permissions} onLogout={handleLogout}>
                <FinanceView permissions={permissions} />
            </Layout> : <Navigate to="/login" />
        } />

        <Route path="/users" element={
            user ? 
            <Layout user={user} permissions={permissions} onLogout={handleLogout}>
                <UserManagement 
                  users={users} 
                  onAddUser={handleAddUser} 
                  onUpdateUser={handleUpdateUserList} 
                  onDeleteUser={handleDeleteUser} 
                />
            </Layout> : <Navigate to="/login" />
        } />

        <Route
          path="/wechat-admin"
          element={
            user ? (
              (permissions.includes('wechat:view-own') || permissions.includes('wechat:view-all')) ? (
                <Layout user={user} permissions={permissions} onLogout={handleLogout}>
                  <WeChatAdmin currentUser={user} permissions={permissions} />
                </Layout>
              ) : (
                <Navigate to="/profile" replace />
              )
            ) : (
              <Navigate to="/login" />
            )
          }
        />

        <Route path="/role-management" element={
            user ? (
              permissions.includes('role:view') ? (
                <Layout user={user} permissions={permissions} onLogout={handleLogout}>
                  <RoleManagement permissions={permissions} />
                </Layout>
              ) : (
                <Navigate to="/profile" replace />
              )
            ) : (
              <Navigate to="/login" />
            )
          }
        />

        <Route path="/profile" element={
            user ? 
            <Layout user={user} permissions={permissions} onLogout={handleLogout}>
                <Profile user={user} orders={orders} permissions={permissions} onUpdateUser={handleUpdateUser} onLogout={handleLogout} />
            </Layout> : <Navigate to="/login" />
        } />
        </Routes>
      </HashRouter>
      </RefreshAlertsContext.Provider>
    </CustomDialogProvider>
  );
};

export default App;