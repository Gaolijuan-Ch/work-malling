import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { Search, ChevronDown, RefreshCcw, Copy, FileText } from 'lucide-react';
import { Select } from 'antd';
import { Order, OrderStatus, Role, WeChatAccount } from '../types';
import { orderApi, wechatAccountApi } from '../api';
import { getProductDisplayName } from '../utils/status';
import { PullToRefresh } from '../components/PullToRefresh';

const PAGE_SIZE = 100;

function cn(...classes: (string | boolean | undefined)[]) {
  return classes.filter(Boolean).join(' ');
}

function formatYMD(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function dateRangeForPreset(preset: 'all' | 'yesterday' | '7d' | '30d'): { startDate?: string; endDate?: string } {
  if (preset === 'all') return {};
  const today = new Date();
  const end = formatYMD(today);
  if (preset === 'yesterday') {
    const y = new Date(today);
    y.setDate(y.getDate() - 1);
    const s = formatYMD(y);
    return { startDate: s, endDate: s };
  }
  const start = new Date(today);
  const days = preset === '7d' ? 6 : 29;
  start.setDate(start.getDate() - days);
  return { startDate: formatYMD(start), endDate: end };
}

function toImageSrc(url: string | null | undefined): string {
  if (!url) return '';
  const fixed = url
    .replace(/(\.aliyuncs\.com)cd(\/)/gi, '$1$2')
    .replace(/(\.aliyuncs\.com)\/cd(\/)/gi, '$1$2');
  return fixed.startsWith('http') ? fixed : `/api/v1${fixed}`;
}

function getOrderThumb(order: Order): string | null {
  if (order.images?.length) {
    const sorted = [...order.images].sort((a, b) => a.sortOrder - b.sortOrder);
    return toImageSrc(sorted[0]?.url);
  }
  if (order.imageUrl) return toImageSrc(order.imageUrl);
  return null;
}

interface ReturnsListProps {
  role: Role;
}

export const ReturnsList: React.FC<ReturnsListProps> = ({ role }) => {
  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);

  const [isFilterExpanded, setIsFilterExpanded] = useState(false);
  const [preset, setPreset] = useState<'all' | 'yesterday' | '7d' | '30d'>('all');
  const [wechatAccountId, setWechatAccountId] = useState('');
  const [keywordInput, setKeywordInput] = useState('');
  const [keyword, setKeyword] = useState('');
  const [accounts, setAccounts] = useState<WeChatAccount[]>([]);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const sentinelRef = useRef<HTMLDivElement>(null);
  const dr = useMemo(() => dateRangeForPreset(preset), [preset]);

  // 防抖关键词
  useEffect(() => {
    const t = setTimeout(() => setKeyword(keywordInput.trim()), 350);
    return () => clearTimeout(t);
  }, [keywordInput]);

  useEffect(() => {
    wechatAccountApi.list(role === Role.ADMIN ? 'ALL' : undefined).then(setAccounts).catch(() => setAccounts([]));
  }, [role]);

  const fetchPage = useCallback(
    async (pageNum: number, append: boolean) => {
      const res = await orderApi.list({
        page: pageNum,
        limit: PAGE_SIZE,
        status: OrderStatus.RETURN_EXCHANGE,
        wechatAccountId: wechatAccountId || undefined,
        keyword: keyword || undefined,
        startDate: dr.startDate,
        endDate: dr.endDate,
      });
      const list = res.list || [];
      if (append) setOrders((prev) => [...prev, ...list]);
      else setOrders(list);
      setPage(pageNum);
      setHasMore(list.length >= PAGE_SIZE);
    },
    [wechatAccountId, keyword, dr.startDate, dr.endDate]
  );

  const reload = useCallback(async () => {
    setLoading(true);
    try {
      await fetchPage(1, false);
    } catch {
      setOrders([]);
      setHasMore(false);
    } finally {
      setLoading(false);
    }
  }, [fetchPage]);

  useEffect(() => { reload(); }, [reload]);

  const loadMore = useCallback(async () => {
    if (loadingMore || !hasMore || loading) return;
    setLoadingMore(true);
    try { await fetchPage(page + 1, true); }
    catch { /* ignore */ }
    finally { setLoadingMore(false); }
  }, [fetchPage, page, hasMore, loadingMore, loading]);

  useEffect(() => {
    const el = sentinelRef.current;
    if (!el) return;
    const obs = new IntersectionObserver(
      (entries) => { if (entries[0]?.isIntersecting) loadMore(); },
      { rootMargin: '120px', threshold: 0 }
    );
    obs.observe(el);
    return () => obs.disconnect();
  }, [loadMore]);

  const copyToClipboard = (text: string, id: string) => {
    navigator.clipboard.writeText(text).then(() => {
      setCopiedId(id);
      setTimeout(() => setCopiedId(null), 1500);
    });
  };

  return (
    <div className="min-h-screen bg-gray-50 flex flex-col -mx-4 -mt-4 md:mx-0 md:mt-0 w-[calc(100%+2rem)] md:w-full">
      {/* ── 顶部 sticky header ── */}
      <div className="fixed top-0 left-0 right-0 z-50 bg-white shadow-sm border-b border-gray-100">
        <div className="flex items-center justify-between p-4">
          <h1 className="text-xl font-bold text-gray-900">退换与售后</h1>
          <button
            onClick={() => setIsFilterExpanded(!isFilterExpanded)}
            className="flex items-center text-sm text-gray-600 bg-gray-100 px-3 py-1.5 rounded-full transition-colors hover:bg-gray-200"
          >
            <Search size={14} className="mr-1" />
            检索
            <ChevronDown
              size={14}
              className={cn('ml-1 transition-transform', isFilterExpanded && 'rotate-180')}
            />
          </button>
        </div>

        {/* 筛选展开区 */}
        {isFilterExpanded && (
          <div className="px-4 pb-4 space-y-3 border-t border-gray-100 pt-3">
            {/* 时间 Tabs */}
            <div className="flex gap-2 overflow-x-auto no-scrollbar pb-1">
              {([
                { k: 'all' as const, l: '全部时间' },
                { k: 'yesterday' as const, l: '昨天' },
                { k: '7d' as const, l: '近7天' },
                { k: '30d' as const, l: '近30天' },
              ]).map(({ k, l }) => (
                <button
                  key={k}
                  onClick={() => setPreset(k)}
                  className={cn(
                    'px-3 py-1.5 rounded-full text-xs whitespace-nowrap font-medium transition-colors shrink-0',
                    preset === k ? 'bg-blue-600 text-white' : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
                  )}
                >
                  {l}
                </button>
              ))}
            </div>

            {/* 微信号 (Ant Design Select) */}
            <Select
              className="w-full"
              size="large"
              value={wechatAccountId}
              onChange={(value) => setWechatAccountId(value)}
              options={[
                { value: '', label: '全部微信号' },
                ...accounts.map((a) => ({
                  value: a.id,
                  label: `${a.accountName} (${a.wechatId})`
                }))
              ]}
            />

            {/* 关键词搜索 */}
            <div className="relative mt-1">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400 pointer-events-none" />
              <input
                type="search"
                placeholder="搜索顾客、单号、品牌、规格、退货说明…"
                className="form-input pl-9 w-full rounded-lg border-gray-200 focus:border-blue-500 focus:ring-1 focus:ring-blue-500 py-2.5 text-sm"
                value={keywordInput}
                onChange={(e) => setKeywordInput(e.target.value)}
              />
            </div>
          </div>
        )}

        {/* 统计行 */}
        <div className="px-4 py-2.5 bg-gray-50 border-t border-gray-100">
          <div className="text-sm text-gray-500">共找到 {orders.length} 条退换记录</div>
        </div>
      </div>

      {/* ── 列表内容 ── */}
      <PullToRefresh
        onRefresh={reload}
        className="flex-1 overflow-y-auto overscroll-contain"
      >
        <div className="px-3 pt-3 pb-10 space-y-2">
          {loading && orders.length === 0 ? (
            <div className="flex flex-col items-center justify-center h-48 text-gray-400">
              <div className="text-sm">加载中…</div>
            </div>
          ) : orders.length === 0 ? (
            <div className="flex flex-col items-center justify-center h-48 text-gray-400">
              <RefreshCcw size={32} className="mb-2 opacity-30" />
              <div className="text-sm">暂无退换货订单</div>
            </div>
          ) : (
            orders.map((order) => {
              const thumb = getOrderThumb(order);
              const productName = getProductDisplayName(order);
              return (
                <div
                  key={order.id}
                  className="bg-white rounded-2xl border border-gray-100 shadow-sm overflow-hidden"
                >
                  {/* 卡片头 */}
                  <div className="px-3 py-2 border-b border-orange-50 flex justify-between items-center bg-orange-50/60">
                    <span className="text-[11px] text-gray-400 font-mono">
                      #{order.orderNo || order.id.slice(0, 8)}
                    </span>
                    <span className="text-[11px] font-bold text-orange-700 px-2 py-0.5 bg-orange-100 rounded-full">
                      退换处理中
                    </span>
                  </div>

                  {/* 主体 */}
                  <div className="p-3">
                    <div className="flex gap-3">
                      {/* 缩略图 */}
                      <div className="w-12 h-12 rounded-xl bg-gray-100 overflow-hidden shrink-0 border border-gray-100">
                        {thumb ? (
                          <img src={thumb} alt="" className="w-full h-full object-cover" />
                        ) : (
                          <div className="w-full h-full flex items-center justify-center text-gray-300">
                            <FileText size={18} />
                          </div>
                        )}
                      </div>

                      {/* 内容 */}
                      <div className="flex-1 min-w-0">
                        <div className="text-sm font-semibold text-gray-900 truncate">{order.customerName}</div>
                        <div className="text-[11px] text-gray-500 mt-0.5 truncate">{productName}</div>
                        <div className="flex items-center gap-2 mt-1 text-[11px] text-gray-400">
                          <span>¥{order.price} × {order.quantity}</span>
                          {order.wechatAccount && (
                            <span className="text-blue-500">{order.wechatAccount.accountName}</span>
                          )}
                        </div>
                      </div>
                    </div>

                    {/* 顾客信息（可复制跑马灯） */}
                    <button
                      className="w-full mt-2 bg-gray-50 rounded-lg p-2 flex items-center overflow-hidden text-left hover:bg-gray-100 transition-colors"
                      onClick={() => copyToClipboard(order.customerName, order.id)}
                    >
                      <Copy size={10} className="text-gray-400 mr-1.5 shrink-0" />
                      <span className="text-[11px] text-gray-600 truncate">
                        {copiedId === order.id ? '✅ 已复制' : order.customerName}
                      </span>
                    </button>
                  </div>

                  {/* 退货说明 */}
                  {order.refundReason?.trim() ? (
                    <div className="px-3 pb-3">
                      <div className="text-[10px] font-semibold text-gray-400 mb-1 uppercase">退货说明</div>
                      <div className="text-xs text-gray-800 bg-amber-50 border border-amber-100 rounded-xl px-3 py-2 break-words">
                        {order.refundReason}
                      </div>
                    </div>
                  ) : (
                    <div className="px-3 pb-3 text-xs text-gray-400">暂无退货说明</div>
                  )}

                  {/* 凭证图 */}
                  {order.refundImage && (
                    <div className="px-3 pb-3">
                      <div className="text-[10px] font-semibold text-gray-400 mb-1 uppercase">凭证</div>
                      <a href={toImageSrc(order.refundImage)} target="_blank" rel="noreferrer">
                        <img
                          src={toImageSrc(order.refundImage)}
                          alt="退货凭证"
                          className="max-h-36 rounded-xl border border-gray-100 object-contain bg-gray-50 w-full"
                        />
                      </a>
                    </div>
                  )}

                  {/* 物流单号 */}
                  {order.trackingNumber && (
                    <div className="px-3 pb-3 text-xs text-gray-600 flex items-center gap-1">
                      <span className="text-gray-400">物流：</span>
                      <span className="font-mono">{order.trackingNumber}</span>
                    </div>
                  )}

                  {/* 备注 */}
                  {order.notes?.trim() && (
                    <div className="px-3 pb-3 text-xs text-gray-500 border-t border-gray-50 pt-2">
                      <span className="text-gray-400">备注：</span>
                      {order.notes}
                    </div>
                  )}

                  {/* 创建时间 */}
                  {order.createdAt && (
                    <div className="px-3 py-2 bg-gray-50 text-[11px] text-gray-400 border-t border-gray-50">
                      {(() => {
                        const d = new Date(order.createdAt);
                        return `创建 ${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
                      })()}
                    </div>
                  )}
                </div>
              );
            })
          )}

          <div ref={sentinelRef} className="h-2" />
          {loadingMore && (
            <div className="text-center text-gray-400 text-xs py-4">加载更多…</div>
          )}
        </div>
      </PullToRefresh>
    </div>
  );
};