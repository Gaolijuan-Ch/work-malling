import React, { useState, useEffect } from 'react';
import { User, Order, OrderStatus, Role, WeChatAccount } from '../types';
import { 
  LogOut, Camera, Smartphone, Users, ChevronRight, ChevronDown, 
  MessageCircle, Tag, X, Clock, Download, PieChart, UserCircle, 
  FileSpreadsheet, MonitorSmartphone, Timer, Settings
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { getOrderStatusText, getProductDisplayName } from '../utils/status';
import { wechatAccountApi, userApi, systemSettingApi, financeApi, orderApi, fetchOrdersExportExcel } from '../api';
import { Modal, Progress, Spin, Select } from 'antd'; // 引入了 Select 组件

function formatExportDate(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function getExportPresetRange(preset: 'today' | 'yesterday' | 'last7' | 'last30'): { startDate: string; endDate: string } {
  const now = new Date();
  const dayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const addDays = (d: Date, n: number) => {
    const x = new Date(d);
    x.setDate(x.getDate() + n);
    return x;
  };
  if (preset === 'today') {
    const s = formatExportDate(dayStart);
    return { startDate: s, endDate: s };
  }
  if (preset === 'yesterday') {
    const y = addDays(dayStart, -1);
    const s = formatExportDate(y);
    return { startDate: s, endDate: s };
  }
  if (preset === 'last7') {
    return { startDate: formatExportDate(addDays(dayStart, -6)), endDate: formatExportDate(dayStart) };
  }
  return { startDate: formatExportDate(addDays(dayStart, -29)), endDate: formatExportDate(dayStart) };
}

interface ProfileProps {
  user: User;
  orders: Order[];
  permissions?: string[];
  onUpdateUser: (updated: { name?: string; phone?: string; avatarFile?: File }) => Promise<void>;
  onLogout: () => Promise<void>;
}

export const Profile: React.FC<ProfileProps> = ({ user, orders, permissions = [], onUpdateUser, onLogout }) => {
  const navigate = useNavigate();
  const [activeTab, setActiveTab] = useState<'profile' | 'stats' | 'wechat' | 'brands' | 'timeout' | null>(null);

  // Profile Form State
  const [formData, setFormData] = useState({
    name: user.name,
    phone: user.phone || '',
    avatar: user.avatar,
    avatarFile: undefined as File | undefined,
  });

  // Stats State
  const [profileStats, setProfileStats] = useState<any>(null);
  const [profitRange, setProfitRange] = useState<'today' | '7' | '30'>('today');
  const canViewFinance = permissions.length === 0 || permissions.includes('finance:view');
  const canViewCost = permissions.length === 0 || permissions.includes('order:view-cost') || permissions.includes('order:cost');
  
  // WeChat State
  const [wechatAccounts, setWechatAccounts] = useState<WeChatAccount[]>([]);
  const [adminUsers, setAdminUsers] = useState<User[]>([]);
  const [selectedUserId, setSelectedUserId] = useState<string | undefined>(undefined);
  const [wechatLoading, setWechatLoading] = useState(false);
  const [newWeChat, setNewWeChat] = useState({ wechatId: '', accountName: '' });

  // System Config State
  const [todayBrands, setTodayBrands] = useState<string[]>([]);
  const [newBrandInput, setNewBrandInput] = useState('');
  const [shipExceptionTimeoutMinutes, setShipExceptionTimeoutMinutes] = useState<number>(720);
  const [shipExceptionHoursStr, setShipExceptionHoursStr] = useState<string>('');
  const [shipExceptionMinutesStr, setShipExceptionMinutesStr] = useState<string>('');
  const [savingTimeout, setSavingTimeout] = useState(false);

  // Export State
  const [exportModalOpen, setExportModalOpen] = useState(false);
  const [exportStart, setExportStart] = useState('');
  const [exportEnd, setExportEnd] = useState('');
  const [exportUiPhase, setExportUiPhase] = useState<'idle' | 'count' | 'download' | 'done'>('idle');
  const [exportTotalRows, setExportTotalRows] = useState(0);
  const [exportProgressPct, setExportProgressPct] = useState(0);

  useEffect(() => {
    if (canViewFinance) financeApi.getProfileStats().then(setProfileStats).catch(() => setProfileStats(null));
  }, [canViewFinance]);

  useEffect(() => {
    const init = async () => {
      if (user.role === Role.ADMIN) {
        try {
          const res = await userApi.listUsers({ page: 1, limit: 100, role: Role.CS });
          setAdminUsers(res.list || []);
        } catch (err) {
          console.error('加载客服列表失败', err);
        }
      } else {
        await loadWeChatAccountsForCurrentUser();
      }
      systemSettingApi.getTodayBrands().then(setTodayBrands).catch(console.error);
      systemSettingApi.getShipExceptionTimeout().then(({ minutes }) => {
        setShipExceptionTimeoutMinutes(minutes);
        setShipExceptionHoursStr(String(Math.floor(minutes / 60)));
        setShipExceptionMinutesStr(String(minutes % 60));
      }).catch(console.error);
    };
    init();
  }, []);

  const loadWeChatAccountsForCurrentUser = async () => {
    try {
      const accounts = await wechatAccountApi.list();
      setWechatAccounts(accounts);
    } catch (err: any) {
      console.error('加载微信账号失败:', err);
    }
  };

  const loadWeChatAccountsForUser = async (userId: string) => {
    if (!userId) {
      setWechatAccounts([]);
      return;
    }
    try {
      setWechatLoading(true);
      const accounts = await wechatAccountApi.list(userId);
      setWechatAccounts(accounts);
    } catch (err: any) {
      console.error('加载微信账号失败:', err);
    } finally {
      setWechatLoading(false);
    }
  };

  const handleSaveProfile = async () => {
    try {
      await onUpdateUser({ name: formData.name, phone: formData.phone, avatarFile: formData.avatarFile });
      alert('资料已保存');
      setActiveTab(null);
    } catch (err: any) {
      alert(err?.message || '保存失败');
    }
  };

  const handleAvatarChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      const url = URL.createObjectURL(e.target.files[0]);
      setFormData({ ...formData, avatar: url, avatarFile: e.target.files[0] });
    }
  };

  const openExportModal = () => {
    const { startDate, endDate } = getExportPresetRange('last7');
    setExportStart(startDate);
    setExportEnd(endDate);
    setExportUiPhase('idle');
    setExportTotalRows(0);
    setExportProgressPct(0);
    setExportModalOpen(true);
  };

  const closeExportModal = () => {
    setExportModalOpen(false);
    setExportUiPhase('idle');
    setExportProgressPct(0);
  };

  const runExport = async () => {
    if (!exportStart || !exportEnd) {
      alert('请选择录入时间的开始与结束日期');
      return;
    }
    setExportUiPhase('count');
    setExportProgressPct(0);
    try {
      const { total } = await orderApi.exportCount({ startDate: exportStart, endDate: exportEnd });
      setExportTotalRows(total);
      setExportUiPhase('download');
      const { blob, filename } = await fetchOrdersExportExcel(
        { startDate: exportStart, endDate: exportEnd },
        (loaded, totalBytes) => {
          if (totalBytes > 0) {
            setExportProgressPct(Math.min(99, Math.round((100 * loaded) / totalBytes)));
          }
        }
      );
      setExportProgressPct(100);
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      a.click();
      URL.revokeObjectURL(url);
      setExportUiPhase('done');
    } catch (e: unknown) {
      alert(e instanceof Error ? e.message : '导出失败');
      setExportUiPhase('idle');
    }
  };

  const totalOrders = orders.length;
  const pendingOrders = orders.filter(o => o.status === OrderStatus.PENDING_SHIP).length;
  const returnOrders = orders.filter(o => o.status === OrderStatus.RETURN_EXCHANGE).length;

  return (
    <div className="min-h-screen bg-gray-50 flex flex-col pb-10">
      {/* Sticky Header - 占满全宽与顶部，内容在中心对齐 */}
      <div className="bg-white shadow-sm border-b border-gray-100 sticky top-0 z-20 w-full">
        <div className="p-6 flex items-center space-x-4 w-full max-w-2xl mx-auto">
          <div className="w-16 h-16 bg-blue-50 rounded-full flex items-center justify-center text-blue-600 shrink-0 border-2 border-blue-100 overflow-hidden relative">
            {formData.avatar ? (
              <img src={formData.avatar} className="w-full h-full object-cover" alt="avatar" />
            ) : (
              <UserCircle size={40} strokeWidth={1.5} />
            )}
          </div>
          <div className="flex-1 min-w-0">
            <h1 className="text-xl font-bold text-gray-900 truncate">{user.name}</h1>
            <p className="text-sm text-gray-500 truncate mt-1 font-medium">
              {user.role === Role.ADMIN ? '超级管理员' : user.role === Role.CS ? '客服人员' : '发货人员'}
              {user.phone ? ` · ${user.phone}` : ''}
            </p>
          </div>
        </div>
      </div>

      <div className="flex-1 p-4 space-y-4 pt-6 w-full max-w-2xl mx-auto">
        
        {/* 个人资料 */}
        <SettingsCard 
          icon={UserCircle} 
          title="个人资料" 
          subtitle="修改头像、姓名与手机号" 
          onClick={() => setActiveTab(activeTab === 'profile' ? null : 'profile')} 
          isOpen={activeTab === 'profile'}
        >
          <div className="p-4 bg-gray-50 border-t border-gray-100 rounded-b-2xl">
            <div className="flex justify-center mb-5">
              <label className="relative cursor-pointer block group">
                <div className="w-20 h-20 bg-white rounded-full flex items-center justify-center text-gray-400 shadow-sm border border-gray-200 overflow-hidden transition-all group-hover:border-blue-400">
                  {formData.avatar ? <img src={formData.avatar} className="w-full h-full object-cover" alt="upload" /> : <Camera size={28} />}
                </div>
                <div className="absolute bottom-0 right-0 bg-blue-600 rounded-full p-1.5 text-white shadow-md border-2 border-white">
                  <Camera size={14} />
                </div>
                <input type="file" className="hidden" accept="image/*" onChange={handleAvatarChange} />
              </label>
            </div>
            <label className="block text-xs font-semibold text-gray-500 mb-1.5 uppercase">姓名</label>
            <input 
              type="text" 
              value={formData.name} 
              onChange={e => setFormData({ ...formData, name: e.target.value })}
              placeholder="请输入姓名" 
              className="w-full p-3 rounded-lg border border-gray-200 mb-4 text-sm outline-none focus:border-blue-500 bg-white shadow-sm" 
            />
            <label className="block text-xs font-semibold text-gray-500 mb-1.5 uppercase">手机号</label>
            <input 
              type="text" 
              value={formData.phone} 
              onChange={e => setFormData({ ...formData, phone: e.target.value })}
              placeholder="请输入手机号" 
              className="w-full p-3 rounded-lg border border-gray-200 mb-5 text-sm outline-none focus:border-blue-500 bg-white shadow-sm" 
            />
            <button onClick={handleSaveProfile} className="w-full py-3 bg-blue-600 hover:bg-blue-700 active:bg-blue-800 text-white rounded-lg text-sm font-medium transition-colors shadow-sm">
              保存资料
            </button>
          </div>
        </SettingsCard>

        {/* 数据与财务看板 */}
        <SettingsCard 
          icon={PieChart} 
          title="数据看板" 
          subtitle="订单概览与财务统计" 
          onClick={() => setActiveTab(activeTab === 'stats' ? null : 'stats')} 
          isOpen={activeTab === 'stats'}
        >
          <div className="p-4 bg-gray-50 border-t border-gray-100 rounded-b-2xl space-y-4">
            {/* Quick Stats Grid */}
            <div className="grid grid-cols-3 gap-2">
              <div className="bg-white p-3 rounded-xl border border-gray-200 shadow-sm text-center">
                <div className="text-xl font-bold text-indigo-600">{totalOrders}</div>
                <div className="text-[10px] font-medium text-gray-500 mt-1">总订单</div>
              </div>
              <div className="bg-white p-3 rounded-xl border border-gray-200 shadow-sm text-center">
                <div className="text-xl font-bold text-yellow-500">{pendingOrders}</div>
                <div className="text-[10px] font-medium text-gray-500 mt-1">待处理</div>
              </div>
              <div className="bg-white p-3 rounded-xl border border-gray-200 shadow-sm text-center">
                <div className="text-xl font-bold text-emerald-600">{returnOrders}</div>
                <div className="text-[10px] font-medium text-gray-500 mt-1">退换货</div>
              </div>
            </div>

            {/* Finance Stats */}
            {canViewFinance && profileStats && (() => {
              const rangeLabel = profitRange === 'today' ? '今日' : profitRange === '7' ? '近7日' : '近30日';
              const periodProfit = profitRange === 'today' ? profileStats.todayProfit : profitRange === '7' ? profileStats.profitLast7Days : profileStats.profitLast30Days;
              const periodCost = profitRange === 'today' ? (profileStats.todayCost ?? 0) : profitRange === '7' ? (profileStats.costLast7Days ?? 0) : (profileStats.costLast30Days ?? 0);
              const periodRevenue = profitRange === 'today' ? (profileStats.todayRevenue ?? 0) : profitRange === '7' ? (profileStats.revenueLast7Days ?? 0) : (profileStats.revenueLast30Days ?? 0);
              const periodSettledCount = profitRange === 'today' ? profileStats.todaySettledCount : profitRange === '7' ? profileStats.settledCountLast7Days : profileStats.settledCountLast30Days;
              const periodSettledAmount = profitRange === 'today' ? (profileStats.todaySettledAmount ?? 0) : profitRange === '7' ? (profileStats.settledAmountLast7Days ?? 0) : (profileStats.settledAmountLast30Days ?? 0);
              const periodUnsettledCount = profitRange === 'today' ? (profileStats.todayUnsettledCount ?? 0) : profitRange === '7' ? (profileStats.unsettledCountLast7Days ?? 0) : (profileStats.unsettledCountLast30Days ?? 0);
              const periodUnsettledAmount = profitRange === 'today' ? (profileStats.todayUnsettledAmount ?? 0) : profitRange === '7' ? (profileStats.unsettledAmountLast7Days ?? 0) : (profileStats.unsettledAmountLast30Days ?? 0);
              
              return (
                <div className="bg-white rounded-xl border border-gray-200 shadow-sm p-4 mt-2">
                  <div className="flex bg-gray-100 p-1 rounded-lg mb-4">
                    <button onClick={() => setProfitRange('today')} className={`flex-1 py-1.5 text-xs font-medium rounded-md transition-all ${profitRange === 'today' ? 'bg-white text-gray-900 shadow-sm' : 'text-gray-500'}`}>今日</button>
                    <button onClick={() => setProfitRange('7')} className={`flex-1 py-1.5 text-xs font-medium rounded-md transition-all ${profitRange === '7' ? 'bg-white text-gray-900 shadow-sm' : 'text-gray-500'}`}>近7日</button>
                    <button onClick={() => setProfitRange('30')} className={`flex-1 py-1.5 text-xs font-medium rounded-md transition-all ${profitRange === '30' ? 'bg-white text-gray-900 shadow-sm' : 'text-gray-500'}`}>近30日</button>
                  </div>

                  <div className="space-y-3">
                    <div className="bg-indigo-50/50 rounded-xl p-4 text-center border border-indigo-50">
                      <div className="text-2xl font-bold text-indigo-700">¥{periodProfit.toFixed(2)}</div>
                      <div className="text-xs text-indigo-500/80 mt-0.5">{rangeLabel}盈利</div>
                    </div>
                    
                    <div className="grid grid-cols-2 gap-3">
                      <div className="bg-emerald-50/50 rounded-xl p-3 text-center border border-emerald-50">
                        <div className="text-sm font-bold text-emerald-700">¥{periodSettledAmount.toFixed(2)}</div>
                        <div className="text-[11px] text-emerald-600/70 mt-1">{rangeLabel}已结 ({periodSettledCount}笔)</div>
                      </div>
                      <div className="bg-amber-50/50 rounded-xl p-3 text-center border border-amber-50">
                        <div className="text-sm font-bold text-amber-700">¥{periodUnsettledAmount.toFixed(2)}</div>
                        <div className="text-[11px] text-amber-600/70 mt-1">{rangeLabel}未结 ({periodUnsettledCount}笔)</div>
                      </div>
                    </div>

                    <div className="flex items-center justify-between px-2 pt-2 border-t border-gray-100">
                       <div className="text-xs text-gray-500">销售额: <span className="font-medium text-gray-700">¥{periodRevenue.toFixed(2)}</span></div>
                       {canViewCost && (
                         <div className="text-xs text-gray-500">成本: <span className="font-medium text-red-500">¥{periodCost.toFixed(2)}</span></div>
                       )}
                    </div>
                  </div>
                </div>
              );
            })()}
          </div>
        </SettingsCard>

        {/* 微信账号托管 */}
        <SettingsCard 
          icon={MessageCircle} 
          title="微信账号托管" 
          subtitle={user.role === Role.ADMIN ? "分配客服与绑定微信号" : `我的微信号 (${wechatAccounts.length})`} 
          onClick={() => setActiveTab(activeTab === 'wechat' ? null : 'wechat')} 
          isOpen={activeTab === 'wechat'}
        >
          <div className="p-4 bg-gray-50 border-t border-gray-100 rounded-b-2xl space-y-4">
            {user.role === Role.ADMIN && (
              <div className="bg-white p-4 rounded-xl border border-gray-200 shadow-sm mb-4">
                <label className="block text-xs font-semibold text-gray-500 mb-2 uppercase">选择客服分配账号</label>
                
                {/* 使用 Ant Design 的高级 Select 替换原生 Select */}
                <div className="mb-4">
                  <Select
                    value={selectedUserId || undefined}
                    placeholder="-- 请选择客服账号 --"
                    size="large"
                    className="w-full"
                    popupClassName="rounded-xl shadow-lg border border-gray-100"
                    onChange={async (id) => {
                      setSelectedUserId(id);
                      setNewWeChat({ wechatId: '', accountName: '' });
                      await loadWeChatAccountsForUser(id);
                    }}
                    options={adminUsers.map(u => ({
                      value: u.id,
                      label: `${u.name} (${u.username})`
                    }))}
                    dropdownStyle={{ padding: '8px', borderRadius: '12px' }}
                  />
                </div>

                {selectedUserId && (
                  <div className="space-y-3 pt-2 border-t border-gray-100">
                    <input
                      type="text"
                      placeholder="输入微信号"
                      value={newWeChat.wechatId}
                      onChange={(e) => setNewWeChat((prev) => ({ ...prev, wechatId: e.target.value }))}
                      className="w-full p-3 rounded-lg border border-gray-200 text-sm outline-none focus:border-blue-500 bg-gray-50/50"
                    />
                    <input
                      type="text"
                      placeholder="账号昵称 (如: 微信一号)"
                      value={newWeChat.accountName}
                      onChange={(e) => setNewWeChat((prev) => ({ ...prev, accountName: e.target.value }))}
                      className="w-full p-3 rounded-lg border border-gray-200 text-sm outline-none focus:border-blue-500 bg-gray-50/50"
                    />
                    <button
                      onClick={async () => {
                        if (!newWeChat.wechatId || !newWeChat.accountName) return alert('请输入微信号和账号名称');
                        try {
                          await wechatAccountApi.create({ userId: selectedUserId, wechatId: newWeChat.wechatId, accountName: newWeChat.accountName });
                          setNewWeChat({ wechatId: '', accountName: '' });
                          await loadWeChatAccountsForUser(selectedUserId);
                        } catch (err: any) {
                          alert(err?.message || '添加失败');
                        }
                      }}
                      className="w-full py-3 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg text-sm font-medium transition-colors shadow-sm"
                    >
                      为该客服添加微信号
                    </button>
                  </div>
                )}
              </div>
            )}

            {/* 微信号列表 */}
            {(user.role !== Role.ADMIN || selectedUserId) && (
              <div className="space-y-2">
                <div className="text-xs font-semibold text-gray-500 uppercase px-1">已有账号列表</div>
                {wechatLoading ? (
                  <div className="text-center py-4 text-gray-400 text-sm">加载中...</div>
                ) : wechatAccounts.length === 0 ? (
                  <div className="text-center py-4 text-gray-400 text-sm bg-white rounded-xl border border-dashed border-gray-200">暂无绑定的微信号</div>
                ) : (
                  wechatAccounts.map(account => (
                    <div key={account.id} className="bg-white p-3 rounded-xl border border-gray-200 shadow-sm flex items-center justify-between">
                      <div className="flex items-center gap-3">
                         <div className="w-8 h-8 rounded-full bg-indigo-50 text-indigo-600 flex items-center justify-center shrink-0">
                           <MessageCircle size={16} />
                         </div>
                         <div>
                           <div className="text-sm font-medium text-gray-900">{account.accountName}</div>
                           <div className="text-xs text-gray-500">{account.wechatId}</div>
                         </div>
                      </div>
                      {user.role === Role.ADMIN && (
                        <button 
                          onClick={async () => {
                            if (!confirm(`确定删除「${account.accountName}」?`)) return;
                            try {
                              await wechatAccountApi.delete(account.id);
                              await loadWeChatAccountsForUser(selectedUserId);
                            } catch (err: any) { alert(err?.message || '删除失败'); }
                          }} 
                          className="text-xs text-red-500 bg-red-50 hover:bg-red-100 px-2.5 py-1.5 rounded-lg transition-colors font-medium"
                        >
                          删除
                        </button>
                      )}
                    </div>
                  ))
                )}
              </div>
            )}
          </div>
        </SettingsCard>

        {/* 管理员专属设置模块 */}
        {user.role === Role.ADMIN && (
          <>
            <SettingsCard icon={FileSpreadsheet} title="订单数据导出" subtitle="按时间导出 Excel 表格" onClick={openExportModal} isOpen={false} rightExtra={<ChevronRight size={20} className="text-gray-400" />} />
            
            <SettingsCard 
              icon={Timer} 
              title="异常发货时效" 
              subtitle={`当前: ${shipExceptionHoursStr}小时${shipExceptionMinutesStr}分钟`} 
              onClick={() => setActiveTab(activeTab === 'timeout' ? null : 'timeout')} 
              isOpen={activeTab === 'timeout'}
            >
              <div className="p-4 bg-gray-50 border-t border-gray-100 rounded-b-2xl">
                <label className="block text-xs font-semibold text-gray-500 mb-2 uppercase">超期未发货将标红预警</label>
                <div className="flex gap-3 mb-4">
                  <div className="flex-1 relative">
                    <input 
                      type="number" 
                      value={shipExceptionHoursStr} 
                      onChange={e => setShipExceptionHoursStr(e.target.value.replace(/\D/g, ''))}
                      className="w-full p-3 pr-10 rounded-lg border border-gray-200 text-sm outline-none focus:border-blue-500 bg-white shadow-sm" 
                    />
                    <span className="absolute right-3 top-3.5 text-xs text-gray-400">小时</span>
                  </div>
                  <div className="flex-1 relative">
                    <input 
                      type="number" 
                      value={shipExceptionMinutesStr} 
                      onChange={e => setShipExceptionMinutesStr(e.target.value.replace(/\D/g, ''))}
                      className="w-full p-3 pr-10 rounded-lg border border-gray-200 text-sm outline-none focus:border-blue-500 bg-white shadow-sm" 
                    />
                    <span className="absolute right-3 top-3.5 text-xs text-gray-400">分钟</span>
                  </div>
                </div>
                <button 
                  disabled={savingTimeout}
                  onClick={async () => {
                    const h = Math.max(0, parseInt(shipExceptionHoursStr, 10) || 0);
                    const m = Math.max(0, Math.min(59, parseInt(shipExceptionMinutesStr, 10) || 0));
                    if (h * 60 + m < 1) return alert('请至少设置 1 分钟');
                    setSavingTimeout(true);
                    try {
                      await systemSettingApi.saveShipExceptionTimeout({ hours: h, minutes: m });
                      setShipExceptionTimeoutMinutes(h * 60 + m);
                      setShipExceptionHoursStr(String(h));
                      setShipExceptionMinutesStr(String(m));
                      alert('已保存');
                    } catch (e: any) { alert(e?.message || '保存失败'); } 
                    finally { setSavingTimeout(false); }
                  }}
                  className="w-full py-3 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-sm font-medium transition-colors shadow-sm disabled:opacity-50"
                >
                  {savingTimeout ? '保存中...' : '保存时效设置'}
                </button>
              </div>
            </SettingsCard>

            <SettingsCard 
              icon={Tag} 
              title="品牌选项设置" 
              subtitle={`已配置 ${todayBrands.length} 个品牌`} 
              onClick={() => setActiveTab(activeTab === 'brands' ? null : 'brands')} 
              isOpen={activeTab === 'brands'}
            >
              <div className="p-4 bg-gray-50 border-t border-gray-100 rounded-b-2xl space-y-4">
                <div className="flex flex-wrap gap-2">
                  {todayBrands.length === 0 && <span className="text-xs text-gray-400">暂无品牌</span>}
                  {todayBrands.map((brand, idx) => (
                    <div key={idx} className="bg-white px-3 py-1.5 rounded-lg border border-gray-200 text-sm flex items-center shadow-sm">
                      <span className="text-gray-700">{brand}</span>
                      <button onClick={() => {
                        if(confirm(`确认删除品牌 [${brand}]?`)) {
                          const newBrands = todayBrands.filter((_, i) => i !== idx);
                          setTodayBrands(newBrands);
                          systemSettingApi.saveTodayBrands(newBrands).catch(e => alert(e.message));
                        }
                      }} className="ml-2 text-gray-300 hover:text-red-500 transition-colors"><X size={14}/></button>
                    </div>
                  ))}
                </div>
                <div className="flex gap-2 mt-4 pt-4 border-t border-gray-200/60">
                   <input 
                     placeholder="输入新品牌名称" 
                     value={newBrandInput}
                     onChange={e => setNewBrandInput(e.target.value)}
                     className="flex-1 p-3 rounded-lg border border-gray-200 text-sm outline-none focus:border-blue-500 bg-white shadow-sm"
                   />
                   <button 
                     onClick={() => {
                       const val = newBrandInput.trim();
                       if (val && !todayBrands.includes(val)) {
                         const newBrands = [...todayBrands, val];
                         setTodayBrands(newBrands);
                         setNewBrandInput('');
                         systemSettingApi.saveTodayBrands(newBrands).catch(err => alert(err.message));
                       }
                     }}
                     className="px-5 bg-gray-900 hover:bg-black text-white rounded-lg text-sm font-medium transition-colors shadow-sm whitespace-nowrap"
                   >
                     添加
                   </button>
                </div>
              </div>
            </SettingsCard>

            <SettingsCard icon={Users} title="员工与权限" subtitle="添加成员及分配角色" onClick={() => navigate('/users')} isOpen={false} rightExtra={<ChevronRight size={20} className="text-gray-400" />} />
          </>
        )}

        {/* 退出登录按钮 */}
        <button onClick={onLogout} className="w-full flex items-center justify-center space-x-2 py-4 bg-red-50 hover:bg-red-100 text-red-600 font-medium rounded-2xl transition-colors mt-8 border border-red-100">
           <LogOut size={18} />
           <span>退出当前账号</span>
        </button>

      </div>

      {/* 导出 Modal */}
      <Modal
        title={exportUiPhase === 'done' ? '导出完成' : '导出订单 Excel'}
        open={exportModalOpen}
        onCancel={exportUiPhase === 'count' || exportUiPhase === 'download' ? () => {} : closeExportModal}
        footer={null}
        maskClosable={exportUiPhase === 'idle' || exportUiPhase === 'done'}
        closable={exportUiPhase !== 'count' && exportUiPhase !== 'download'}
        destroyOnClose
        centered
      >
        {exportUiPhase === 'idle' && (
          <div className="space-y-5 pt-2">
            <p className="text-sm text-gray-500">按订单创建时间筛选导出，系统将自动生成 Excel 文件。</p>
            <div className="flex flex-wrap gap-2">
              {([
                { key: 'today' as const, label: '今日' },
                { key: 'yesterday' as const, label: '昨日' },
                { key: 'last7' as const, label: '近七日' },
                { key: 'last30' as const, label: '近30天' },
              ]).map(({ key, label }) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => {
                    const r = getExportPresetRange(key);
                    setExportStart(r.startDate);
                    setExportEnd(r.endDate);
                  }}
                  className="px-4 py-2 rounded-lg text-sm font-medium bg-gray-100 text-gray-700 hover:bg-gray-200 transition-colors"
                >
                  {label}
                </button>
              ))}
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-gray-500 mb-1">开始日期</label>
                <input type="date" value={exportStart} onChange={(e) => setExportStart(e.target.value)} className="w-full border border-gray-200 rounded-lg p-2.5 text-sm outline-none focus:border-blue-500" />
              </div>
              <div>
                <label className="block text-xs font-semibold text-gray-500 mb-1">结束日期</label>
                <input type="date" value={exportEnd} onChange={(e) => setExportEnd(e.target.value)} className="w-full border border-gray-200 rounded-lg p-2.5 text-sm outline-none focus:border-blue-500" />
              </div>
            </div>
            <button type="button" onClick={runExport} className="w-full py-3 mt-2 rounded-xl bg-blue-600 text-white text-sm font-medium hover:bg-blue-700 shadow-sm transition-colors">
              执行导出
            </button>
          </div>
        )}
        {exportUiPhase === 'count' && (
          <div className="flex flex-col items-center py-12 gap-4">
            <Spin size="large" />
            <span className="text-sm text-gray-600 font-medium">正在检索符合条件的订单...</span>
          </div>
        )}
        {exportUiPhase === 'download' && (
          <div className="py-8 space-y-4 text-center">
            <p className="text-sm text-gray-600">
              共发现 <span className="font-bold text-blue-600 text-lg mx-1">{exportTotalRows}</span> 条订单数据
            </p>
            <p className="text-xs text-gray-400 mb-4">正在生成 Excel 文件，请勿关闭弹窗...</p>
            <div className="px-6"><Progress percent={exportProgressPct} status="active" strokeColor="#2563eb" /></div>
          </div>
        )}
        {exportUiPhase === 'done' && (
          <div className="space-y-6 pt-4 text-center">
            <div className="w-16 h-16 bg-green-100 text-green-600 rounded-full flex items-center justify-center mx-auto mb-2">
              <Download size={32} />
            </div>
            <p className="text-base text-gray-800 font-medium">成功导出 {exportTotalRows} 条订单！</p>
            <p className="text-sm text-gray-500">文件已保存到您的本地下载目录中。</p>
            <button type="button" onClick={closeExportModal} className="w-full py-3 rounded-xl bg-gray-100 text-gray-800 text-sm font-medium hover:bg-gray-200 transition-colors">
              关闭窗口
            </button>
          </div>
        )}
      </Modal>

    </div>
  );
};

// --- 重构提取的可复用手风琴卡片组件 ---
function SettingsCard({ icon: Icon, title, subtitle, onClick, isOpen, children, rightExtra }: any) {
  return (
    <div className="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden transition-all">
      <div onClick={onClick} className="p-4 flex items-center justify-between cursor-pointer hover:bg-gray-50/50 transition-colors active:bg-gray-50">
        <div className="flex items-center space-x-3">
          <div className="w-10 h-10 rounded-full bg-gray-50 border border-gray-100 flex items-center justify-center text-gray-600 shrink-0 shadow-sm">
             <Icon size={20} />
          </div>
          <div className="min-w-0">
            <div className="text-sm font-bold text-gray-900 truncate">{title}</div>
            <div className="text-xs text-gray-500 truncate mt-0.5">{subtitle}</div>
          </div>
        </div>
        <div className="shrink-0 ml-4">
          {rightExtra ? rightExtra : <ChevronDown size={20} className={`text-gray-400 transition-transform duration-300 ${isOpen ? "rotate-180" : "rotate-0"}`} />}
        </div>
      </div>
      <div className={`grid transition-[grid-template-rows] duration-300 ease-in-out ${isOpen ? 'grid-rows-[1fr]' : 'grid-rows-[0fr]'}`}>
        <div className="overflow-hidden">
          {children}
        </div>
      </div>
    </div>
  );
}