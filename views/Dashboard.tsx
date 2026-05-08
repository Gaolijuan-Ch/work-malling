import React, { useEffect, useMemo, useState } from 'react';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Legend } from 'recharts';
import { DollarSign, ShoppingBag, Truck, AlertCircle, Package, RotateCcw, CircleDollarSign, Hash, ArrowLeftRight } from 'lucide-react';
import { Order, OrderStatus, Role, User, WeChatAccount } from '../types';
import { financeApi, orderApi, wechatAccountApi } from '../api';
import { getOrderStatusText, getProductDisplayName } from '../utils/status';
import { useNavigate } from 'react-router-dom';

interface DashboardProps {
  orders: Order[];
  user: User;
}

type HomeRange = 'today' | 'yesterday' | 'last7' | 'last30';

const HOME_RANGE_LABEL: Record<HomeRange, string> = {
  today: '今日',
  yesterday: '昨日',
  last7: '近7日',
  last30: '近30日',
};

const StatCard: React.FC<{ title: string; value: string | number; icon: any; color: string }> = ({ title, value, icon: Icon, color }) => (
  <div className="bg-white rounded-xl shadow-sm p-6 flex items-center border border-gray-100">
    <div className={`p-4 rounded-full ${color} bg-opacity-10 mr-4`}>
      <Icon className={`w-8 h-8 ${color.replace('bg-', 'text-')}`} />
    </div>
    <div>
      <p className="text-sm font-medium text-gray-500">{title}</p>
      <p className="text-2xl font-bold text-gray-900">{value}</p>
    </div>
  </div>
);

const HomeStatCard: React.FC<{ title: string; value: number; icon: any; color: string }> = ({ title, value, icon: Icon, color }) => (
  <div className="bg-gray-50 rounded-lg sm:rounded-xl p-2.5 sm:p-3 flex items-center gap-2 sm:gap-2.5 border border-gray-100 min-w-0">
    <div className={`p-1.5 sm:p-2 rounded-lg sm:rounded-xl ${color} bg-opacity-10 shrink-0`}>
      <Icon className={`w-4 h-4 sm:w-5 sm:h-5 ${color.replace('bg-', 'text-')}`} />
    </div>
    <div className="min-w-0 flex-1">
      <p className="text-[10px] sm:text-xs font-medium text-gray-500 leading-snug line-clamp-2 break-words hyphens-auto">{title}</p>
      <p className="mt-0.5 text-sm sm:text-base md:text-lg font-bold text-gray-900 tabular-nums leading-none break-all">{value}</p>
    </div>
  </div>
);

export const Dashboard: React.FC<DashboardProps> = ({ orders, user }) => {
  const navigate = useNavigate();
  const pendingOrders = orders.filter(o => o.status === OrderStatus.PENDING_EXCEPTION).length;
  const shippingOrders = orders.filter(o => o.status === OrderStatus.PENDING_SHIP).length;
  const [homeRange, setHomeRange] = useState<HomeRange>('today');
  const [homeWechatId, setHomeWechatId] = useState('');
  const [wechatAccounts, setWechatAccounts] = useState<WeChatAccount[]>([]);
  const [homeStats, setHomeStats] = useState<{
    ordersCount: number;
    shippedCount: number;
    returnCount: number;
    refundCount: number;
    soldQuantity: number;
    soldAmount: number;
    swapQuantity: number;
    toOrderQuantity: number;
  } | null>(null);

  useEffect(() => {
    wechatAccountApi
      .list(user.role === Role.ADMIN ? 'ALL' : undefined)
      .then(setWechatAccounts)
      .catch(() => setWechatAccounts([]));
  }, [user.role]);

  useEffect(() => {
    orderApi
      .getHomeStats(homeRange, homeWechatId || undefined)
      .then((d) => {
        setHomeStats({
          ordersCount: d.ordersCount,
          shippedCount: d.shippedCount,
          returnCount: d.returnCount,
          refundCount: d.refundCount,
          soldQuantity: d.soldQuantity,
          soldAmount: d.soldAmount,
          swapQuantity: d.swapQuantity,
          toOrderQuantity: d.toOrderQuantity,
        });
      })
      .catch(() => setHomeStats(null));
  }, [homeRange, homeWechatId]);

  const rangePrefix = HOME_RANGE_LABEL[homeRange];

  const [stats, setStats] = useState<null | {
    totalRevenue: number;
    totalProfit: number;
    chartData: Array<{ date: string; revenue: number; profit: number; orders: number }>;
  }>(null);

  useEffect(() => {
    financeApi.stats().then((d) => {
      setStats({ totalRevenue: d.totalRevenue, totalProfit: d.totalProfit, chartData: d.chartData || [] });
    }).catch(() => {
      setStats(null);
    });
  }, []);

  const todayRevenue = useMemo(() => {
    if (!stats?.chartData?.length) return 0;
    return stats.chartData[stats.chartData.length - 1]?.revenue || 0;
  }, [stats]);

  return (
    <div className="space-y-6">
      <div className="bg-white rounded-xl shadow-sm border border-gray-100 p-3 sm:p-4 md:p-5 space-y-3 sm:space-y-4 min-w-0 overflow-x-hidden">
        <div className="flex flex-col gap-2 sm:gap-3 min-w-0">
          <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-2 sm:gap-3 min-w-0">
            <h2 className="text-xs sm:text-sm md:text-base font-bold text-gray-800 leading-snug break-words shrink min-w-0">
              销售与退换（按创建/进入退换时间）
            </h2>
            <div className="flex flex-wrap gap-1.5 sm:gap-2 shrink-0">
              {(['today', 'yesterday', 'last7', 'last30'] as const).map((r) => (
                <button
                  key={r}
                  type="button"
                  onClick={() => setHomeRange(r)}
                  className={`px-2 py-1 sm:px-3 sm:py-1.5 rounded-md sm:rounded-lg text-xs sm:text-sm font-medium transition-colors ${
                    homeRange === r ? 'bg-indigo-600 text-white' : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
                  }`}
                >
                  {HOME_RANGE_LABEL[r]}
                </button>
              ))}
            </div>
          </div>
          <div className="flex flex-col sm:flex-row sm:items-center gap-1.5 sm:gap-2 min-w-0">
            <label className="text-xs sm:text-sm text-gray-600 shrink-0">微信号</label>
            <select
              value={homeWechatId}
              onChange={(e) => setHomeWechatId(e.target.value)}
              className="w-full min-w-0 sm:w-64 max-w-full rounded-lg border border-gray-200 bg-white px-2.5 py-1.5 sm:px-3 sm:py-2 text-xs sm:text-sm text-gray-800"
            >
              <option value="">{user.role === Role.ADMIN ? '全部微信' : '全部（本人订单）'}</option>
              {wechatAccounts.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.accountName}
                </option>
              ))}
            </select>
          </div>
        </div>
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-2 sm:gap-3 min-w-0">
          <HomeStatCard title={`${rangePrefix}卖出件数`} value={homeStats?.soldQuantity ?? 0} icon={Hash} color="bg-violet-500" />
          <div className="bg-gray-50 rounded-lg sm:rounded-xl p-2.5 sm:p-3 flex items-center gap-2 sm:gap-2.5 border border-gray-100 min-w-0">
            <div className="p-1.5 sm:p-2 rounded-lg sm:rounded-xl bg-emerald-500 bg-opacity-10 shrink-0">
              <DollarSign className="w-4 h-4 sm:w-5 sm:h-5 text-emerald-600" />
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-[10px] sm:text-xs font-medium text-gray-500 leading-snug line-clamp-2 break-words">{rangePrefix}卖出金额</p>
              <p className="mt-0.5 text-xs sm:text-sm md:text-base font-bold text-gray-900 tabular-nums leading-tight break-all">
                ¥{(homeStats?.soldAmount ?? 0).toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
              </p>
            </div>
          </div>
          <HomeStatCard title={`${rangePrefix}调换件数`} value={homeStats?.swapQuantity ?? 0} icon={RotateCcw} color="bg-amber-500" />
          <HomeStatCard title={`${rangePrefix}调货件数`} value={homeStats?.toOrderQuantity ?? 0} icon={ArrowLeftRight} color="bg-sky-500" />
        </div>
        <h3 className="text-xs sm:text-sm font-semibold text-gray-700 pt-0.5">订单动态</h3>
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-2 sm:gap-3 min-w-0">
          <HomeStatCard title={`${rangePrefix}订单`} value={homeStats?.ordersCount ?? 0} icon={Package} color="bg-indigo-500" />
          <HomeStatCard title={`${rangePrefix}已发货`} value={homeStats?.shippedCount ?? 0} icon={Truck} color="bg-blue-500" />
          <HomeStatCard title={`${rangePrefix}退货`} value={homeStats?.returnCount ?? 0} icon={RotateCcw} color="bg-amber-500" />
          <HomeStatCard title={`${rangePrefix}退款`} value={homeStats?.refundCount ?? 0} icon={CircleDollarSign} color="bg-rose-500" />
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
        <StatCard 
          title="今日营收" 
          value={`¥${todayRevenue}`} 
          icon={DollarSign} 
          color="bg-green-500" 
        />
        <StatCard 
          title="待处理异常" 
          value={pendingOrders} 
          icon={AlertCircle} 
          color="bg-yellow-500" 
        />
        <StatCard 
          title="待发货" 
          value={shippingOrders} 
          icon={Truck} 
          color="bg-blue-500" 
        />
        <StatCard 
          title="总订单" 
          value={orders.length} 
          icon={ShoppingBag} 
          color="bg-indigo-500" 
        />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 bg-white rounded-xl shadow-sm p-6 border border-gray-100">
          <h3 className="text-lg font-bold text-gray-800 mb-4">营收与利润概览</h3>
          <div className="h-80 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={stats?.chartData || []}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} />
                <XAxis dataKey="date" />
                <YAxis />
                <Tooltip 
                  contentStyle={{ borderRadius: '8px', border: 'none', boxShadow: '0 4px 6px -1px rgb(0 0 0 / 0.1)' }}
                />
                <Legend />
                <Bar dataKey="revenue" fill="#6366f1" name="营收" radius={[4, 4, 0, 0]} />
                <Bar dataKey="profit" fill="#22c55e" name="利润" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="bg-white rounded-xl shadow-sm p-6 border border-gray-100">
           <h3 className="text-lg font-bold text-gray-800 mb-4">最近活动</h3>
           <div className="space-y-4">
             {orders.slice(0, 5).map(order => (
               <div key={order.id} className="flex items-center justify-between p-3 bg-gray-50 rounded-lg">
                 <div className="flex flex-col">
                   <span className="font-medium text-sm text-gray-900">{order.customerName}</span>
                   <span className="text-xs text-gray-500">{getProductDisplayName(order)}</span>
                 </div>
                 <span className={`px-2 py-1 text-xs rounded-full font-medium ${
                   order.status === OrderStatus.COMPLETED ? 'bg-green-100 text-green-700' :
                   order.status === OrderStatus.PENDING_CHECK ? 'bg-yellow-100 text-yellow-700' :
                   'bg-blue-100 text-blue-700'
                 }`}>
                   {getOrderStatusText(order.status)}
                 </span>
               </div>
             ))}
           </div>
           <button
             className="w-full mt-4 py-2 text-sm text-indigo-600 hover:text-indigo-800 font-medium"
             onClick={() => navigate('/orders')}
           >
             查看所有订单
           </button>
        </div>
      </div>
    </div>
  );
};