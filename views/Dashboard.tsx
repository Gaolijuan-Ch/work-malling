import React, { useEffect, useMemo, useState } from 'react';
import { DollarSign, Package, PackageOpen, Undo2, Ban, RefreshCcw, Filter, ChevronDown, Hash } from 'lucide-react';
import { Order, OrderStatus, Role, User, WeChatAccount } from '../types';
import { financeApi, orderApi, wechatAccountApi } from '../api';
import { useNavigate } from 'react-router-dom';
import { Select } from 'antd';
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

function cn(...classes: (string | boolean | undefined)[]) {
  return classes.filter(Boolean).join(' ');
}

// ── StatCard ──────────────────────────────────
function StatCard({
  title, value, icon: Icon, color, bg, onClick,
}: {
  title: string;
  value: number;
  icon: any;
  color: string;
  bg: string;
  onClick?: () => void;
}) {
  return (
    <div
      onClick={onClick}
      className={cn(
        'bg-white rounded-2xl p-4 border border-gray-100 shadow-sm flex items-center cursor-pointer transition-all hover:border-blue-200 hover:shadow-md hover:bg-blue-50/40',
        onClick && 'active:scale-[0.98]'
      )}
    >
      <div className={cn('w-10 h-10 rounded-full flex items-center justify-center mr-3 shrink-0', bg, color)}>
        <Icon size={20} />
      </div>
      <div>
        <div className="text-xs text-gray-500 mb-0.5">{title}</div>
        <div className="text-lg font-bold text-gray-900">{value}件</div>
      </div>
    </div>
  );
}

// ── Main ──────────────────────────────────────
export const Dashboard: React.FC<DashboardProps> = ({ orders, user }) => {
  const navigate = useNavigate();
  const [homeRange, setHomeRange] = useState<HomeRange>('today');
  const [homeWechatId, setHomeWechatId] = useState('');
  const [wechatAccounts, setWechatAccounts] = useState<WeChatAccount[]>([]);
  const [isFilterExpanded, setIsFilterExpanded] = useState(false);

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

  // 待处理订单数（直接从已有 orders prop 计算，避免额外请求）
  const pendingShipCount = useMemo(
    () => orders.filter((o) => o.status === OrderStatus.PENDING_SHIP).length,
    [orders]
  );
  const pendingExceptionCount = useMemo(
    () => orders.filter((o) => o.status === OrderStatus.PENDING_EXCEPTION).length,
    [orders]
  );

  const rangeLabel = HOME_RANGE_LABEL[homeRange];

  return (
    <div className="min-h-screen bg-gray-50 pb-6 -mx-4 -mt-4 md:mx-0 md:mt-0 w-[calc(100%+2rem)] md:w-full">
      {/* ── 顶部 sticky header ── */}
      <div className="bg-white  top-[-3px] px-4 pt-5 pb-4 sticky  z-10 border-b border-gray-100 shadow-sm">
        <div className="flex justify-between items-center mb-3">
          <h1 className="text-xl font-bold text-gray-900">数据看板</h1>
          <button
            onClick={() => setIsFilterExpanded(!isFilterExpanded)}
            className="flex items-center text-sm text-gray-600 bg-gray-100 px-3 py-1.5 rounded-full transition-colors hover:bg-gray-200"
          >
            <Filter size={14} className="mr-1" />
            筛选
            <ChevronDown
              size={14}
              className={`ml-1 transition-transform ${isFilterExpanded ? 'rotate-180' : ''}`}
            />
          </button>
        </div>

        {/* 筛选展开区 */}
        {isFilterExpanded && (
          <div className="space-y-3 pt-3 border-t border-gray-100">
            {/* 时间范围 */}
            <div>
              <label className="block text-xs font-medium text-gray-500 mb-2">时间范围</label>
              <div className="flex gap-2 overflow-x-auto no-scrollbar">
                {(['today', 'yesterday', 'last7', 'last30'] as HomeRange[]).map((r) => (
                  <button
                    key={r}
                    onClick={() => setHomeRange(r)}
                    className={`px-3 py-1.5 rounded-full text-xs whitespace-nowrap font-medium transition-colors ${
                      homeRange === r ? 'bg-blue-600 text-white' : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
                    }`}
                  >
                    {HOME_RANGE_LABEL[r]}
                  </button>
                ))}
              </div>
            </div>
            {/* 微信账号 */}
            <div>
              <label className="block text-xs font-medium text-gray-500 mb-2">微信账号</label>
             <Select
  value={homeWechatId || undefined}
  onChange={(value) => setHomeWechatId(value || '')}
  placeholder={
    user.role === Role.ADMIN
      ? '全部微信'
      : '全部（本人）'
  }
  allowClear
  className="w-full"
  size="middle"
  options={[
    {
      label:
        user.role === Role.ADMIN
          ? '全部微信'
          : '全部（本人）',
      value: ''
    },
    ...wechatAccounts.map((a) => ({
      label: a.accountName,
      value: a.id
    }))
  ]}
/>
            </div>
          </div>
        )}
      </div>

      {/* ── 内容区 ── */}
      <div className="p-4 space-y-4">
        {/* 大卡片：卖出金额 + 卖出件数 */}
        <div className="grid grid-cols-2 gap-3">
          <div className="bg-gradient-to-br from-blue-500 to-blue-600 rounded-2xl p-5 text-white shadow-sm col-span-2 sm:col-span-1">
            <div className="flex items-center text-blue-100 mb-2">
              <DollarSign size={15} className="mr-1" />
              <span className="text-xs font-medium">{rangeLabel}卖出金额</span>
            </div>
            <div className="text-3xl font-bold">
              ¥{(homeStats?.soldAmount ?? 0).toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
            </div>
          </div>
          <div className="bg-white rounded-2xl p-5 border border-gray-100 shadow-sm">
            <div className="flex items-center text-gray-500 mb-2">
              <Hash size={15} className="mr-1" />
              <span className="text-xs font-medium">{rangeLabel}卖出件数</span>
            </div>
            <div className="text-2xl font-bold text-gray-900">{homeStats?.soldQuantity ?? 0}</div>
          </div>
          <div className="bg-white rounded-2xl p-5 border border-gray-100 shadow-sm">
            <div className="flex items-center text-gray-500 mb-2">
              <Package size={15} className="mr-1" />
              <span className="text-xs font-medium">{rangeLabel}订单</span>
            </div>
            <div className="text-2xl font-bold text-gray-900">{homeStats?.ordersCount ?? 0}</div>
          </div>
          <div className="bg-white rounded-2xl p-5 border border-gray-100 shadow-sm">
            <div className="flex items-center text-gray-500 mb-2">
              <RefreshCcw size={15} className="mr-1" />
              <span className="text-xs font-medium">{rangeLabel}调换件数</span>
            </div>
            <div className="text-2xl font-bold text-gray-900">{homeStats?.swapQuantity ?? 0}</div>
          </div>
        </div>

        {/* StatCard 网格：4 个快捷统计 */}
        <div className="grid grid-cols-2 gap-3">
          <StatCard
            title="待发货"
            value={pendingShipCount}
            icon={PackageOpen}
            color="text-orange-600"
            bg="bg-orange-50"
            onClick={() => navigate('/orders?filter=pending')}
          />
          <StatCard
            title="退款"
            value={homeStats?.refundCount ?? 0}
            icon={Ban}
            color="text-red-600"
            bg="bg-red-50"
            onClick={() => navigate('/returns?filter=refund')}
          />
          <StatCard
            title="换货"
            value={homeStats?.returnCount ?? 0}
            icon={RefreshCcw}
            color="text-purple-600"
            bg="bg-purple-50"
            onClick={() => navigate('/returns?filter=exchange')}
          />
          <StatCard
            title="待处理异常"
            value={pendingExceptionCount}
            icon={Undo2}
            color="text-blue-600"
            bg="bg-blue-50"
            onClick={() => navigate('/orders?filter=exception')}
          />
        </div>

        {/* 订单动态补充行 */}
        <div className="grid grid-cols-2 gap-3">
          <div className="bg-white rounded-2xl p-4 border border-gray-100 shadow-sm">
            <div className="text-xs text-gray-500 mb-1">{rangeLabel}已发货</div>
            <div className="text-lg font-bold text-gray-900">{homeStats?.shippedCount ?? 0}</div>
          </div>
          <div className="bg-white rounded-2xl p-4 border border-gray-100 shadow-sm">
            <div className="text-xs text-gray-500 mb-1">{rangeLabel}调货件数</div>
            <div className="text-lg font-bold text-gray-900">{homeStats?.toOrderQuantity ?? 0}</div>
          </div>
        </div>
      </div>
    </div>
  );
};