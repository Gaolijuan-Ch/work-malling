import React, { useState, useEffect } from 'react';
import { User, Order, OrderStatus, Role, WeChatAccount } from '../types';
import { Save, LogOut, Camera, Smartphone, User as UserIcon, Users, ChevronRight, MessageCircle, Tag, X, Clock, Download, FileSpreadsheet } from 'lucide-react';
import { Avatar } from '../components/Avatar';
import { useNavigate } from 'react-router-dom';
import { getOrderStatusText, getProductDisplayName } from '../utils/status';
import { wechatAccountApi, userApi, systemSettingApi, financeApi, orderApi, fetchOrdersExportExcel } from '../api';
import { Modal, Progress, Spin } from 'antd';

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
  const [isEditing, setIsEditing] = useState(false);
  const [profileStats, setProfileStats] = useState<{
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
  } | null>(null);
  const [profitRange, setProfitRange] = useState<'today' | '7' | '30'>('today');
  const canViewFinance = permissions.length === 0 || permissions.includes('finance:view');
  /** 查看成本价：无此权限时不展示成本相关数据（后端已脱敏为 0） */
  const canViewCost = permissions.length === 0 || permissions.includes('order:view-cost') || permissions.includes('order:cost');
  useEffect(() => {
    if (canViewFinance) financeApi.getProfileStats().then(setProfileStats).catch(() => setProfileStats(null));
  }, [canViewFinance]);
  const [formData, setFormData] = useState({
    name: user.name,
    phone: user.phone || '',
    avatar: user.avatar,
    avatarFile: undefined as File | undefined,
  });
  const [wechatAccounts, setWechatAccounts] = useState<WeChatAccount[]>([]);
  const [adminUsers, setAdminUsers] = useState<User[]>([]);
  const [selectedUserId, setSelectedUserId] = useState<string>('');
  const [wechatLoading, setWechatLoading] = useState(false);
  const [newWeChat, setNewWeChat] = useState({ wechatId: '', accountName: '' });
  const [todayBrands, setTodayBrands] = useState<string[]>([]);
  const [newBrandInput, setNewBrandInput] = useState('');
  const [shipExceptionTimeoutMinutes, setShipExceptionTimeoutMinutes] = useState<number>(720);
  const [shipExceptionHoursStr, setShipExceptionHoursStr] = useState<string>('');
  const [shipExceptionMinutesStr, setShipExceptionMinutesStr] = useState<string>('');
  const [savingTimeout, setSavingTimeout] = useState(false);

  const [exportModalOpen, setExportModalOpen] = useState(false);
  const [exportStart, setExportStart] = useState('');
  const [exportEnd, setExportEnd] = useState('');
  const [exportUiPhase, setExportUiPhase] = useState<'idle' | 'count' | 'download' | 'done'>('idle');
  const [exportTotalRows, setExportTotalRows] = useState(0);
  const [exportProgressPct, setExportProgressPct] = useState(0);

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

  useEffect(() => {
    const init = async () => {
      if (user.role === Role.ADMIN) {
        // 管理员加载客服列表
        try {
          const res = await userApi.listUsers({ page: 1, limit: 100, role: Role.CS });
          setAdminUsers(res.list || []);
        } catch (err) {
          console.error('加载客服列表失败', err);
        }
      } else {
        // 客服/发货员只加载自己的微信账号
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

  const total = orders.length;
  const completed = orders.filter(o => o.status === OrderStatus.COMPLETED).length;
  const pending = orders.filter(o => o.status === OrderStatus.PENDING_SHIP).length;

  const handleSave = () => {
    onUpdateUser({ name: formData.name, phone: formData.phone, avatarFile: formData.avatarFile })
      .then(() => setIsEditing(false))
      .catch((err) => alert(err?.message || '保存失败'));
  };

  const handleAvatarChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      const url = URL.createObjectURL(e.target.files[0]);
      setFormData({ ...formData, avatar: url, avatarFile: e.target.files[0] });
    }
  }

  return (
    <div className="space-y-6 max-w-lg mx-auto">
      {/* Profile Card */}
      <div className="bg-white p-6 rounded-xl shadow-sm border border-gray-100">
        <div className="flex flex-col items-center mb-6">
          <div className="relative">
            <Avatar name={formData.name} url={formData.avatar} size="xl" />
            {isEditing && (
              <label className="absolute bottom-0 right-0 bg-indigo-600 rounded-full p-2 text-white shadow-sm cursor-pointer">
                <Camera size={16} />
                <input type="file" className="hidden" accept="image/*" onChange={handleAvatarChange} />
              </label>
            )}
          </div>

          {isEditing ? (
            <div className="w-full space-y-3 mt-4">
              <div>
                <label className="text-xs font-bold text-gray-500 uppercase">姓名</label>
                <div className="flex items-center border border-gray-300 rounded-lg p-2 bg-white">
                  <UserIcon size={16} className="text-gray-400 mr-2" />
                  <input
                    className="flex-1 outline-none text-sm"
                    value={formData.name}
                    onChange={e => setFormData({ ...formData, name: e.target.value })}
                  />
                </div>
              </div>
              <div>
                <label className="text-xs font-bold text-gray-500 uppercase">手机号</label>
                <div className="flex items-center border border-gray-300 rounded-lg p-2 bg-white">
                  <Smartphone size={16} className="text-gray-400 mr-2" />
                  <input
                    className="flex-1 outline-none text-sm"
                    value={formData.phone}
                    onChange={e => setFormData({ ...formData, phone: e.target.value })}
                  />
                </div>
              </div>
            </div>
          ) : (
            <div className="text-center mt-3">
              <h2 className="text-xl font-bold text-gray-900">{user.name}</h2>
              <p className="text-sm text-gray-500 mb-1">{user.role}</p>
              <p className="text-sm text-gray-500">{user.phone || '未设置手机号'}</p>
            </div>
          )}
        </div>

        <div className="flex gap-3">
          {isEditing ? (
            <button onClick={handleSave} className="flex-1 bg-indigo-600 text-white py-2.5 rounded-lg flex items-center justify-center text-sm font-medium shadow-sm hover:bg-indigo-700 transition-colors">
              <Save className="w-4 h-4 mr-2" /> 保存资料
            </button>
          ) : (
            <button onClick={() => setIsEditing(true)} className="flex-1 bg-gray-50 border border-gray-200 text-gray-800 py-2.5 rounded-lg text-sm font-medium hover:bg-gray-100 transition-colors">
              编辑资料
            </button>
          )}
          <button onClick={() => onLogout()} className="flex-1 bg-red-50 border border-red-100 text-red-600 py-2.5 rounded-lg flex items-center justify-center text-sm font-medium hover:bg-red-100 transition-colors">
            <LogOut className="w-4 h-4 mr-2" /> 退出登录
          </button>
        </div>
      </div>

      {user.role === Role.ADMIN && (
        <div className="bg-white p-5 rounded-xl shadow-sm border border-gray-100">
          <div className="flex items-center gap-2 mb-3">
            <div className="w-9 h-9 rounded-lg bg-emerald-50 flex items-center justify-center text-emerald-600">
              <FileSpreadsheet className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-bold text-gray-900 text-sm">订单 Excel 导出</h3>
              <p className="text-xs text-gray-500">按录入时间导出全部订单，仅管理员可用</p>
            </div>
          </div>
          <button
            type="button"
            onClick={openExportModal}
            className="w-full flex items-center justify-center gap-2 py-2.5 rounded-xl bg-emerald-600 text-white text-sm font-medium hover:bg-emerald-700 active:opacity-95"
          >
            <Download className="w-4 h-4" />
            选择时间并导出
          </button>
        </div>
      )}

      {/* WeChat Accounts Management */}
      <div
        className={`bg-white rounded-xl shadow-sm border border-gray-100 overflow-hidden ${user.role === Role.ADMIN ? 'cursor-pointer active:bg-gray-50' : ''
          }`}
        onClick={() => {
          if (user.role === Role.ADMIN) {
            navigate('/wechat-admin');
          }
        }}
      >
        <div className="px-5 py-3 border-b border-gray-100 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <MessageCircle className="w-5 h-5 text-indigo-600" />
            <div className="font-bold text-gray-800">微信账号管理</div>
          </div>
        </div>

        {/* 管理员：在此分配微信号给客服；非管理员：只读查看自己的微信号 */}
        {user.role === Role.ADMIN ? (
          <div className="p-4 space-y-4">
            {/* 选择客服 */}
            <div>
              <label className="block text-xs font-medium text-gray-700 mb-1">
                选择客服
              </label>
              <select
                value={selectedUserId}
                onChange={async (e) => {
                  const id = e.target.value;
                  setSelectedUserId(id);
                  setNewWeChat({ wechatId: '', accountName: '' });
                  await loadWeChatAccountsForUser(id);
                }}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
              >
                <option value="">请选择客服账号</option>
                {adminUsers.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.name}（{u.username}）
                  </option>
                ))}
              </select>
            </div>

            {selectedUserId ? (
              <>
                {/* 为选中客服添加微信号 */}
                <div className="space-y-2">
                  <div className="grid grid-cols-1 gap-2">
                    <input
                      type="text"
                      placeholder="微信号"
                      value={newWeChat.wechatId}
                      onChange={(e) =>
                        setNewWeChat((prev) => ({
                          ...prev,
                          wechatId: e.target.value,
                        }))
                      }
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                    />
                    <input
                      type="text"
                      placeholder="账号名称（如：微信一号）"
                      value={newWeChat.accountName}
                      onChange={(e) =>
                        setNewWeChat((prev) => ({
                          ...prev,
                          accountName: e.target.value,
                        }))
                      }
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                    />
                  </div>
                  <button
                    onClick={async () => {
                      if (!newWeChat.wechatId || !newWeChat.accountName) {
                        alert('请输入微信号和账号名称');
                        return;
                      }
                      try {
                        await wechatAccountApi.create({
                          userId: selectedUserId,
                          wechatId: newWeChat.wechatId,
                          accountName: newWeChat.accountName,
                        });
                        setNewWeChat({ wechatId: '', accountName: '' });
                        await loadWeChatAccountsForUser(selectedUserId);
                        alert('微信账号已添加');
                      } catch (err: any) {
                        alert(err?.message || '添加微信账号失败');
                      }
                    }}
                    className="w-full bg-indigo-600 text-white py-2 rounded-lg text-sm font-medium hover:bg-indigo-700"
                  >
                    为该客服添加微信号
                  </button>
                </div>

                {/* 该客服已有微信号列表 */}
                <div className="mt-4 border-t border-gray-100 pt-3">
                  {wechatLoading ? (
                    <div className="text-center text-sm text-gray-500 py-4">
                      加载中...
                    </div>
                  ) : wechatAccounts.length === 0 ? (
                    <div className="text-center text-sm text-gray-500 py-4">
                      该客服暂无微信账号
                    </div>
                  ) : (
                    <div className="divide-y divide-gray-50">
                      {wechatAccounts.map((account) => (
                        <div
                          key={account.id}
                          className="py-3 flex items-center justify-between"
                        >
                          <div className="flex items-center gap-3">
                            <div className="p-2 bg-indigo-100 text-indigo-600 rounded-lg">
                              <MessageCircle size={18} />
                            </div>
                            <div>
                              <div className="font-medium text-gray-900">
                                {account.accountName}
                              </div>
                              <div className="text-xs text-gray-500">
                                {account.wechatId}
                              </div>
                            </div>
                          </div>
                          <button
                            onClick={async () => {
                              if (
                                !confirm(
                                  `确定要删除「${account.accountName}」这个微信账号吗？`,
                                )
                              )
                                return;
                              try {
                                await wechatAccountApi.delete(account.id);
                                await loadWeChatAccountsForUser(selectedUserId);
                                alert('微信账号已删除');
                              } catch (err: any) {
                                alert(err?.message || '删除失败');
                              }
                            }}
                            className="text-red-500 hover:text-red-700 text-xs"
                          >
                            删除
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </>
            ) : (
              <div className="text-xs text-gray-500">
                请选择一个客服后，再为其添加或管理微信账号。
              </div>
            )}
          </div>
        ) : (
          <div className="divide-y divide-gray-50">
            {wechatAccounts.length === 0 ? (
              <div className="p-4 text-center text-sm text-gray-500">
                暂无微信账号，请联系管理员分配
              </div>
            ) : (
              wechatAccounts.map((account) => (
                <div
                  key={account.id}
                  className="p-4 flex items-center justify-between hover:bg-gray-50"
                >
                  <div className="flex items-center gap-3">
                    <div className="p-2 bg-indigo-100 text-indigo-600 rounded-lg">
                      <MessageCircle size={18} />
                    </div>
                    <div>
                      <div className="font-medium text-gray-900">
                        {account.accountName}
                      </div>
                      <div className="text-xs text-gray-500">
                        {account.wechatId}
                      </div>
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>
        )}
      </div>

      {/* Admin Quick Actions */}
      {user.role === Role.ADMIN && (
        <div className="bg-white rounded-xl shadow-sm border border-gray-100 overflow-hidden mb-6">
          <div className="px-5 py-3 border-b border-gray-100 font-bold text-gray-800 text-sm uppercase bg-gray-50">管理员功能</div>

          {/* User Management Link */}
          <div
            onClick={() => navigate('/users')}
            className="p-4 flex items-center justify-between cursor-pointer hover:bg-gray-50 transition-colors active:bg-gray-100 border-b border-gray-50"
          >
            <div className="flex items-center gap-3">
              <div className="p-2 bg-indigo-100 text-indigo-600 rounded-lg">
                <Users size={20} />
              </div>
              <div>
                <div className="font-medium text-gray-900">用户管理</div>
                <div className="text-xs text-gray-500">添加、编辑员工账号及权限</div>
              </div>
            </div>
            <ChevronRight size={18} className="text-gray-400" />
          </div>

          {/* 发货超时异常时间 - 苹果风格 */}
          <div className="px-4 pb-5">
            <div className="mb-2 flex items-start gap-3">
              <div className="flex-shrink-0 w-9 h-9 rounded-xl bg-amber-100 flex items-center justify-center">
                <Clock size={20} className="text-amber-600" />
              </div>
              <div className="min-w-0 flex-1">
                <h3 className="text-[13px] font-semibold text-gray-900">发货超时异常时间</h3>
                <p className="text-[12px] text-gray-500 mt-0.5">待发货超过此时长未发货将自动标为异常</p>
              </div>
            </div>
            <div className="rounded-2xl bg-gray-50/80 overflow-hidden border border-gray-200/60">
              <div className="flex items-center justify-between px-4 py-3.5 border-b border-gray-200/50">
                <span className="text-[15px] text-gray-700">小时</span>
                <input
                  type="text"
                  inputMode="numeric"
                  pattern="[0-9]*"
                  value={shipExceptionHoursStr}
                  onChange={e => {
                    const v = e.target.value.replace(/\D/g, '');
                    if (v === '' || parseInt(v, 10) <= 720) setShipExceptionHoursStr(v);
                  }}
                  placeholder="0"
                  className="w-20 text-right text-[17px] font-medium text-gray-900 bg-transparent border-0 outline-none focus:ring-0"
                />
              </div>
              <div className="flex items-center justify-between px-4 py-3.5">
                <span className="text-[15px] text-gray-700">分钟</span>
                <input
                  type="text"
                  inputMode="numeric"
                  pattern="[0-9]*"
                  value={shipExceptionMinutesStr}
                  onChange={e => {
                    const v = e.target.value.replace(/\D/g, '');
                    if (v === '' || parseInt(v, 10) <= 59) setShipExceptionMinutesStr(v);
                  }}
                  placeholder="0"
                  className="w-20 text-right text-[17px] font-medium text-gray-900 bg-transparent border-0 outline-none focus:ring-0"
                />
              </div>
            </div>
            <button
              disabled={savingTimeout}
              onClick={async () => {
                const h = Math.max(0, parseInt(shipExceptionHoursStr, 10) || 0);
                const m = Math.max(0, Math.min(59, parseInt(shipExceptionMinutesStr, 10) || 0));
                const total = h * 60 + m;
                if (total < 1) {
                  alert('请至少设置 1 分钟');
                  return;
                }
                setSavingTimeout(true);
                try {
                  await systemSettingApi.saveShipExceptionTimeout({ hours: h, minutes: m });
                  setShipExceptionTimeoutMinutes(total);
                  setShipExceptionHoursStr(String(h));
                  setShipExceptionMinutesStr(String(m));
                  alert('已保存');
                } catch (e: any) {
                  alert(e?.message || '保存失败');
                } finally {
                  setSavingTimeout(false);
                }
              }}
              className="mt-4 w-full py-3.5 rounded-xl bg-[#007AFF] text-white text-[16px] font-semibold active:opacity-80 disabled:opacity-50 disabled:active:opacity-50 transition-opacity"
            >
              {savingTimeout ? '保存中…' : '保存'}
            </button>
          </div>

          {/* Today's Brand Management */}
          <div className="p-4">
            <div className="flex items-center gap-3 mb-3">
              <div className="p-2 bg-pink-100 text-pink-600 rounded-lg">
                <Tag size={20} />
              </div>
              <div>
                <div className="font-medium text-gray-900">今日品牌管理</div>
                <div className="text-xs text-gray-500">设置下单页面的品牌选项</div>
              </div>
            </div>

            <div className="space-y-3 pl-2">
              <div className="flex flex-wrap gap-2">
                {todayBrands.map((brand, idx) => (
                  <span key={idx} className="bg-gray-100 text-gray-800 px-2 py-1 rounded-md text-sm flex items-center gap-1">
                    {brand}
                    <X
                      size={14}
                      className="cursor-pointer text-gray-400 hover:text-red-500"
                      onClick={() => {
                        Modal.confirm({
                          title: '确认删除',
                          content: `确定要删除今日品牌「${brand}」吗？`,
                          okText: '确定',
                          cancelText: '取消',
                          onOk: () => {
                            const newBrands = todayBrands.filter((_, i) => i !== idx);
                            setTodayBrands(newBrands);
                            systemSettingApi.saveTodayBrands(newBrands).catch(e => alert(e.message));
                          },
                        });
                      }}
                    />
                  </span>
                ))}
              </div>
              <div className="flex gap-2">
                <input
                  className="flex-1 border border-gray-300 rounded-lg px-3 py-1.5 text-sm outline-none focus:ring-2 focus:ring-indigo-500"
                  placeholder="输入新品牌..."
                  value={newBrandInput}
                  onChange={e => setNewBrandInput(e.target.value)}
                  onKeyDown={e => {
                    if (e.key === 'Enter' && newBrandInput.trim()) {
                      const val = newBrandInput.trim();
                      if (!todayBrands.includes(val)) {
                        const newBrands = [...todayBrands, val];
                        setTodayBrands(newBrands);
                        setNewBrandInput('');
                        systemSettingApi.saveTodayBrands(newBrands).catch(err => alert(err.message));
                      }
                    }
                  }}
                />
                <button
                  className="bg-indigo-600 text-white px-3 py-1.5 rounded-lg text-sm font-medium hover:bg-indigo-700"
                  onClick={() => {
                    if (newBrandInput.trim()) {
                      const val = newBrandInput.trim();
                      if (!todayBrands.includes(val)) {
                        const newBrands = [...todayBrands, val];
                        setTodayBrands(newBrands);
                        setNewBrandInput('');
                        systemSettingApi.saveTodayBrands(newBrands).catch(err => alert(err.message));
                      }
                    }
                  }}
                >
                  添加
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Stats Grid */}
      <div className="grid grid-cols-2 gap-4">
        <div
          className="bg-white p-5 rounded-xl shadow-sm text-center border border-gray-100 cursor-pointer hover:bg-gray-50 transition-colors"
          onClick={() => navigate('/orders?filter=all')}
        >
          <div className="text-3xl font-bold text-indigo-600 mb-1">{total}</div>
          <div className="text-xs font-medium text-gray-500 uppercase tracking-wide">转卖商品数量</div>
        </div>
        <div
          className="bg-white p-5 rounded-xl shadow-sm text-center border border-gray-100 cursor-pointer hover:bg-gray-50 transition-colors"
          onClick={() => navigate('/orders?filter=refund')}
        >
          <div className="text-3xl font-bold text-green-600 mb-1">{
            orders.filter(o => o.status === OrderStatus.RETURN_EXCHANGE).length
          }</div>
          <div className="text-xs font-medium text-gray-500 uppercase tracking-wide">退换货处理数量</div>
        </div>
        <div
          className="bg-white p-5 rounded-xl shadow-sm text-center border border-gray-100 col-span-2 flex items-center justify-between px-8 cursor-pointer hover:bg-gray-50 transition-colors"
          onClick={() => navigate('/orders?filter=pending')}
        >
          <div className="text-left">
            <div className="text-3xl font-bold text-yellow-500 mb-1">{pending}</div>
            <div className="text-xs font-medium text-gray-500 uppercase tracking-wide">待处理订单</div>
          </div>
          <div className="h-10 w-10 rounded-full bg-yellow-100 flex items-center justify-center text-yellow-600">
            <Smartphone size={20} />
          </div>
        </div>
      </div>

      {/* 盈利与结账统计：有 finance:view 时展示；切换今日/7日/30日时上方统计随动 */}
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
          <div className="bg-white rounded-xl shadow-sm border border-gray-100 overflow-hidden">
            <div className="px-5 py-3 border-b border-gray-100 font-bold text-gray-800">盈利与结账统计</div>
            <div className="p-4 space-y-4">
              {canViewCost && <p className="text-xs text-gray-500">盈利 = 售价 − 成本价（含运费、佣金等扣除）</p>}
              <div className="flex gap-2">
                <button type="button" onClick={() => setProfitRange('today')} className={`flex-1 py-2 rounded-lg text-sm font-medium ${profitRange === 'today' ? 'bg-indigo-600 text-white' : 'bg-gray-100 text-gray-600'}`}>今日</button>
                <button type="button" onClick={() => setProfitRange('7')} className={`flex-1 py-2 rounded-lg text-sm font-medium ${profitRange === '7' ? 'bg-indigo-600 text-white' : 'bg-gray-100 text-gray-600'}`}>7日</button>
                <button type="button" onClick={() => setProfitRange('30')} className={`flex-1 py-2 rounded-lg text-sm font-medium ${profitRange === '30' ? 'bg-indigo-600 text-white' : 'bg-gray-100 text-gray-600'}`}>30日</button>
              </div>
              <div className={`grid gap-3 ${canViewCost ? 'grid-cols-2' : 'grid-cols-1'}`}>
                <div className="rounded-lg bg-gray-50 p-3 text-center">
                  <div className="text-lg font-bold text-gray-900">¥{periodProfit.toFixed(2)}</div>
                  <div className="text-xs text-gray-500">{rangeLabel}总盈利</div>
                </div>
                {canViewCost && (
                  <div className="rounded-lg bg-gray-50 p-3 text-center">
                    <div className="text-sm font-semibold text-red-600">¥{periodCost.toFixed(2)}</div>
                    <div className="text-xs text-gray-500">{rangeLabel}总成本价</div>
                  </div>
                )}
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="rounded-lg bg-emerald-50 p-3 text-center">
                  <div className="text-lg font-bold text-emerald-700">{periodSettledCount}</div>
                  <div className="text-xs text-gray-500">{rangeLabel}已结账笔数</div>
                  <div className="text-sm font-medium text-emerald-600 mt-0.5">¥{periodSettledAmount.toFixed(2)}</div>
                </div>
                <div className="rounded-lg bg-amber-50 p-3 text-center">
                  <div className="text-lg font-bold text-amber-700">{periodUnsettledCount}</div>
                  <div className="text-xs text-gray-500">{rangeLabel}未结账笔数</div>
                  <div className="text-sm font-medium text-amber-600 mt-0.5">¥{periodUnsettledAmount.toFixed(2)}</div>
                </div>
              </div>
              <div className="rounded-lg bg-slate-50 p-3 text-center">
                <div className="text-lg font-bold text-slate-800">¥{periodRevenue.toFixed(2)}</div>
                <div className="text-xs text-gray-500">{rangeLabel}总销售额</div>
              </div>
              <div className="rounded-lg bg-indigo-50 p-4 text-center space-y-1">
                <div className="text-2xl font-bold text-indigo-700">¥{periodProfit.toFixed(2)}</div>
                <div className="text-xs text-gray-500">{rangeLabel}盈利</div>
                {canViewCost && (
                  <>
                    <div className="text-sm font-semibold text-red-600">成本价 ¥{periodCost.toFixed(2)}</div>
                    <div className="text-xs text-gray-500">{rangeLabel}成本</div>
                  </>
                )}
              </div>
            </div>
          </div>
        );
      })()}

      {/* Recent History List */}
      <div className="bg-white rounded-xl shadow-sm border border-gray-100 overflow-hidden">
        <div className="px-5 py-4 border-b border-gray-100 font-bold text-gray-800">历史订单 (最近5笔)</div>
        <div className="divide-y divide-gray-50">
          {orders.slice(0, 5).map(o => (
            <div
              key={o.id}
              className="p-4 flex justify-between items-center hover:bg-gray-50 transition-colors cursor-pointer"
              onClick={() => navigate(`/orders?orderId=${o.id}`)}
            >
              <div>
                <div className="font-medium text-sm text-gray-900">{getProductDisplayName(o)}</div>
                <div className="text-xs text-gray-500 mt-0.5">{o.createdAt.split('T')[0]} · {o.customerName}</div>
              </div>
              <span className={`px-2 py-1 text-xs rounded-full font-medium ${o.status === OrderStatus.COMPLETED ? 'bg-green-100 text-green-700' :
                o.status === OrderStatus.PENDING_SHIP ? 'bg-yellow-100 text-yellow-700' :
                  'bg-gray-100 text-gray-600'
                }`}>
                {getOrderStatusText(o.status)}
              </span>
            </div>
          ))}
        </div>
      </div>

      <Modal
        title={exportUiPhase === 'done' ? '导出完成' : '导出订单 Excel'}
        open={exportModalOpen}
        onCancel={exportUiPhase === 'count' || exportUiPhase === 'download' ? () => {} : closeExportModal}
        footer={null}
        maskClosable={exportUiPhase === 'idle' || exportUiPhase === 'done'}
        closable={exportUiPhase !== 'count' && exportUiPhase !== 'download'}
        keyboard={exportUiPhase === 'idle' || exportUiPhase === 'done'}
        destroyOnClose
      >
        {exportUiPhase === 'idle' && (
          <div className="space-y-4">
            <p className="text-sm text-gray-500">按订单录入时间（创建时间）筛选，导出为 Excel 文件。</p>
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
                  className="px-3 py-1.5 rounded-lg text-sm bg-gray-100 text-gray-800 hover:bg-gray-200"
                >
                  {label}
                </button>
              ))}
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-sm text-gray-600 w-10">开始</span>
              <input
                type="date"
                value={exportStart}
                onChange={(e) => setExportStart(e.target.value)}
                className="border border-gray-200 rounded-lg px-2 py-1.5 text-sm flex-1 min-w-[140px]"
              />
              <span className="text-sm text-gray-600 w-10">结束</span>
              <input
                type="date"
                value={exportEnd}
                onChange={(e) => setExportEnd(e.target.value)}
                className="border border-gray-200 rounded-lg px-2 py-1.5 text-sm flex-1 min-w-[140px]"
              />
            </div>
            <button
              type="button"
              onClick={runExport}
              className="w-full py-2.5 rounded-xl bg-emerald-600 text-white text-sm font-medium hover:bg-emerald-700"
            >
              开始导出
            </button>
          </div>
        )}
        {exportUiPhase === 'count' && (
          <div className="flex flex-col items-center py-10 gap-3">
            <Spin />
            <span className="text-sm text-gray-600">正在统计订单数量…</span>
          </div>
        )}
        {exportUiPhase === 'download' && (
          <div className="py-4 space-y-3">
            <p className="text-sm text-gray-600">
              共 <span className="font-semibold text-gray-900">{exportTotalRows}</span> 条订单，正在生成并下载文件…
            </p>
            <Progress percent={exportProgressPct} status="active" />
          </div>
        )}
        {exportUiPhase === 'done' && (
          <div className="space-y-4 pt-1">
            <p className="text-sm text-gray-800">共 {exportTotalRows} 条订单已成功导出到本地。</p>
            <button
              type="button"
              onClick={closeExportModal}
              className="w-full py-2.5 rounded-xl bg-indigo-600 text-white text-sm font-medium hover:bg-indigo-700"
            >
              确定
            </button>
          </div>
        )}
      </Modal>
    </div>
  );
};