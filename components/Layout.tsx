import React, { useState } from 'react';
import { NavLink, useNavigate, useLocation } from 'react-router-dom';
import { Menu, X, LogOut, Home, ListOrdered, PlusCircle, Truck, RotateCcw, User as UserIcon } from 'lucide-react';
import { User } from '../types';
import { NAV_ITEMS } from '../constants';
import { Avatar } from './Avatar';
import { FloatingNotification } from './FloatingNotification';

interface LayoutProps {
  children: React.ReactNode;
  user: User | null;
  permissions: string[];
  onLogout: () => void;
}

// 底部导航（按权限显示）
const BOTTOM_NAV_ITEMS = [
  { label: '首页', path: '/', icon: Home, permission: 'dashboard:view' },
  { label: '订单', path: '/orders', icon: ListOrdered, permission: 'order:view' },
  { label: '添加', path: '/upload', icon: PlusCircle, permission: 'order:add' },
  { label: '发货', path: '/delivery', icon: Truck, permission: 'order:ship' },
  { label: '退货', path: '/returns', icon: RotateCcw, permission: 'order:view' },
  { label: '我的', path: '/profile', icon: UserIcon, permission: undefined as string | undefined },
];

export const Layout: React.FC<LayoutProps> = ({ children, user, permissions, onLogout }) => {
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const navigate = useNavigate();
  const location = useLocation();

  if (!user) return <>{children}</>;

  const hasPermission = (perm: string | undefined) => !perm || permissions.includes(perm);
  const hasNavPermission = (item: { permission?: string; permissionAny?: string[] }) => {
    if (item.permissionAny?.length) return item.permissionAny.some(p => permissions.includes(p));
    return hasPermission(item.permission);
  };

  const filteredNavItems = NAV_ITEMS.filter(item => hasNavPermission(item));
  const filteredBottomNavItems = BOTTOM_NAV_ITEMS.filter(item => hasPermission(item.permission));

  const toggleMenu = () => setIsMobileMenuOpen(!isMobileMenuOpen);

  const getPageTitle = () => {
    const current = [...NAV_ITEMS, ...BOTTOM_NAV_ITEMS].find(item => item.path === location.pathname);
    return current ? current.label : '代购管理系统';
  };

  return (
    <div className="flex h-screen bg-gray-50 overflow-hidden">
      {/* ── 桌面侧边栏 ── */}
      <aside className="hidden md:flex flex-col w-60 bg-white border-r border-gray-100 shadow-sm">
        {/* Logo */}
        <div className="flex items-center justify-center h-16 border-b border-gray-100 bg-gradient-to-r from-blue-600 to-blue-700 shrink-0">
          <h1 className="text-lg font-bold text-white tracking-wide">代购管理系统</h1>
        </div>
        {/* Nav */}
        <nav className="flex-1 overflow-y-auto py-3 px-2">
          <ul className="space-y-0.5">
            {filteredNavItems.map((item) => (
              <li key={item.path}>
                <NavLink
                  to={item.path}
                  className={({ isActive }) =>
                    `flex items-center px-3 py-2.5 text-sm font-medium rounded-xl transition-all ${isActive
                      ? 'bg-blue-50 text-blue-700'
                      : 'text-gray-600 hover:bg-gray-50 hover:text-gray-900'
                    }`
                  }
                >
                  <item.icon className="w-4.5 h-4.5 mr-3 shrink-0" size={18} />
                  {item.label}
                </NavLink>
              </li>
            ))}
          </ul>
        </nav>
        {/* User footer */}
        <div className="p-3 border-t border-gray-100 shrink-0">
          <NavLink to="/profile" className="flex items-center mb-3 cursor-pointer hover:bg-gray-50 p-2 rounded-xl transition-colors">
            <Avatar name={user.name} url={user.avatar} size="sm" className="mr-3" />
            <div className="min-w-0">
              <p className="text-sm font-semibold text-gray-900 truncate">{user.name}</p>
              <p className="text-xs text-gray-400 truncate">{user.role}</p>
            </div>
          </NavLink>
          <button
            onClick={onLogout}
            className="flex items-center justify-center w-full px-3 py-2 text-sm text-red-500 bg-red-50 hover:bg-red-100 rounded-xl transition-colors font-medium"
          >
            <LogOut className="w-4 h-4 mr-2" />
            退出登录
          </button>
        </div>
      </aside>

      {/* ── 主内容区 ── */}
      <div className="flex-1 flex flex-col h-screen overflow-hidden relative">
        {/* 移动端顶部 header */}
        <header className="flex items-center justify-between px-4 h-14 bg-white border-b border-gray-100 md:hidden z-20 shrink-0 shadow-sm">
          <div className="flex items-center gap-3">
            <button onClick={toggleMenu} className="text-gray-500 hover:text-gray-700 p-1 rounded-lg transition-colors">
              <Menu className="w-5 h-5" />
            </button>
            <span className="text-base font-semibold text-gray-800">{getPageTitle()}</span>
          </div>
          <NavLink to="/profile">
            <Avatar name={user.name} url={user.avatar} size="sm" />
          </NavLink>
        </header>

        {/* 移动端侧边栏遮罩 */}
        {isMobileMenuOpen && (
          <div
            className="fixed inset-0 z-30 bg-black/50 md:hidden animate-fade-in"
            onClick={toggleMenu}
          />
        )}

        {/* 移动端侧边栏 drawer */}
        <div
          className={`fixed inset-y-0 left-0 z-40 w-64 bg-white shadow-2xl transform transition-transform duration-300 ease-in-out md:hidden ${isMobileMenuOpen ? 'translate-x-0' : '-translate-x-full'}`}
        >
          <div className="flex items-center justify-between h-14 px-4 bg-gradient-to-r from-blue-600 to-blue-700">
            <h1 className="text-base font-bold text-white">菜单</h1>
            <button onClick={toggleMenu} className="text-white/80 hover:text-white p-1 rounded-lg transition-colors">
              <X className="w-5 h-5" />
            </button>
          </div>
          <nav className="flex-1 overflow-y-auto py-3 px-2">
            <ul className="space-y-0.5">
              {filteredNavItems.map((item) => (
                <li key={item.path}>
                  <NavLink
                    to={item.path}
                    onClick={() => setIsMobileMenuOpen(false)}
                    className={({ isActive }) =>
                      `flex items-center px-3 py-2.5 text-sm font-medium rounded-xl transition-all ${isActive
                        ? 'bg-blue-50 text-blue-700'
                        : 'text-gray-600 hover:bg-gray-50 hover:text-gray-900'
                      }`
                    }
                  >
                    <item.icon className="w-4 h-4 mr-3 shrink-0" />
                    {item.label}
                  </NavLink>
                </li>
              ))}
            </ul>
          </nav>
          <div className="p-3 border-t border-gray-100">
            <button
              onClick={onLogout}
              className="flex items-center justify-center w-full px-3 py-2.5 text-sm text-red-500 bg-red-50 hover:bg-red-100 rounded-xl transition-colors font-medium"
            >
              <LogOut className="w-4 h-4 mr-2" />
              退出登录
            </button>
          </div>
        </div>

        {/* 页面内容 */}
       <main className="flex-1 overflow-x-hidden md:overflow-y-auto overflow-visible bg-gray-50 px-4 pb-20 md:px-6 md:pb-6">
          {children}
        </main>

        {/* ── 底部导航（仅移动端）── */}
        <div className="md:hidden fixed bottom-0 left-0 right-0 bg-white border-t border-gray-100 z-50 pb-safe shadow-[0_-1px_0_rgba(0,0,0,0.06)]">
          <div
            className={`grid h-16 ${
              filteredBottomNavItems.length <= 3 ? 'grid-cols-3' :
              filteredBottomNavItems.length === 4 ? 'grid-cols-4' :
              filteredBottomNavItems.length === 5 ? 'grid-cols-5' : 'grid-cols-6'
            }`}
          >
            {filteredBottomNavItems.map((item) => {
              const isActive = location.pathname === item.path;
              return (
                <button
                  key={item.path}
                  onClick={() => navigate(item.path)}
                  className={`flex flex-col items-center justify-center gap-1 transition-colors ${
                    isActive ? 'text-blue-600' : 'text-gray-400 hover:text-gray-600'
                  }`}
                >
                  <item.icon size={22} strokeWidth={isActive ? 2.5 : 2} />
                  <span className="text-[10px] font-medium">{item.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* 浮动通知 */}
        <FloatingNotification />
      </div>
    </div>
  );
};