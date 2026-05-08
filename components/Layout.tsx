import React, { useState } from 'react';
import { NavLink, useNavigate, useLocation } from 'react-router-dom';
import { Menu, X, LogOut, Home, List, PlusCircle, Truck, RotateCcw, User as UserIcon } from 'lucide-react';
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

// 底部导航（按权限显示：无 permission 表示所有人可见）
const BOTTOM_NAV_ITEMS = [
  { label: '首页', path: '/', icon: Home, permission: 'dashboard:view' },
  { label: '订单', path: '/orders', icon: List, permission: 'order:view' },
  { label: '添加', path: '/upload', icon: PlusCircle, permission: 'order:add' },
  { label: '发货', path: '/delivery', icon: Truck, permission: 'order:ship' },
  { label: '退货', path: '/returns', icon: RotateCcw, permission: 'order:view' },
  { label: '我的', path: '/profile', icon: UserIcon, permission: undefined as string | undefined }, // 所有人可见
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

  // 侧栏与底部导航均按权限过滤
  const filteredNavItems = NAV_ITEMS.filter(item => hasNavPermission(item));
  const filteredBottomNavItems = BOTTOM_NAV_ITEMS.filter(item => hasPermission(item.permission));

  const toggleMenu = () => setIsMobileMenuOpen(!isMobileMenuOpen);

  const getPageTitle = () => {
    // Check both lists for title
    const current = [...NAV_ITEMS, ...BOTTOM_NAV_ITEMS].find(item => item.path === location.pathname);
    return current ? current.label : '代购管理系统';
  };

  return (
    <div className="flex h-screen bg-gray-50 overflow-hidden">
      {/* Sidebar - Desktop */}
      <aside className="hidden md:flex flex-col w-64 bg-white border-r border-gray-200">
        <div className="flex items-center justify-center h-16 border-b border-gray-200 bg-indigo-600">
          <h1 className="text-xl font-bold text-white">代购管理系统</h1>
        </div>
        <nav className="flex-1 overflow-y-auto py-4">
          <ul className="space-y-1 px-3">
            {filteredNavItems.map((item) => (
              <li key={item.path}>
                <NavLink
                  to={item.path}
                  className={({ isActive }) =>
                    `flex items-center px-4 py-3 text-sm font-medium rounded-lg transition-colors ${isActive
                      ? 'bg-indigo-50 text-indigo-700'
                      : 'text-gray-700 hover:bg-gray-100 hover:text-gray-900'
                    }`
                  }
                >
                  <item.icon className="w-5 h-5 mr-3" />
                  {item.label}
                </NavLink>
              </li>
            ))}
          </ul>
        </nav>
        <div className="p-4 border-t border-gray-200">
          <NavLink to="/profile" className="flex items-center mb-4 cursor-pointer hover:bg-gray-50 p-2 rounded transition-colors">
            <Avatar name={user.name} url={user.avatar} size="sm" className="mr-3" />
            <div>
              <p className="text-sm font-medium text-gray-900">{user.name}</p>
              <p className="text-xs text-gray-500">{user.role}</p>
            </div>
          </NavLink>
          <button
            onClick={onLogout}
            className="flex items-center justify-center w-full px-4 py-2 text-sm text-red-600 bg-red-50 hover:bg-red-100 rounded-lg transition-colors"
          >
            <LogOut className="w-4 h-4 mr-2" />
            退出登录
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex-1 flex flex-col h-screen overflow-hidden relative">
        {/* Header - Mobile */}
        <header className="flex items-center justify-between px-4 h-14 bg-white border-b border-gray-200 md:hidden z-20 shrink-0">
          <div className="flex items-center">
            {/* Kept hamburger for extra items like Finance which might not be in bottom nav */}
            <button onClick={toggleMenu} className="text-gray-500 hover:text-gray-700 focus:outline-none">
              <Menu className="w-6 h-6" />
            </button>
            <span className="ml-4 text-lg font-semibold text-gray-800">{getPageTitle()}</span>
          </div>
          <NavLink to="/profile">
            <Avatar name={user.name} url={user.avatar} size="sm" />
          </NavLink>
        </header>

        {/* Mobile Sidebar Overlay */}
        {isMobileMenuOpen && (
          <div className="fixed inset-0 z-30 bg-gray-600 bg-opacity-75 md:hidden" onClick={toggleMenu}></div>
        )}

        {/* Mobile Sidebar (Drawer) */}
        <div
          className={`fixed inset-y-0 left-0 z-40 w-64 bg-white transform transition-transform duration-300 ease-in-out md:hidden ${isMobileMenuOpen ? 'translate-x-0' : '-translate-x-full'
            }`}
        >
          <div className="flex items-center justify-between h-14 px-4 bg-indigo-600">
            <h1 className="text-xl font-bold text-white">菜单</h1>
            <button onClick={toggleMenu} className="text-white hover:text-gray-200">
              <X className="w-6 h-6" />
            </button>
          </div>
          <nav className="flex-1 overflow-y-auto py-4">
            <ul className="space-y-1 px-3">
              {filteredNavItems.map((item) => (
                <li key={item.path}>
                  <NavLink
                    to={item.path}
                    onClick={() => setIsMobileMenuOpen(false)}
                    className={({ isActive }) =>
                      `flex items-center px-4 py-3 text-sm font-medium rounded-lg transition-colors ${isActive
                        ? 'bg-indigo-50 text-indigo-700'
                        : 'text-gray-700 hover:bg-gray-100 hover:text-gray-900'
                      }`
                    }
                  >
                    <item.icon className="w-5 h-5 mr-3" />
                    {item.label}
                  </NavLink>
                </li>
              ))}
            </ul>
          </nav>
          <div className="p-4 border-t border-gray-200">
            <button
              onClick={onLogout}
              className="flex items-center justify-center w-full px-4 py-2 text-sm text-red-600 bg-red-50 hover:bg-red-100 rounded-lg transition-colors"
            >
              <LogOut className="w-4 h-4 mr-2" />
              退出登录
            </button>
          </div>
        </div>

        {/* Page Content */}
        <main className="flex-1 overflow-x-hidden md:overflow-y-auto overflow-visible bg-gray-50 p-4 md:p-8">
          {children}
        </main>

        {/* Bottom Nav - Mobile Only */}
        <div className="md:hidden fixed bottom-0 left-0 right-0 bg-white border-t border-gray-200 z-50 px-2 pb-safe pt-1">
          <div
            className={`grid h-16 ${filteredBottomNavItems.length <= 3
              ? 'grid-cols-3'
              : filteredBottomNavItems.length === 4
                ? 'grid-cols-4'
                : filteredBottomNavItems.length === 5
                  ? 'grid-cols-5'
                  : 'grid-cols-6'
              }`}
          >
            {filteredBottomNavItems.map((item) => {
              const isActive = location.pathname === item.path;
              return (
                <button
                  key={item.path}
                  onClick={() => navigate(item.path)}
                  className={`flex flex-col items-center justify-center space-y-1 ${isActive ? 'text-indigo-600' : 'text-gray-400'}`}
                >
                  <item.icon size={22} strokeWidth={isActive ? 2.5 : 2} />
                  <span className="text-[10px] font-medium">{item.label}</span>
                </button>
              )
            })}
          </div>
        </div>

        {/* Global Floating Notification */}
        <FloatingNotification />
      </div>
    </div>
  );
};