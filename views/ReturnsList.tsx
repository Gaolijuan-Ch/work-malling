import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { Search, FileText, RotateCcw } from 'lucide-react';
import { Order, OrderStatus, Role, WeChatAccount } from '../types';
import { orderApi, wechatAccountApi } from '../api';
import { getProductDisplayName } from '../utils/status';
import { PullToRefresh } from '../components/PullToRefresh';

const PAGE_SIZE = 100;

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
  const [preset, setPreset] = useState<'all' | 'yesterday' | '7d' | '30d'>('all');
  const [wechatAccountId, setWechatAccountId] = useState('');
  const [keywordInput, setKeywordInput] = useState('');
  const [keyword, setKeyword] = useState('');
  const [accounts, setAccounts] = useState<WeChatAccount[]>([]);
  const sentinelRef = useRef<HTMLDivElement>(null);

  const dr = useMemo(() => dateRangeForPreset(preset), [preset]);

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
      if (append) {
        setOrders((prev) => [...prev, ...list]);
      } else {
        setOrders(list);
      }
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

  useEffect(() => {
    reload();
  }, [reload]);

  const loadMore = useCallback(async () => {
    if (loadingMore || !hasMore || loading) return;
    setLoadingMore(true);
    try {
      await fetchPage(page + 1, true);
    } catch {
      // ignore
    } finally {
      setLoadingMore(false);
    }
  }, [fetchPage, page, hasMore, loadingMore, loading]);

  useEffect(() => {
    const el = sentinelRef.current;
    if (!el) return;
    const obs = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) loadMore();
      },
      { rootMargin: '120px', threshold: 0 }
    );
    obs.observe(el);
    return () => obs.disconnect();
  }, [loadMore]);

  return (
    <div className="flex flex-col h-full min-h-0 -mx-4 -mt-4 md:mx-0 md:mt-0 w-[calc(100%+2rem)] md:w-full pb-20 md:pb-0">
      <div className="sticky top-0 z-10 bg-white/95 backdrop-blur border-b border-gray-200 px-3 py-2 space-y-2 shrink-0 md:rounded-lg md:border md:mb-3 md:static md:backdrop-blur-none">
        <div className="flex items-center gap-2 text-orange-700">
          <RotateCcw className="w-5 h-5 flex-shrink-0" />
          <span className="text-sm font-semibold">退货/换货中</span>
          <span className="text-xs text-gray-500">（仅此类订单）</span>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {(
            [
              { k: 'all' as const, l: '全部时间' },
              { k: 'yesterday' as const, l: '昨天' },
              { k: '7d' as const, l: '近7天' },
              { k: '30d' as const, l: '近30天' },
            ]
          ).map(({ k, l }) => (
            <button
              key={k}
              type="button"
              onClick={() => setPreset(k)}
              className={`px-2.5 py-1 rounded-full text-xs font-medium border transition-colors ${
                preset === k ? 'bg-indigo-600 text-white border-indigo-600' : 'bg-gray-50 text-gray-600 border-gray-200'
              }`}
            >
              {l}
            </button>
          ))}
        </div>
        <select
          className="w-full text-sm border border-gray-200 rounded-lg px-2 py-2 bg-white"
          value={wechatAccountId}
          onChange={(e) => setWechatAccountId(e.target.value)}
        >
          <option value="">全部微信号</option>
          {accounts.map((a) => (
            <option key={a.id} value={a.id}>
              {a.accountName} ({a.wechatId})
            </option>
          ))}
        </select>
        <div className="relative">
          <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
          <input
            type="search"
            placeholder="搜索顾客、单号、品牌、规格、退货说明…"
            className="w-full pl-9 pr-3 py-2 text-sm border border-gray-200 rounded-lg"
            value={keywordInput}
            onChange={(e) => setKeywordInput(e.target.value)}
          />
        </div>
      </div>

      <PullToRefresh
        onRefresh={reload}
        className="flex-1 min-h-0 overflow-y-auto overscroll-contain bg-gray-50 md:bg-transparent"
      >
        <div className="px-2 pt-2 space-y-3 md:px-0 pb-2">
          {loading && orders.length === 0 ? (
            <div className="text-center text-gray-400 text-sm py-12">加载中…</div>
          ) : orders.length === 0 ? (
            <div className="text-center text-gray-400 text-sm py-12">暂无退货/换货中订单</div>
          ) : (
            orders.map((order) => {
              const thumb = getOrderThumb(order);
              return (
                <div
                  key={order.id}
                  className="bg-white rounded-xl border border-gray-100 shadow-sm overflow-hidden"
                >
                  <div className="px-3 py-2 border-b border-gray-50 flex justify-between items-center gap-2 bg-orange-50/40">
                    <span className="text-xs text-gray-500 font-mono truncate">#{order.orderNo || order.id.slice(0, 8)}</span>
                    <span className="text-xs text-orange-800 font-medium flex-shrink-0">退货/换货中</span>
                  </div>
                  <div className="p-3 flex gap-3">
                    <div className="w-16 h-16 rounded-lg bg-gray-100 overflow-hidden flex-shrink-0 border border-gray-100">
                      {thumb ? (
                        <img src={thumb} alt="" className="w-full h-full object-cover" />
                      ) : (
                        <div className="w-full h-full flex items-center justify-center text-gray-300">
                          <FileText size={22} />
                        </div>
                      )}
                    </div>
                    <div className="flex-1 min-w-0 text-sm">
                      <div className="font-semibold text-gray-900 truncate">{order.customerName}</div>
                      <div className="text-gray-700 mt-0.5 line-clamp-2">{getProductDisplayName(order)}</div>
                      {order.productName ? (
                        <div className="text-xs text-gray-500 mt-0.5 line-clamp-1">规格：{order.productName}</div>
                      ) : null}
                      <div className="flex flex-wrap gap-x-2 gap-y-0.5 mt-1 text-xs text-gray-500">
                        <span>
                          ¥{order.price} ×{order.quantity}
                        </span>
                        {order.wechatAccount && (
                          <span className="text-indigo-600">{order.wechatAccount.accountName}</span>
                        )}
                      </div>
                    </div>
                  </div>
                  {order.refundReason?.trim() ? (
                    <div className="px-3 pb-3">
                      <div className="text-xs font-semibold text-gray-500 mb-0.5">退货/换货说明</div>
                      <div className="text-sm text-gray-800 bg-amber-50 border border-amber-100 rounded-lg px-2 py-1.5 break-words">
                        {order.refundReason}
                      </div>
                    </div>
                  ) : (
                    <div className="px-3 pb-3 text-xs text-gray-400">暂无退货说明</div>
                  )}
                  {order.refundImage ? (
                    <div className="px-3 pb-3">
                      <div className="text-xs font-semibold text-gray-500 mb-1">凭证图</div>
                      <a href={toImageSrc(order.refundImage)} target="_blank" rel="noreferrer" className="block">
                        <img
                          src={toImageSrc(order.refundImage)}
                          alt="退货凭证"
                          className="max-h-40 rounded-lg border border-gray-200 object-contain bg-gray-50"
                        />
                      </a>
                    </div>
                  ) : null}
                  {order.trackingNumber ? (
                    <div className="px-3 pb-3 text-xs text-gray-600">
                      <span className="text-gray-400">物流：</span>
                      <span className="font-mono">{order.trackingNumber}</span>
                    </div>
                  ) : null}
                  {order.notes?.trim() ? (
                    <div className="px-3 pb-3 text-xs text-gray-500 border-t border-gray-50 pt-2">
                      <span className="text-gray-400">备注：</span>
                      {order.notes}
                    </div>
                  ) : null}
                  {order.createdAt && (
                    <div className="px-3 py-2 bg-gray-50 text-[11px] text-gray-400">
                      创建{' '}
                      {(() => {
                        const d = new Date(order.createdAt);
                        return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
                      })()}
                    </div>
                  )}
                </div>
              );
            })
          )}
          <div ref={sentinelRef} className="h-2" />
          {loadingMore && <div className="text-center text-gray-400 text-xs py-3">加载更多…</div>}
        </div>
      </PullToRefresh>
    </div>
  );
};
