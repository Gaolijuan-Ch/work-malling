import React, { useState, useMemo, useEffect, useLayoutEffect, useRef, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { Tag } from 'antd';
import Calendar from 'react-calendar';
import 'react-calendar/dist/Calendar.css';
import { Order, OrderStatus, Role, WeChatAccount, StockType, ShippingModifyLogItem } from '../types';
import { Search, Filter, FileText, CheckCircle, Truck, X, Camera, Edit, Trash2, RefreshCcw, ChevronRight, AlertCircle, Package, Tag as TagIcon, Download, ChevronDown, ChevronUp, CalendarDays, User, MessageCircle, Check, CheckSquare } from 'lucide-react';
import { getOrderStatusText, getStockTypeText, getProductDisplayName, getExceptionDisplayText, getOrderStatusDisplayText } from '../utils/status';
import { useSearchParams, useNavigate } from 'react-router-dom';
import { staticDialog } from '../components/CustomDialog';
import { wechatAccountApi, systemSettingApi, orderApi } from '../api';
import { PullToRefresh } from '../components/PullToRefresh';
import { ORDER_LIST_SCROLL_KEY_PREFIX, orderListFilterFingerprint } from '../constants';

/** 将 Date 格式化为 YYYY-MM-DD */
function formatDateForInput(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

// --- Order Upload Component ---

interface OrderUploadProps {
  userRole?: Role;
  brands?: string[];
  onUpload: (payload: {
    customerName: string;
    productName: string;
    quantity: number;
    price: number;
    notes?: string;
    images?: File[];
    wechatAccountId?: string;
    stockType?: string;
    brand?: string;
  }) => Promise<void>;
}

export const OrderUpload: React.FC<OrderUploadProps> = ({ onUpload, userRole = Role.CS, brands: brandsProp }) => {
  const [submitting, setSubmitting] = useState(false);
  const [files, setFiles] = useState<File[]>([]);
  const [previewUrls, setPreviewUrls] = useState<string[]>([]);
  const [previewIndex, setPreviewIndex] = useState<number | null>(null);
  const navigate = useNavigate();
  const [formData, setFormData] = useState({
    customerName: '',
    productName: '',
    quantity: '1',
    price: '',
    notes: '',
    wechatAccountId: '',
    stockType: StockType.IN_STOCK,
    brand: '',
  });
  const [wechatAccounts, setWechatAccounts] = useState<WeChatAccount[]>([]);
  const [brandsFetched, setBrandsFetched] = useState<string[]>([]);

  const brands = (Array.isArray(brandsProp) && brandsProp.length > 0) ? brandsProp : brandsFetched;

  useEffect(() => {
    loadWeChatAccounts();
  }, []);

  useEffect(() => {
    systemSettingApi.getTodayBrands().then(setBrandsFetched).catch(() => setBrandsFetched([]));
  }, []);

  // 今日品牌默认选中最后一个（上传/添加的最后一个）
  useEffect(() => {
    if (brands.length > 0) {
      setFormData((prev) => ({
        ...prev,
        brand: prev.brand || brands[brands.length - 1],
      }));
    }
  }, [brands]);

  const loadWeChatAccounts = async () => {
    try {
      const accounts = await wechatAccountApi.list(userRole === Role.ADMIN ? 'ALL' : undefined);
      setWechatAccounts(accounts);
    } catch (err: any) {
      console.error('加载微信账号失败:', err);
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files.length > 0) {
      const list = Array.from(e.target.files);
      const newFiles = [...files, ...list];
      setFiles(newFiles);

      const newUrls = list.map((f) => URL.createObjectURL(f));
      setPreviewUrls([...previewUrls, ...newUrls]);
      setPreviewIndex(null);
    }
  };

  const removeFile = (index: number) => {
    const newFiles = [...files];
    const newUrls = [...previewUrls];
    newFiles.splice(index, 1);
    newUrls.splice(index, 1);
    setFiles(newFiles);
    setPreviewUrls(newUrls);
    if (previewIndex === index) setPreviewIndex(null);
    else if (previewIndex !== null && previewIndex > index) setPreviewIndex(previewIndex - 1);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    const priceNum = Number(formData.price);
    const quantityNum = Number(formData.quantity);
    if (!formData.price || isNaN(priceNum) || priceNum <= 0) {
      alert('请输入大于 0 的价格');
      return;
    }
    if (!formData.quantity || isNaN(quantityNum) || quantityNum <= 0) {
      alert('请输入大于 0 的数量');
      return;
    }
    const productName = (formData.productName || '').trim();
    if (!productName) {
      alert('请填写商品规格');
      return;
    }
    const wechatId = (formData.wechatAccountId || '').trim();
    if (!wechatId) {
      alert('请选择微信号');
      return;
    }
    setSubmitting(true);
    onUpload({
      customerName: formData.customerName,
      productName: formData.productName,
      quantity: quantityNum,
      price: priceNum,
      notes: formData.notes,
      images: files.length ? files : undefined,
      wechatAccountId: wechatId,
      stockType: formData.stockType || undefined,
      brand: formData.brand || undefined,
    }).then(() => {
      alert("订单上传成功！");
      setFormData({ customerName: '', productName: '', quantity: '1', price: '', notes: '', wechatAccountId: '', stockType: StockType.IN_STOCK, brand: '' });
      setFiles([]);
      setPreviewUrls([]);
      setPreviewIndex(null);
      navigate('/orders');
    }).catch((err) => {
      const msg = err?.message || '订单上传失败';
      if (msg.includes('File too large') || msg.includes('文件过大')) {
        alert('文件过大，请删除后重新上传');
      } else {
        alert(msg);
      }
    }).finally(() => {
      setSubmitting(false);
    });
  };

  return (
    <div className="min-h-screen bg-gray-50 flex flex-col pb-24">
      {/* 顶部 header */}
      <div className="bg-white sticky top-0 z-10 px-4 py-4 border-b border-gray-100 shadow-sm">
        <h1 className="text-xl font-bold text-gray-900">添加订单</h1>
        <p className="text-xs text-gray-400 mt-0.5">请上传微信截图并填写信息</p>
      </div>

      <form onSubmit={handleSubmit} className="p-4 space-y-3">
        {/* 截图上传 */}
        <div className="bg-white rounded-2xl p-4 border border-gray-100 shadow-sm">
          <label className="block text-sm font-semibold text-gray-700 mb-3">📷 截图（可多选）</label>
          <div className="space-y-3 w-full overflow-hidden">
            {previewUrls.length > 0 ? (
              <>
                <div className="flex gap-4 overflow-x-auto p-2 no-scrollbar snap-x">
                  {previewUrls.map((url, idx) => (
                    <div
                      key={idx}
                      className="relative flex-shrink-0 w-32 h-32 rounded-lg overflow-hidden border border-gray-200 shadow-sm bg-gray-50 snap-center group"
                      onClick={(e) => {
                        e.stopPropagation();
                        setPreviewIndex(idx);
                      }}
                    >
                      <img
                        src={url}
                        alt={`预览${idx + 1}`}
                        className="w-full h-full object-cover pointer-events-none"
                      />
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          e.preventDefault();
                          removeFile(idx);
                        }}
                        className="absolute top-1 right-1 bg-red-500 text-white rounded-full p-1 opacity-100 md:opacity-0 md:group-hover:opacity-100 transition-opacity shadow-sm z-10"
                        aria-label="删除该图片"
                      >
                        <X size={12} />
                      </button>
                    </div>
                  ))}
                </div>
                <label
                  htmlFor="file-upload-more"
                  className="inline-flex items-center gap-1.5 text-xs text-indigo-600 hover:text-indigo-700 cursor-pointer"
                >
                  <Camera size={14} />
                  添加更多图片
                </label>
                <input
                  id="file-upload-more"
                  type="file"
                  className="hidden"
                  accept="image/*"
                  multiple
                  onChange={handleFileChange}
                />
              </>
            ) : (
              <label
                htmlFor="file-upload"
                className="flex flex-col items-center justify-center px-6 pt-5 pb-6 border-2 border-gray-300 border-dashed rounded-lg hover:border-indigo-500 hover:bg-gray-50 transition-colors cursor-pointer"
              >
                <div className="flex flex-col items-center justify-center space-y-2 py-8">
                  <FileText className="mx-auto h-12 w-12 text-gray-400" />
                  <p className="text-xs text-gray-500">点击此处选择微信截图</p>
                </div>
                <input
                  id="file-upload"
                  name="file-upload"
                  type="file"
                  className="hidden"
                  onChange={handleFileChange}
                  accept="image/*"
                  multiple
                />
              </label>
            )}
            <p className="text-[11px] text-gray-400">
              {previewUrls.length > 0 ? '点击图片预览大图，仅点右上角叉可删除' : '支持多张图片，可左右滑动查看'}
            </p>
          </div>
        </div>

        {/* 顾客信息 + 商品规格 */}
        <div className="bg-white rounded-2xl p-4 border border-gray-100 shadow-sm space-y-3">
          <div>
            <label className="block text-xs font-semibold text-gray-500 uppercase mb-1.5">顾客信息（姓名/电话/地址）</label>
            <textarea
              required
              rows={3}
              className="form-input resize-none"
              placeholder="请粘贴完整的顾客信息"
              value={formData.customerName}
              onChange={e => setFormData({ ...formData, customerName: e.target.value })}
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-gray-500 uppercase mb-1.5">商品规格</label>
            <input type="text" className="form-input"
              placeholder="请输入规格（如尺码、颜色等）"
              value={formData.productName} onChange={e => setFormData({ ...formData, productName: e.target.value })} />
          </div>
          {/* 品牌 + 货源 */}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-gray-500 uppercase mb-1.5">今日品牌</label>
              <select className="form-select" value={formData.brand} onChange={(e) => setFormData({ ...formData, brand: e.target.value })}>
                <option value="">选择品牌</option>
                {(brands || []).map(b => <option key={b} value={b}>{b}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-gray-500 uppercase mb-1.5">货源类型</label>
              <select className="form-select" value={formData.stockType} onChange={(e) => setFormData({ ...formData, stockType: e.target.value as StockType })}>
                <option value="">选择类型</option>
                <option value={StockType.IN_STOCK}>现货</option>
                <option value={StockType.TO_ORDER}>调货</option>
                <option value={StockType.STOCK}>库存</option>
              </select>
            </div>
          </div>
        </div>

        {/* 价格 + 数量 */}
        <div className="bg-white rounded-2xl p-4 border border-gray-100 shadow-sm">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-gray-500 uppercase mb-1.5">价格 (¥)</label>
              <input required type="number" className="form-input" placeholder="0.00"
                value={formData.price} onChange={e => setFormData({ ...formData, price: e.target.value })} />
            </div>
            <div>
              <label className="block text-xs font-semibold text-gray-500 uppercase mb-1.5">数量</label>
              <input required type="number" min="1" className="form-input" placeholder="1"
                value={formData.quantity} onChange={e => setFormData({ ...formData, quantity: e.target.value })} />
            </div>
          </div>
        </div>

        {/* 微信 + 备注 */}
        <div className="bg-white rounded-2xl p-4 border border-gray-100 shadow-sm space-y-3">
          {wechatAccounts.length > 0 && (
            <div>
              <label className="block text-xs font-semibold text-gray-500 uppercase mb-1.5">选择微信账号</label>
              <select className="form-select" value={formData.wechatAccountId} onChange={e => setFormData({ ...formData, wechatAccountId: e.target.value })}>
                <option value="">请选择微信账号（必选）</option>
                {wechatAccounts.map(account => (
                  <option key={account.id} value={account.id}>{account.accountName} ({account.wechatId})</option>
                ))}
              </select>
            </div>
          )}
          <div>
            <label className="block text-xs font-semibold text-gray-500 uppercase mb-1.5">订单备注（选填）</label>
            <textarea rows={3} className="form-input resize-none"
              placeholder="填写订单备注，将在订单详情页展示"
              value={formData.notes}
              onChange={e => setFormData({ ...formData, notes: e.target.value })}
            />
          </div>
        </div>

        <div className="pt-2">
          <button
            type="submit"
            disabled={submitting}
            className="w-full py-4 rounded-2xl bg-blue-600 text-white font-semibold text-base shadow-sm active:bg-blue-700 disabled:opacity-60 disabled:cursor-not-allowed inline-flex justify-center items-center gap-2">
            {submitting ? (
              <>
                <span className="inline-block w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                提交中…
              </>
            ) : (
              '提交订单'
            )}
          </button>
        </div>
      </form>

      {/* 本地上传图片大图预览 */}
      {previewIndex !== null && previewUrls[previewIndex] && (
        <div
          className="fixed inset-0 bg-black bg-opacity-75 z-50 flex items-center justify-center p-4"
          onClick={() => setPreviewIndex(null)}
        >
          <div
            className="relative max-w-full max-h-full"
            onClick={(e) => e.stopPropagation()}
          >
            <img
              src={previewUrls[previewIndex]}
              alt={`预览${previewIndex + 1}`}
              className="max-w-full max-h-[80vh] object-contain rounded-lg"
            />
            <button
              onClick={() => setPreviewIndex(null)}
              className="absolute top-2 right-2 bg-black bg-opacity-50 text-white rounded-full p-2 hover:bg-opacity-75"
            >
              <X size={20} />
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

// --- Order List / Delivery List Component ---

export type DateRangeFilter = { startDate?: string; endDate?: string };

interface OrderListProps {
  orders: Order[];
  role: Role;
  permissions?: string[];
  mode?: 'all' | 'delivery';
  onRefresh?: () => Promise<void>;
  dateRange?: DateRangeFilter;
  onDateRangeChange?: (range: DateRangeFilter) => void;
  wechatAccountFilter?: string;
  onWechatAccountFilterChange?: (wechatId: string) => void;
  brandFilter?: string;
  onBrandFilterChange?: (brand: string) => void;
  onLoadMore?: () => Promise<void>;
  hasMore?: boolean;
  loadingMore?: boolean;
  onUpdateOrder: (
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
  ) => Promise<void>;
  onShipOrder?: (id: string, payload: { trackingNumber?: string }, files?: { trackingImage?: File }) => Promise<void>;
  onDeleteOrder: (id: string) => Promise<void>;
  /** 管理员清零发货/凭证修改次数，返回更新后的订单 */
  onResetShippingModifyCount?: (id: string) => Promise<Order>;
  /** 订单结账（需 order:settle） */
  onSettleOrder?: (id: string, payload: { settled: boolean; settledNote?: string }) => Promise<Order>;
  /** 拿货结账（需 order:settle） */
  onPickupSettleOrder?: (id: string, payload: { pickupSettled: boolean; pickupSettledNote?: string }) => Promise<Order>;
  /** 成本录入（需 order:cost） */
  onUpdateCost?: (id: string, payload: { costPrice: number; shippingCost: number }) => Promise<any>;
}

type ActionMode = 'none' | 'menu' | 'edit' | 'ship' | 'complete' | 'exception' | 'refund' | 'toOrder';

const MAX_SHIPPING_MODIFY_COUNT = 3;

export const OrderList: React.FC<OrderListProps> = ({ orders, role, permissions = [], mode = 'all', onRefresh, dateRange = {}, onDateRangeChange, wechatAccountFilter: wechatAccountFilterProp, onWechatAccountFilterChange, brandFilter: brandFilterProp, onBrandFilterChange, onLoadMore, hasMore = false, loadingMore = false, onUpdateOrder, onShipOrder, onDeleteOrder, onResetShippingModifyCount, onSettleOrder, onPickupSettleOrder, onUpdateCost }) => {
  const canEdit = permissions.length === 0 || permissions.includes('order:edit');
  const canShip = permissions.length === 0 || permissions.includes('order:ship');
  const canException = permissions.length === 0 || permissions.includes('order:exception');
  const canDelete = permissions.length === 0 || permissions.includes('order:delete');
  const canResetShippingCount = role === Role.ADMIN || permissions.includes('order:reset-shipping-count');
  const canSettle = permissions.length === 0 || permissions.includes('order:settle');
  const canCost = permissions.length === 0 || permissions.includes('order:cost');
  const canViewCost = permissions.length === 0 || permissions.includes('order:view-cost') || permissions.includes('order:cost');

  const [orderStats, setOrderStats] = useState<{ total: number; pendingShip: number; shipped: number; settled: number; unsettled: number } | null>(null);
  useEffect(() => {
    orderApi.getStats().then(setOrderStats).catch(() => setOrderStats(null));
  }, [orders.length]);
  
  const [searchText, setSearchText] = useState(''); 
  const [activeSearchText, setActiveSearchText] = useState(''); 
  const [searchLoading, setSearchLoading] = useState(false);
  const [isFilterExpanded, setIsFilterExpanded] = useState(false);
  const [wechatAccounts, setWechatAccounts] = useState<WeChatAccount[]>([]);

  useEffect(() => {
    wechatAccountApi.list(role === Role.ADMIN ? 'ALL' : undefined).then(setWechatAccounts).catch(console.error);
  }, [role]);

  const [todayBrands, setTodayBrands] = useState<string[]>([]);
  useEffect(() => {
    systemSettingApi.getTodayBrands().then(setTodayBrands).catch(() => setTodayBrands([]));
  }, []);

  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [wechatAccountFilterLocal, setWechatAccountFilterLocal] = useState<string>('');
  const wechatAccountFilter = wechatAccountFilterProp !== undefined ? wechatAccountFilterProp : wechatAccountFilterLocal;
  const setWechatAccountFilter = onWechatAccountFilterChange
    ? (v: string) => onWechatAccountFilterChange(v)
    : setWechatAccountFilterLocal;
  const [brandFilterLocal, setBrandFilterLocal] = useState<string>('');
  const brandFilter = brandFilterProp !== undefined ? brandFilterProp : brandFilterLocal;
  const setBrandFilter = onBrandFilterChange
    ? (v: string) => onBrandFilterChange(v)
    : setBrandFilterLocal;
  const [readFilter, setReadFilter] = useState<string>(''); 
  const [settledFilter, setSettledFilter] = useState<string>(''); 
  const [pickupSettledFilter, setPickupSettledFilter] = useState<string>(''); 
  
  const [moreFilterOpen, setMoreFilterOpen] = useState(false);
  const moreFilterRef = useRef<HTMLDivElement>(null);
  const moreFilterRefMobile = useRef<HTMLDivElement>(null);
  const moreFilterPopupRef = useRef<HTMLDivElement>(null);
  const loadMoreSentinelRef = useRef<HTMLDivElement>(null);
  const loadMoreSentinelDesktopRef = useRef<HTMLDivElement>(null);
  const mobileListScrollRef = useRef<HTMLDivElement | null>(null);
  const desktopListScrollRef = useRef<HTMLDivElement | null>(null);
  const listScrollRestoreDoneRef = useRef<string>('');
  const [localStartDate, setLocalStartDate] = useState<string>(dateRange.startDate ?? '');
  const [localEndDate, setLocalEndDate] = useState<string>(dateRange.endDate ?? '');
  const [calendarOpen, setCalendarOpen] = useState<'start' | 'end' | null>(null);
  const calendarRef = useRef<HTMLDivElement>(null);
  const calendarRefMobile = useRef<HTMLDivElement>(null);
  const calendarDropdownRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setLocalStartDate(dateRange.startDate ?? '');
    setLocalEndDate(dateRange.endDate ?? '');
  }, [dateRange.startDate, dateRange.endDate]);
  
  useEffect(() => {
    if (!calendarOpen) return;
    const onDocClick = (e: MouseEvent) => {
      const target = e.target as Node;
      const inside =
        calendarRef.current?.contains(target) ||
        calendarRefMobile.current?.contains(target) ||
        calendarDropdownRef.current?.contains(target);
      if (!inside) setCalendarOpen(null);
    };
    const t = setTimeout(() => document.addEventListener('click', onDocClick, true), 0);
    return () => {
      clearTimeout(t);
      document.removeEventListener('click', onDocClick, true);
    };
  }, [calendarOpen]);

  useEffect(() => {
    if (!moreFilterOpen) return;
    const onDocClick = (e: MouseEvent) => {
      const target = e.target as Node;
      const inside = moreFilterRef.current?.contains(target) || moreFilterRefMobile.current?.contains(target) || moreFilterPopupRef.current?.contains(target);
      if (!inside) setMoreFilterOpen(false);
    };
    const t = setTimeout(() => document.addEventListener('click', onDocClick, true), 0);
    return () => { clearTimeout(t); document.removeEventListener('click', onDocClick, true); };
  }, [moreFilterOpen]);

  const [overlayImages, setOverlayImages] = useState<{ urls: string[]; index: number } | null>(null);
  const [copiedCustomerId, setCopiedCustomerId] = useState<string | null>(null);
  const [showCopyToast, setShowCopyToast] = useState(false);
  const copyToastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const handleCopyCustomerInfo = (text: string) => {
    if (navigator.clipboard) {
      navigator.clipboard.writeText(text).then(() => {
        if (copyToastTimerRef.current) clearTimeout(copyToastTimerRef.current);
        setShowCopyToast(true);
        copyToastTimerRef.current = setTimeout(() => {
          setShowCopyToast(false);
          copyToastTimerRef.current = null;
        }, 1500);
      });
    }
  };
  useEffect(() => () => { if (copyToastTimerRef.current) clearTimeout(copyToastTimerRef.current); }, []);
  
  const [expandedShippingLogs, setExpandedShippingLogs] = useState(false);

  const [readOrderIds, setReadOrderIds] = useState<Set<string>>(() => {
    try {
      const saved = localStorage.getItem('readOrderIds');
      return saved ? new Set(JSON.parse(saved)) : new Set();
    } catch {
      return new Set();
    }
  });

  const [expandedOrderIds, setExpandedOrderIds] = useState<Set<string>>(new Set());

  const [mobileSelectMode, setMobileSelectMode] = useState(false);
  const [selectedOrderIds, setSelectedOrderIds] = useState<Set<string>>(new Set());
  const toggleMobileSelect = (id: string) => {
    setSelectedOrderIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };
  const mobileSelectAll = () => {
    const allIds = filteredOrders.map((o) => o.id);
    const allSelected = allIds.length > 0 && allIds.every((id) => selectedOrderIds.has(id));
    setSelectedOrderIds(allSelected ? new Set() : new Set(allIds));
  };
  const handleMobileBatchDelete = () => {
    if (selectedOrderIds.size === 0) return;
    if (!window.confirm(`确定删除已选 ${selectedOrderIds.size} 条订单吗？`)) return;
    Promise.all(Array.from(selectedOrderIds).map((id) => onDeleteOrder(id)))
      .then(() => {
        setSelectedOrderIds(new Set());
        setMobileSelectMode(false);
        onRefresh?.();
      })
      .catch((err) => alert(err?.message || '删除失败'));
  };

  const MOBILE_SWIPE_DELETE_W = 72;
  const [mobileSwipe, setMobileSwipe] = useState<{ id: string; off: number } | null>(null);
  const [mobileSwipeDragging, setMobileSwipeDragging] = useState(false);
  const swipeTouchRef = useRef<{ id: string; ox: number; sx: number; sy: number } | null>(null);
  const swipeLastOffRef = useRef(0);
  const swipeDraggingRef = useRef(false);

  const handleMobileSwipeDelete = (order: Order) => {
    if (!window.confirm('确定要删除这个订单吗？')) return;
    onDeleteOrder(order.id)
      .then(() => {
        setMobileSwipe(null);
        onRefresh?.();
      })
      .catch((err) => alert(err?.message || '删除失败'));
  };

  const [quickSettleModal, setQuickSettleModal] = useState<{
    open: boolean;
    orderId: string;
    action: 'settle' | 'unsettle';
    costPrice: string;
    shippingCost: string;
  }>({
    open: false,
    orderId: '',
    action: 'settle',
    costPrice: '',
    shippingCost: ''
  });

  const [confirmReverseModal, setConfirmReverseModal] = useState<{
    open: boolean;
    type: 'unsettle';
    orderId: string;
    order: Order | null;
  }>({ open: false, type: 'unsettle', orderId: '', order: null });

  const [pickupSettleModal, setPickupSettleModal] = useState<{
    open: boolean;
    order: Order | null;
    nextPickupSettled: boolean;
  }>({ open: false, order: null, nextPickupSettled: false });
  const [pickupSettleNoteDraft, setPickupSettleNoteDraft] = useState('');

  useEffect(() => {
    localStorage.setItem('readOrderIds', JSON.stringify(Array.from(readOrderIds)));
  }, [readOrderIds]);

  const toggleOrderRead = (id: string) => {
    setReadOrderIds(prev => {
      const next = new Set(prev);
      next.add(id);
      return next;
    });
  };
  const toggleOrderUnread = (id: string) => {
    setReadOrderIds(prev => {
      const next = new Set(prev);
      next.delete(id);
      return next;
    });
  };

  const toggleOrderExpand = (id: string) => {
    setExpandedOrderIds(prev => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
        toggleOrderRead(id);
      }
      return next;
    });
  };

  const handleQuickSettle = (order: Order) => {
    if (!canSettle) return;
    if (order.settled) {
      setConfirmReverseModal({ open: true, type: 'unsettle', orderId: order.id, order });
    } else {
      onSettleOrder?.(order.id, { settled: true })
        .then(() => {
          onRefresh?.();
          toggleOrderRead(order.id);
          orderApi.getStats().then(setOrderStats).catch(() => { });
        })
        .catch((e: any) => alert(e?.message || '操作失败'));
    }
  };

  const openPickupSettleModal = (order: Order) => {
    if (!canSettle) return;
    setPickupSettleModal({ open: true, order, nextPickupSettled: !order.pickupSettled });
    setPickupSettleNoteDraft('');
  };

  const submitPickupSettleModal = () => {
    const { order, nextPickupSettled } = pickupSettleModal;
    if (!order || !onPickupSettleOrder) return;
    onPickupSettleOrder(order.id, {
      pickupSettled: nextPickupSettled,
      pickupSettledNote: pickupSettleNoteDraft.trim(),
    })
      .then((o) => {
        setPickupSettleModal({ open: false, order: null, nextPickupSettled: false });
        setPickupSettleNoteDraft('');
        if (selectedOrder?.id === o.id) setSelectedOrder(o);
        onRefresh?.();
        toggleOrderRead(order.id);
      })
      .catch((e: any) => alert(e?.message || '操作失败'));
  };

  const submitQuickSettle = async () => {
    const { orderId, costPrice, shippingCost } = quickSettleModal;
    try {
      if (canCost && onUpdateCost) {
        const cp = costPrice !== '' ? parseFloat(costPrice) : 0;
        const sc = shippingCost !== '' ? parseFloat(shippingCost) : 0;
        await onUpdateCost(orderId, { costPrice: cp, shippingCost: sc });
      }
      if (canSettle && onSettleOrder) {
        await onSettleOrder(orderId, { settled: true });
      }
      toggleOrderRead(orderId);
      setQuickSettleModal(prev => ({ ...prev, open: false }));
      onRefresh?.();
      orderApi.getStats().then(setOrderStats).catch(() => { });
    } catch (e: any) {
      alert(e?.message || '操作失败');
    }
  };

  const [sameCustomerModalOpen, setSameCustomerModalOpen] = useState(false);
  const [sameCustomerOrderList, setSameCustomerOrderList] = useState<Order[]>([]);
  const pendingShipCallbackRef = useRef<(() => void) | null>(null);
  
  const [settleNoteEdit, setSettleNoteEdit] = useState('');
  const [settleSubmitting, setSettleSubmitting] = useState(false);
  const [costEdit, setCostEdit] = useState({ costPrice: '', shippingCost: '' });
  const [costSubmitting, setCostSubmitting] = useState(false);

  const [searchParams, setSearchParams] = useSearchParams();
  const urlFilter = searchParams.get('filter');
  const urlOrderId = searchParams.get('orderId');

  useEffect(() => {
    if (urlFilter === 'refund') setStatusFilter(OrderStatus.RETURN_EXCHANGE);
    else if (urlFilter === 'pending') setStatusFilter(OrderStatus.PENDING_SHIP);
    else if (urlFilter === 'completed') setStatusFilter(OrderStatus.COMPLETED);
    else if (!urlFilter || urlFilter === 'all') setStatusFilter('ALL');
  }, [urlFilter]);

  const handleStatusFilterChange = (v: string) => {
    setStatusFilter(v);
    const next = new URLSearchParams(searchParams);
    if (v === 'ALL') next.delete('filter');
    else if (v === OrderStatus.PENDING_SHIP) next.set('filter', 'pending');
    else if (v === OrderStatus.RETURN_EXCHANGE) next.set('filter', 'refund');
    else if (v === OrderStatus.COMPLETED) next.set('filter', 'completed');
    else next.delete('filter');
    setSearchParams(next, { replace: true });
  };

  const [selectedOrder, setSelectedOrder] = useState<Order | null>(null);
  const [actionMode, setActionMode] = useState<ActionMode>('none');
  const [actionSubmitting, setActionSubmitting] = useState(false);

  const [actionFile, setActionFile] = useState<File | null>(null);
  const [actionFilePreview, setActionFilePreview] = useState<string | null>(null);
  const [actionData, setActionData] = useState<any>({});
  const [editNewImages, setEditNewImages] = useState<File[]>([]);
  const [editNewImagesPreviewUrls, setEditNewImagesPreviewUrls] = useState<string[]>([]);
  const editNewImagesUrlsRef = useRef<string[]>([]);

  useEffect(() => {
    editNewImagesUrlsRef.current.forEach((url) => URL.revokeObjectURL(url));
    const urls = editNewImages.map((f) => URL.createObjectURL(f));
    editNewImagesUrlsRef.current = urls;
    setEditNewImagesPreviewUrls(urls);
  }, [editNewImages]);

  useEffect(() => {
    return () => {
      editNewImagesUrlsRef.current.forEach((url) => URL.revokeObjectURL(url));
    };
  }, []);

  useEffect(() => {
    const open = actionMode !== 'none' && selectedOrder;
    if (open) {
      const prevOverflow = document.body.style.overflow;
      const prevTouchAction = document.body.style.touchAction;
      document.body.style.overflow = 'hidden';
      document.body.style.touchAction = 'none';
      return () => {
        document.body.style.overflow = prevOverflow;
        document.body.style.touchAction = prevTouchAction;
      };
    }
  }, [actionMode, selectedOrder]);

  useEffect(() => {
    if (!onLoadMore || !hasMore || loadingMore) return;
    const els = [loadMoreSentinelRef.current, loadMoreSentinelDesktopRef.current].filter(Boolean) as HTMLElement[];
    if (els.length === 0) return;
    const obs = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) onLoadMore();
      },
      { rootMargin: '200px', threshold: 0 }
    );
    els.forEach((el) => obs.observe(el));
    return () => obs.disconnect();
  }, [onLoadMore, hasMore, loadingMore]);

  const toImageSrc = (url: string | null | undefined): string => {
    if (!url) return '';
    const fixed = url
      .replace(/(\.aliyuncs\.com)cd(\/)/gi, '$1$2')
      .replace(/(\.aliyuncs\.com)\/cd(\/)/gi, '$1$2');
    return fixed.startsWith('http') ? fixed : `/api/v1${fixed}`;
  };

  const getOrderImages = (order: Order): string[] => {
    if (order.images && order.images.length > 0) {
      return order.images
        .slice()
        .sort((a, b) => a.sortOrder - b.sortOrder)
        .map((img) => toImageSrc(img.url));
    }
    if (order.imageUrl) {
      return [toImageSrc(order.imageUrl)];
    }
    return [];
  };

  const filteredOrders = useMemo(() => {
    const threeDaysAgo = new Date(Date.now() - 3 * 24 * 60 * 60 * 1000);

    const base = orders.filter(order => {
      const name = getProductDisplayName(order);
      const matchesSearch = order.customerName.toLowerCase().includes(activeSearchText.toLowerCase()) ||
        name.toLowerCase().includes(activeSearchText.toLowerCase()) ||
        (order.orderNo && order.orderNo.toLowerCase().includes(activeSearchText.toLowerCase()));

      const matchesStatus = statusFilter === 'ALL' || order.status === statusFilter;
      const matchesWechatAccount = !wechatAccountFilter || order.wechatAccountId === wechatAccountFilter;
      const matchesBrand = !brandFilter || (order.brand && order.brand === brandFilter);
      const matchesRead = !readFilter || (readFilter === 'read' && readOrderIds.has(order.id)) || (readFilter === 'unread' && !readOrderIds.has(order.id));
      const matchesSettled = !settledFilter || (settledFilter === 'settled' && order.settled) || (settledFilter === 'unsettled' && !order.settled);
      const matchesPickupSettled = !pickupSettledFilter || (pickupSettledFilter === 'pickup_settled' && order.pickupSettled) || (pickupSettledFilter === 'pickup_unsettled' && !order.pickupSettled);

      const matchesMode = mode === 'delivery'
        ? [OrderStatus.PENDING_SHIP, OrderStatus.SHIPPED].includes(order.status)
        : true;

      let matchesRoleRule = true;
      if (role === Role.CS && order.status === OrderStatus.COMPLETED) {
        const updatedAt = new Date(order.updatedAt || order.createdAt);
        if (updatedAt < threeDaysAgo) {
          matchesRoleRule = false;
        }
      }

      return (
        matchesSearch &&
        matchesStatus &&
        matchesMode &&
        matchesWechatAccount &&
        matchesBrand &&
        matchesRead &&
        matchesSettled &&
        matchesPickupSettled &&
        matchesRoleRule
      );
    });

    const sorted = [...base].sort((a, b) => {
      const tA = new Date(a.createdAt || 0).getTime();
      const tB = new Date(b.createdAt || 0).getTime();
      return tB - tA;
    });

    if (!urlOrderId) return sorted;
    const idx = sorted.findIndex(o => o.id === urlOrderId);
    if (idx === -1) return sorted;
    const target = sorted[idx];
    const others = [...sorted.slice(0, idx), ...sorted.slice(idx + 1)];
    return [target, ...others];
  }, [orders, activeSearchText, statusFilter, mode, urlOrderId, wechatAccountFilter, brandFilter, readFilter, settledFilter, pickupSettledFilter, readOrderIds]);

  const listScrollStorageKey = `${ORDER_LIST_SCROLL_KEY_PREFIX}:${mode}`;
  const listScrollFp = useMemo(
    () =>
      orderListFilterFingerprint({
        startDate: dateRange.startDate,
        endDate: dateRange.endDate,
        wechat: wechatAccountFilter || '',
        brand: brandFilter || '',
      }),
    [dateRange.startDate, dateRange.endDate, wechatAccountFilter, brandFilter]
  );

  const persistListScroll = useCallback(() => {
    try {
      sessionStorage.setItem(
        listScrollStorageKey,
        JSON.stringify({
          fp: listScrollFp,
          m: mobileListScrollRef.current?.scrollTop ?? 0,
          d: desktopListScrollRef.current?.scrollTop ?? 0,
        })
      );
    } catch {
      /* ignore */
    }
  }, [listScrollStorageKey, listScrollFp]);

  useEffect(() => {
    const onVis = () => {
      if (document.visibilityState === 'hidden') persistListScroll();
    };
    window.addEventListener('pagehide', persistListScroll);
    document.addEventListener('visibilitychange', onVis);
    return () => {
      window.removeEventListener('pagehide', persistListScroll);
      document.removeEventListener('visibilitychange', onVis);
    };
  }, [persistListScroll]);

  useLayoutEffect(() => {
    if (filteredOrders.length === 0) return;
    const marker = `${listScrollStorageKey}\0${listScrollFp}`;
    if (listScrollRestoreDoneRef.current === marker) return;
    let raw: string | null = null;
    try {
      raw = sessionStorage.getItem(listScrollStorageKey);
    } catch {
      listScrollRestoreDoneRef.current = marker;
      return;
    }
    if (!raw) {
      listScrollRestoreDoneRef.current = marker;
      return;
    }
    let data: { fp?: string; m?: number; d?: number };
    try {
      data = JSON.parse(raw);
    } catch {
      listScrollRestoreDoneRef.current = marker;
      return;
    }
    if (data.fp !== listScrollFp) {
      listScrollRestoreDoneRef.current = marker;
      return;
    }
    const isDesktop = typeof window !== 'undefined' && window.matchMedia('(min-width: 768px)').matches;
    const y = isDesktop ? (data.d ?? 0) : (data.m ?? 0);
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        const el = isDesktop ? desktopListScrollRef.current : mobileListScrollRef.current;
        if (el) {
          el.scrollTop = Math.max(0, y);
          listScrollRestoreDoneRef.current = marker;
        }
      });
    });
  }, [listScrollStorageKey, listScrollFp, filteredOrders.length, orders.length]);

  const handleSearch = () => {
    setSearchLoading(true);
    setActiveSearchText(searchText.trim());
    setSearchLoading(false);
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter') {
      handleSearch();
    }
  };

  const getStatusColor = (status: OrderStatus) => {
    switch (status) {
      case OrderStatus.PENDING_SHIP: return 'bg-blue-100 text-blue-800';
      case OrderStatus.SHIPPED: return 'bg-indigo-100 text-indigo-800';
      case OrderStatus.PENDING_EXCEPTION: return 'bg-red-100 text-red-800';
      case OrderStatus.RETURN_EXCHANGE: return 'bg-orange-100 text-orange-800';
      case OrderStatus.COMPLETED: return 'bg-green-100 text-green-800';
      default: return 'bg-gray-100 text-gray-800';
    }
  };

  const openActionMenu = async (order: Order) => {
    toggleOrderRead(order.id); 
    setActionMode('menu');
    setActionData({});
    setActionFile(null);
    setActionFilePreview(null);
    setEditNewImages([]);
    setSelectedOrder(order);
    try {
      const full = await orderApi.get(order.id);
      setSelectedOrder(full as Order);
    } catch {
      // 保持使用列表项
    }
  };

  const closeActionMenu = () => {
    setActionMode('none');
    setSelectedOrder(null);
    setActionSubmitting(false);
    setActionFile(null);
    setActionFilePreview(null);
    setActionData({});
    setEditNewImages([]);
    setExpandedShippingLogs(false);
  };

  const handleActionSubmit = () => {
    if (!selectedOrder) return;
    if (actionSubmitting) return;

    const files: {
      trackingImage?: File;
      refundImage?: File;
      exceptionImage?: File;
      toOrderImage?: File;
      images?: File[];
    } = {};

    if (actionFile) {
      if (actionMode === 'ship' || actionMode === 'complete') files.trackingImage = actionFile;
      else if (actionMode === 'exception') files.exceptionImage = actionFile;
      else if (actionMode === 'refund') files.refundImage = actionFile;
      else if (actionMode === 'toOrder') files.toOrderImage = actionFile;
    }

    const done = () => { closeActionMenu(); };
    const err = (e: any) => alert(e?.message || '更新失败');
    const run = (p: Promise<void>) => {
      setActionSubmitting(true);
      p.then(done).catch(err).finally(() => setActionSubmitting(false));
    };

    const getPayload = (base: any) => {
      const p = { ...base };
      if (actionData.wechatAccountId) p.wechatAccountId = actionData.wechatAccountId;
      return p;
    };

    const confirmAndRun = (actionLabel: string, doRun: () => void) => {
      staticDialog.confirm('确认操作', `确定要将此订单${actionLabel}吗？请核对信息无误后再提交。`, { okText: '确定提交', cancelText: '取消', variant: 'default' }).then((ok) => { if (ok) doRun(); });
    };

    if (actionMode === 'ship') {
      if (!actionData.trackingNumber?.trim()) { staticDialog.alert('请填写物流单号'); return; }
      const isReship = selectedOrder.status === OrderStatus.SHIPPED;
      const doShip = () => {
        if (onShipOrder) {
          run(onShipOrder(selectedOrder.id, { trackingNumber: actionData.trackingNumber?.trim() }, files));
        } else {
          run(onUpdateOrder(selectedOrder.id, getPayload({ status: OrderStatus.SHIPPED, trackingNumber: actionData.trackingNumber?.trim() }), files));
        }
      };
      orderApi.getSameCustomerOrders(selectedOrder.id)
        .then((list) => {
          if (list && list.length > 0) {
            setSameCustomerOrderList(list);
            pendingShipCallbackRef.current = doShip;
            setSameCustomerModalOpen(true);
          } else {
            confirmAndRun(isReship ? '重新填写物流单号/凭证' : '标记为【已发货】', doShip);
          }
        })
        .catch(() => confirmAndRun(isReship ? '重新填写物流单号/凭证' : '标记为【已发货】', doShip));
      return;
    }
    if (actionMode === 'complete') {
      if (!actionData.trackingNumber?.trim()) { staticDialog.alert('请填写物流单号'); return; }
      confirmAndRun('标记为【已完成】', () => {
        run(onUpdateOrder(selectedOrder.id, getPayload({ status: OrderStatus.COMPLETED, trackingNumber: actionData.trackingNumber?.trim() }), files));
      });
      return;
    }
    if (actionMode === 'exception') {
      if (!actionData.note?.trim()) { alert('请填写备注'); return; }
      confirmAndRun('标记为【处理异常】', () => {
        run(onUpdateOrder(selectedOrder.id, getPayload({ status: OrderStatus.PENDING_EXCEPTION, exceptionNote: actionData.note?.trim() }), files));
      });
      return;
    }
    if (actionMode === 'refund') {
      if (!actionData.reason?.trim()) { alert('请填写退款/退换货原因'); return; }
      confirmAndRun('标记为【退换货】', () => {
        run(onUpdateOrder(selectedOrder.id, getPayload({ status: OrderStatus.RETURN_EXCHANGE, refundReason: actionData.reason?.trim() }), files));
      });
      return;
    }
    if (actionMode === 'toOrder') {
      if (!actionData.note?.trim()) { alert('请填写调货备注'); return; }
      confirmAndRun('标记为【调货】', () => {
        run(onUpdateOrder(selectedOrder.id, getPayload({ toOrderNote: actionData.note?.trim() }), files));
      });
      return;
    }
    if (actionMode === 'edit') {
      confirmAndRun('保存编辑内容', () => {
        run(onUpdateOrder(
          selectedOrder.id,
          getPayload({ ...actionData }),
          editNewImages.length ? { images: editNewImages } : undefined
        ));
      });
    }
  };

  const handleDelete = () => {
    if (selectedOrder && window.confirm('确定要删除这个订单吗？')) {
      onDeleteOrder(selectedOrder.id)
        .then(closeActionMenu)
        .catch((err) => alert(err?.message || '删除失败'));
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      const file = e.target.files[0];
      setActionFile(file);
      try {
        const url = URL.createObjectURL(file);
        setActionFilePreview(url);
      } catch {
        setActionFilePreview(null);
      }
    } else {
      setActionFile(null);
      setActionFilePreview(null);
    }
  };

  const getAntdStatusColor = (status: OrderStatus): string => {
    switch (status) {
      case OrderStatus.PENDING_SHIP:
        return 'blue';
      case OrderStatus.SHIPPED:
        return 'purple';
      case OrderStatus.PENDING_EXCEPTION:
        return 'red';
      case OrderStatus.RETURN_EXCHANGE:
        return 'orange';
      case OrderStatus.COMPLETED:
        return 'success';
      default:
        return 'default';
    }
  };

  const pageTitle = mode === 'delivery' ? '发货记录' : '订单列表';
  const pageStats = useMemo(() => {
    const pendingShip = filteredOrders.filter((order) => order.status === OrderStatus.PENDING_SHIP).length;
    const unsettled = filteredOrders.filter((order) => !order.settled).length;
    const pickupUnsettled = filteredOrders.filter((order) => !order.pickupSettled).length;
    return {
      total: filteredOrders.length,
      pendingShip,
      unsettled,
      pickupUnsettled,
    };
  }, [filteredOrders]);

  return (
    <div className="min-h-screen bg-gray-50 flex flex-col">
      <div className="bg-white sticky top-0 z-20 shadow-sm border-b border-gray-100">
        {!mobileSelectMode ? (
          <>
            <div className="flex items-center justify-between p-4">
              <h1 className="text-xl font-bold text-gray-900">{pageTitle}</h1>
              <div className="flex space-x-2">
                {canDelete && (
                  <button
                    type="button"
                    onClick={() => {
                      setMobileSwipe(null);
                      setSelectedOrderIds(new Set());
                      setMobileSelectMode(true);
                    }}
                    className="p-2 text-gray-600 hover:bg-gray-100 rounded-full transition-colors"
                  >
                    <CheckSquare size={20} />
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setIsFilterExpanded((prev) => !prev)}
                  className="flex items-center text-sm text-gray-600 bg-gray-100 px-3 py-1.5 rounded-full transition-colors hover:bg-gray-200"
                >
                  <Search size={14} className="mr-1" />
                  检索
                  <ChevronDown size={14} className={`ml-1 transition-transform ${isFilterExpanded ? 'rotate-180' : ''}`} />
                </button>
              </div>
            </div>

            {isFilterExpanded && (
              <div className="px-4 pb-4 space-y-2 border-t border-gray-100 pt-3">
                
                <div className="flex space-x-2">
                  <select value={wechatAccountFilter} onChange={(e) => setWechatAccountFilter(e.target.value)} className="form-select flex-1">
                    <option value="">全部微信</option>
                    {wechatAccounts.map((account) => (
                      <option key={account.id} value={account.id}>
                        {account.accountName}
                      </option>
                    ))}
                  </select>
                  <select value={brandFilter} onChange={(e) => setBrandFilter(e.target.value)} className="form-select flex-1">
                    <option value="">全部品牌</option>
                    {(todayBrands || []).map((brand) => (
                      <option key={brand} value={brand}>
                        {brand}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="flex items-center space-x-2 mt-2">
                  <input type="date" value={localStartDate} onChange={(e) => setLocalStartDate(e.target.value)} className="form-input flex-1" />
                  <span className="text-gray-400">-</span>
                  <input type="date" value={localEndDate} onChange={(e) => setLocalEndDate(e.target.value)} className="form-input flex-1" />
                </div>

                

                

                
              </div>
            )}
          </>
        ) : (
          <div className="flex items-center justify-between p-4 bg-blue-50">
            <button onClick={() => { setMobileSelectMode(false); setSelectedOrderIds(new Set()); setMobileSwipe(null); }} className="p-2 text-gray-600">
              <X size={20} />
            </button>
            <span className="text-blue-800 font-medium text-sm">已选择 {selectedOrderIds.size} 项</span>
            <div className="flex space-x-2">
              <button onClick={mobileSelectAll} className="text-sm font-medium text-blue-600 px-3 py-1">
                全选
              </button>
              <button onClick={handleMobileBatchDelete} disabled={selectedOrderIds.size === 0} className="text-sm font-medium text-red-600 px-3 py-1 disabled:opacity-50 flex items-center">
                <Trash2 size={16} className="mr-1" /> 删除
              </button>
            </div>
          </div>
        )}

        {mode === 'delivery' ? (
          <div className="px-4 py-3 bg-gray-50 shadow-inner">
            <div className="text-sm text-gray-500">共找到 {pageStats.total} 条已发货记录</div>
          </div>
        ) : (
          <div className="flex space-x-2 p-4 bg-gray-50 overflow-x-auto no-scrollbar pt-2 pb-3">
            
            <div className="flex-shrink-0 bg-white px-4 py-2.5 rounded-xl text-center shadow-sm border border-blue-100 flex items-center">
              <span className="text-xs text-blue-600 mr-2">待发货</span>
              <span className="text-lg font-bold text-blue-600">{pageStats.pendingShip}</span>
            </div>
            <div className="flex-shrink-0 bg-white px-4 py-2.5 rounded-xl text-center shadow-sm border border-orange-100 flex items-center">
              <span className="text-xs text-orange-600 mr-2">未结账</span>
              <span className="text-lg font-bold text-orange-600">{pageStats.unsettled}</span>
            </div>
            <div className="flex-shrink-0 bg-white px-4 py-2.5 rounded-xl text-center shadow-sm border border-purple-100 flex items-center">
              <span className="text-xs text-purple-600 mr-2">拿货未结</span>
              <span className="text-lg font-bold text-purple-600">{pageStats.pickupUnsettled}</span>
            </div>
          </div>
        )}
      </div>


      <style>{`
        @keyframes marquee {
          0% { transform: translateX(0); }
          100% { transform: translateX(-100%); }
        }
        .animate-marquee {
          display: inline-block;
          white-space: nowrap;
          animation: marquee 10s linear infinite;
        }
        .group:active .animate-marquee {
          animation-play-state: paused;
        }
        .no-scrollbar::-webkit-scrollbar { display: none; }
        .no-scrollbar { -ms-overflow-style: none; scrollbar-width: none; }
      `}</style>

      {/* Mobile Card View - List Wrapper modified to match new layout */}
      <PullToRefresh
        onRefresh={onRefresh ?? (async () => { })}
        className="flex-1 overflow-y-auto pt-2 pb-10"
        disabled={!onRefresh}
        scrollContainerRef={mobileListScrollRef}
      >
        {filteredOrders.length === 0 ? (
          <div className="flex flex-col items-center justify-center h-48 text-gray-400">
            <div className="bg-gray-50 rounded-full w-16 h-16 flex items-center justify-center mx-auto mb-3">
              <Package className="w-8 h-8 text-gray-300" />
            </div>
            <p className="text-sm">暂无订单</p>
          </div>
        ) : (
          <div className="mx-auto w-full max-w-3xl px-3 space-y-3 md:px-0">
            {
              filteredOrders.map((order, index) => {
                const isExpanded = expandedOrderIds.has(order.id);
                const isRead = readOrderIds.has(order.id);
                const isException = order.status === OrderStatus.PENDING_EXCEPTION;
                const showFull = isExpanded || mobileSelectMode;
                const swipeOff = mobileSwipe?.id === order.id ? mobileSwipe.off : 0;
                const leftAccentStyle: React.CSSProperties | undefined =
                  isException && isRead
                    ? { background: 'linear-gradient(to bottom, #ef4444 50%, #3b82f6 50%)' }
                    : isException
                      ? { backgroundColor: '#ef4444' }
                      : isRead
                        ? { backgroundColor: '#3b82f6' }
                        : undefined;
                return (
                  <div key={order.id} className="relative">
                    <div
                      className={`relative overflow-hidden rounded-xl shadow-sm border transition-all duration-300 isolate ${isRead ? 'bg-white border-gray-200' : 'bg-white border-gray-100'} ${urlOrderId === order.id ? 'ring-2 ring-indigo-500' : ''} ${mobileSelectMode && selectedOrderIds.has(order.id) ? 'ring-2 ring-indigo-500 bg-indigo-50/50' : ''}`}
                    >
                      {leftAccentStyle ? (
                        <div
                          className="pointer-events-none absolute left-0 top-0 bottom-0 z-20 w-1 rounded-l-[inherit]"
                          style={leftAccentStyle}
                          aria-hidden
                        />
                      ) : null}
                      {canDelete && !mobileSelectMode && (
                        <div className="absolute inset-y-0 right-0 z-0 flex w-[72px] items-center justify-center bg-red-500">
                          <button
                            type="button"
                            className="h-full w-full text-sm font-medium text-white active:bg-red-600"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleMobileSwipeDelete(order);
                            }}
                          >
                            删除
                          </button>
                        </div>
                      )}
                      <div
                        className={`relative z-10 flex flex-col gap-3 bg-white p-4 ${mobileSwipeDragging ? '' : 'transition-transform duration-200 ease-out'}`}
                        style={{ transform: `translateX(${swipeOff}px)` }}
                        onClick={() => {
                          if (mobileSelectMode) toggleMobileSelect(order.id);
                          else if (mobileSwipe?.id === order.id && mobileSwipe.off < 0) setMobileSwipe(null);
                        }}
                        onTouchStart={(e) => {
                          if (mobileSelectMode || !canDelete) return;
                          const t = e.touches[0];
                          if (!t) return;
                          const ox = mobileSwipe?.id === order.id ? mobileSwipe.off : 0;
                          swipeTouchRef.current = { id: order.id, ox, sx: t.clientX, sy: t.clientY };
                          swipeLastOffRef.current = ox;
                          setMobileSwipeDragging(true);
                          if (mobileSwipe && mobileSwipe.id !== order.id) setMobileSwipe(null);
                        }}
                        onTouchMove={(e) => {
                          const d = swipeTouchRef.current;
                          if (!d || d.id !== order.id || mobileSelectMode || !canDelete) return;
                          const t = e.touches[0];
                          if (!t) return;
                          const dx = t.clientX - d.sx;
                          const dy = t.clientY - d.sy;
                          if (Math.abs(dx) < 8 && Math.abs(dy) < 8) return;
                          if (Math.abs(dy) > Math.abs(dx) && Math.abs(dy) > 12) {
                            swipeTouchRef.current = null;
                            setMobileSwipeDragging(false);
                            setMobileSwipe((prev) => (prev?.id === order.id ? { id: order.id, off: d.ox } : prev));
                            return;
                          }
                          let off = d.ox + dx;
                          off = Math.max(-MOBILE_SWIPE_DELETE_W, Math.min(0, off));
                          swipeLastOffRef.current = off;
                          setMobileSwipe({ id: order.id, off });
                        }}
                        onTouchEnd={() => {
                          const d = swipeTouchRef.current;
                          if (d?.id === order.id) swipeTouchRef.current = null;
                          setMobileSwipeDragging(false);
                          if (!d || d.id !== order.id) return;
                          const off = swipeLastOffRef.current;
                          const snapped = off < -MOBILE_SWIPE_DELETE_W / 2 ? -MOBILE_SWIPE_DELETE_W : 0;
                          setMobileSwipe(snapped === 0 ? null : { id: order.id, off: snapped });
                        }}
                        onTouchCancel={() => {
                          const d = swipeTouchRef.current;
                          if (d?.id === order.id) swipeTouchRef.current = null;
                          setMobileSwipeDragging(false);
                        }}
                      >
                        {/** 1. Header: Seq/Checkbox, Customer, Status */}
                        <div className={`flex items-center justify-between ${isRead ? 'grayscale-[0.8]' : ''}`}>
                          <div className="flex min-w-0 flex-1 items-center gap-2">
                            {mobileSelectMode ? (
                              <div
                                className={`flex h-6 w-6 flex-shrink-0 items-center justify-center rounded-lg border-2 ${selectedOrderIds.has(order.id) ? 'border-indigo-600 bg-indigo-600' : 'border-gray-300 bg-white'}`}
                                onClick={(e) => { e.stopPropagation(); toggleMobileSelect(order.id); }}
                              >
                                {selectedOrderIds.has(order.id) ? <Check className="h-4 w-4 text-white" strokeWidth={3} /> : null}
                              </div>
                            ) : (
                              <div className="flex h-6 w-6 flex-shrink-0 items-center justify-center rounded-lg bg-green-500 text-sm font-bold text-white shadow-sm">
                                {filteredOrders.length - index}
                              </div>
                            )}
                            <div
                              className="group flex min-w-0 flex-1 cursor-pointer items-center gap-1 overflow-hidden text-sm font-medium text-gray-900"
                              onClick={(e) => { e.stopPropagation(); handleCopyCustomerInfo(order.customerName); }}
                            >
                              <div className="animate-marquee min-w-max">
                                <span>{order.customerName}</span>
                                <span className="pl-6" aria-hidden="true">{order.customerName}</span>
                              </div>
                              <ChevronRight size={14} className="flex-shrink-0 text-gray-400" />
                            </div>
                          </div>
                          <div className="flex flex-shrink-0 items-center gap-0.5">
                            {!mobileSelectMode && (
                              <button
                                type="button"
                                aria-expanded={isExpanded}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setMobileSwipe(null);
                                  toggleOrderExpand(order.id);
                                }}
                                className="-mr-0.5 rounded-lg p-1 text-gray-500 active:bg-gray-100"
                              >
                                {isExpanded ? <ChevronUp size={18} /> : <ChevronDown size={18} />}
                              </button>
                            )}
                            <span className={`text-xs font-medium px-1.5 py-0.5 rounded ${getStatusColor(order.status)}`}>
                              {getOrderStatusDisplayText(order)}
                            </span>
                          </div>
                        </div>

                        {!showFull && (
                          <div className="flex items-stretch gap-2" onClick={(e) => e.stopPropagation()}>
                            {isRead ? (
                              <div className="flex flex-shrink-0 flex-col justify-center self-center">
                                <span className="text-[10px] font-semibold leading-tight text-blue-600">已读</span>
                              </div>
                            ) : null}
                            <div
                              className={`relative h-12 w-12 flex-shrink-0 overflow-hidden rounded-lg border border-gray-100 bg-gray-100 ${isRead ? 'grayscale-[0.8]' : ''}`}
                              onClick={(e) => {
                                e.stopPropagation();
                                const imgs = getOrderImages(order);
                                if (imgs.length > 0) setOverlayImages({ urls: imgs, index: 0 });
                              }}
                            >
                              {getOrderImages(order).length > 0 ? (
                                <img src={getOrderImages(order)[0]} alt="" className="h-full w-full object-cover" />
                              ) : (
                                <div className="flex h-full w-full items-center justify-center text-gray-300"><FileText size={18} /></div>
                              )}
                            </div>
                            <div className={`flex min-w-0 flex-1 flex-col justify-center gap-1 ${isRead ? 'grayscale-[0.8]' : ''}`}>
                              <div className="text-xs font-medium leading-snug text-gray-900 line-clamp-1" title={getProductDisplayName(order)}>
                                {getProductDisplayName(order)}
                              </div>
                              <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                                <div className="flex items-center gap-1">
                                  <span className={`text-[10px] font-medium ${order.settled ? 'text-emerald-600' : 'text-gray-500'}`}>
                                    {order.settled ? '已结账' : '未结账'}
                                  </span>
                                  <button
                                    type="button"
                                    role="switch"
                                    aria-checked={order.settled}
                                    disabled={!canSettle}
                                    title={!canSettle ? '无结账权限，仅可查看' : undefined}
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      handleQuickSettle(order);
                                    }}
                                    className={`relative inline-flex h-5 w-9 flex-shrink-0 rounded-full border-2 border-transparent transition-colors focus:outline-none disabled:cursor-not-allowed disabled:opacity-55 ${order.settled ? 'bg-emerald-500' : 'bg-gray-200'}`}
                                  >
                                    <span className={`pointer-events-none inline-block h-4 w-4 transform rounded-full bg-white shadow ring-0 transition ${order.settled ? 'translate-x-4' : 'translate-x-0'}`} />
                                  </button>
                                </div>
                                <div className="flex items-center gap-1">
                                  <span className={`text-[10px] font-medium ${order.pickupSettled ? 'text-emerald-600' : 'text-gray-500'}`}>
                                    {order.pickupSettled ? '拿货已结' : '拿货未结'}
                                  </span>
                                  <button
                                    type="button"
                                    role="switch"
                                    aria-checked={order.pickupSettled}
                                    disabled={!canSettle}
                                    title={!canSettle ? '无结账权限，仅可查看' : undefined}
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      openPickupSettleModal(order);
                                    }}
                                    className={`relative inline-flex h-5 w-9 flex-shrink-0 rounded-full border-2 border-transparent transition-colors focus:outline-none disabled:cursor-not-allowed disabled:opacity-55 ${order.pickupSettled ? 'bg-emerald-500' : 'bg-gray-200'}`}
                                  >
                                    <span className={`pointer-events-none inline-block h-4 w-4 transform rounded-full bg-white shadow ring-0 transition ${order.pickupSettled ? 'translate-x-4' : 'translate-x-0'}`} />
                                  </button>
                                </div>
                              </div>
                            </div>
                            <div className={`flex flex-shrink-0 flex-col justify-center self-center text-xs font-medium text-[#FF5000] ${isRead ? 'grayscale-[0.8]' : ''}`}>
                              <span>¥</span>{order.price}
                            </div>
                          </div>
                        )}

                        {showFull && (
                          <>
                            {/** 2. Product Block */}
                            <div className="flex gap-3">
                              <div
                                className="relative h-20 w-20 flex-shrink-0 overflow-hidden rounded-lg border border-gray-100 bg-gray-100"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  const imgs = getOrderImages(order);
                                  if (imgs.length > 0) setOverlayImages({ urls: imgs, index: 0 });
                                }}
                              >
                                {getOrderImages(order).length > 0 ? (
                                  <img src={getOrderImages(order)[0]} alt="" className="h-full w-full object-cover" />
                                ) : (
                                  <div className="flex h-full w-full items-center justify-center text-gray-300"><FileText size={20} /></div>
                                )}
                                {getOrderImages(order).length > 1 && (
                                  <div className="absolute bottom-0 right-0 rounded-tl-md bg-black/60 px-1 text-[9px] text-white">
                                    {getOrderImages(order).length}
                                  </div>
                                )}
                              </div>
                              <div className={`flex min-w-0 flex-1 flex-col justify-between ${isRead ? 'grayscale-[0.8]' : ''}`}>
                                <div>
                                  <div className="line-clamp-2 text-sm font-medium leading-relaxed text-gray-900" title={getProductDisplayName(order)}>
                                    {getProductDisplayName(order)}
                                  </div>
                                  {order.productName && (
                                    <div className="mt-1 inline-flex max-w-full rounded bg-gray-50 px-2 py-1 text-sm font-semibold text-gray-600 sm:px-1.5 sm:py-0.5 sm:text-[10px] sm:font-normal sm:text-gray-500">
                                      <span className="truncate">规格: {order.productName}</span>
                                    </div>
                                  )}
                                </div>
                                <div className="mt-1 flex items-baseline justify-between">
                                  <div className="font-medium text-[#FF5000]">
                                    <span className="text-xs">¥</span><span className="text-lg">{order.price}</span>
                                  </div>
                                  <div className="text-xs text-gray-400">x{order.quantity}</div>
                                </div>
                              </div>
                            </div>

                            {/** 3. Details Box */}
                            <div className={`flex flex-col gap-1.5 rounded-lg bg-gray-50 p-3 text-xs text-gray-600 ${isRead ? 'grayscale-[0.8]' : ''}`} onClick={(e) => e.stopPropagation()}>
                              {order.status === OrderStatus.PENDING_EXCEPTION && (
                                <div className="-mx-0.5 flex items-start gap-2 rounded-md border border-red-100 bg-red-50 px-2 py-2">
                                  <AlertCircle className="mt-0.5 h-4 w-4 flex-shrink-0 text-red-600" aria-hidden />
                                  <div className="min-w-0 flex-1">
                                    <div className="text-xs font-semibold text-red-800">待处理异常</div>
                                    {order.exceptionNote?.trim() ? (
                                      <div className="mt-1 break-words text-xs text-red-700/90">{order.exceptionNote}</div>
                                    ) : null}
                                  </div>
                                </div>
                              )}
                              {order.stockType && (
                                <div className="flex gap-2">
                                  <span className="w-8 flex-shrink-0 text-gray-400">货源</span>
                                  <span className={order.stockType === StockType.IN_STOCK ? 'text-green-600' : 'text-blue-600'}>
                                    {getStockTypeText(order.stockType)}
                                  </span>
                                </div>
                              )}
                              {canViewCost && (
                                <div className="flex items-center gap-2">
                                  <span className="w-8 flex-shrink-0 text-gray-400">成本</span>
                                  <span
                                    className="cursor-pointer font-medium text-gray-800 underline decoration-dotted decoration-gray-400 underline-offset-2"
                                    onClick={() => {
                                      setQuickSettleModal({
                                        open: true,
                                        orderId: order.id,
                                        action: 'settle',
                                        costPrice: order.costPrice != null ? String(order.costPrice) : '',
                                        shippingCost: order.shippingCost != null ? String(order.shippingCost) : ''
                                      });
                                    }}
                                  >
                                    {order.costPrice != null ? `¥${order.costPrice}` : '点击填写'}
                                  </span>
                                </div>
                              )}
                              <div className="flex gap-2">
                                <span className="w-8 flex-shrink-0 text-gray-400">账号</span>
                                <span className="truncate">
                                  {order.createdBy?.name || '-'}
                                  <span className="mx-1 text-gray-300">|</span>
                                  WX: {order.wechatAccount?.accountName || '-'}
                                </span>
                              </div>
                              {order.createdAt && (
                                <div className="flex gap-2">
                                  <span className="w-8 flex-shrink-0 text-gray-400">时间</span>
                                  <span className="text-gray-500">
                                    {(() => {
                                      const d = new Date(order.createdAt);
                                      return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
                                    })()}
                                  </span>
                                </div>
                              )}
                            </div>

                            {/** 4. Footer */}
                            {!mobileSelectMode && (
                              <div className={`flex items-center justify-between pt-1 ${isRead ? 'grayscale-[0.8]' : ''}`} onClick={(e) => e.stopPropagation()}>
                                <div className="flex items-center gap-1 pl-1 text-xs text-gray-400">
                                  {isRead && (
                                    <span
                                      role="button"
                                      tabIndex={0}
                                      onClick={(e) => { e.stopPropagation(); toggleOrderUnread(order.id); }}
                                      onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); e.stopPropagation(); toggleOrderUnread(order.id); } }}
                                      className="inline-block h-2 w-2 flex-shrink-0 cursor-pointer rounded-full bg-green-500 hover:bg-green-600"
                                      title="点击取消已读"
                                      aria-label="取消已读"
                                    />
                                  )}
                                  {isRead ? '已读' : ''}
                                </div>
                                <div className="flex flex-wrap items-center gap-2">
                                  <div className="flex items-center gap-1.5">
                                    <span className={`text-xs font-medium ${order.settled ? 'text-emerald-600' : 'text-gray-400'}`}>
                                      {order.settled ? '已结账' : '未结账'}
                                    </span>
                                    <button
                                      type="button"
                                      role="switch"
                                      aria-checked={order.settled}
                                      disabled={!canSettle}
                                      title={!canSettle ? '无结账权限，仅可查看' : undefined}
                                      onClick={() => handleQuickSettle(order)}
                                      className={`relative inline-flex h-6 w-11 flex-shrink-0 rounded-full border-2 border-transparent transition-colors focus:outline-none disabled:cursor-not-allowed disabled:opacity-55 ${order.settled ? 'bg-emerald-500' : 'bg-gray-200'}`}
                                    >
                                      <span className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow ring-0 transition ${order.settled ? 'translate-x-5' : 'translate-x-0'}`} />
                                    </button>
                                  </div>
                                  <div className="flex items-center gap-1.5">
                                    <span className={`text-xs font-medium ${order.pickupSettled ? 'text-emerald-600' : 'text-gray-400'}`}>
                                      {order.pickupSettled ? '拿货已结' : '拿货未结'}
                                    </span>
                                    <button
                                      type="button"
                                      role="switch"
                                      aria-checked={order.pickupSettled}
                                      disabled={!canSettle}
                                      title={!canSettle ? '无结账权限，仅可查看' : undefined}
                                      onClick={() => openPickupSettleModal(order)}
                                      className={`relative inline-flex h-6 w-11 flex-shrink-0 rounded-full border-2 border-transparent transition-colors focus:outline-none disabled:cursor-not-allowed disabled:opacity-55 ${order.pickupSettled ? 'bg-emerald-500' : 'bg-gray-200'}`}
                                    >
                                      <span className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow ring-0 transition ${order.pickupSettled ? 'translate-x-5' : 'translate-x-0'}`} />
                                    </button>
                                  </div>
                                  <button
                                    type="button"
                                    onClick={() => openActionMenu(order)}
                                    className="rounded-full border border-gray-300 bg-white px-3 py-1.5 text-xs font-medium text-gray-600 active:bg-gray-100"
                                  >
                                    更多
                                  </button>
                                </div>
                              </div>
                            )}
                          </>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })
            }
            {hasMore && <div ref={loadMoreSentinelRef} className="h-4" />}
            {loadingMore && <div className="py-3 text-center text-sm text-gray-400">加载中...</div>}
          </div>
        )}
      </PullToRefresh>

      {/* 图片查看Modal */}
      {overlayImages && overlayImages.urls.length > 0 && (
        <div
          className="fixed inset-0 bg-black bg-opacity-75 z-[10000] flex items-center justify-center p-4"
          onClick={() => setOverlayImages(null)}
        >
          <div
            className="relative max-w-full max-h-full"
            onClick={(e) => e.stopPropagation()}
          >
            {(() => {
              const { urls, index } = overlayImages;
              const current = urls[Math.min(index, urls.length - 1)];
              return (
                <>
                  <img
                    src={current}
                    alt="预览"
                    className="max-w-full max-h-[80vh] object-contain rounded-lg"
                  />
                  {urls.length > 1 && (
                    <>
                      <button
                        onClick={() =>
                          setOverlayImages({
                            ...overlayImages,
                            index: (index - 1 + urls.length) % urls.length,
                          })
                        }
                        className="absolute left-2 top-1/2 -translate-y-1/2 bg-black bg-opacity-40 text-white rounded-full p-2 hover:bg-opacity-70"
                      >
                        ‹
                      </button>
                      <button
                        onClick={() =>
                          setOverlayImages({
                            ...overlayImages,
                            index: (index + 1) % urls.length,
                          })
                        }
                        className="absolute right-2 top-1/2 -translate-y-1/2 bg-black bg-opacity-40 text-white rounded-full p-2 hover:bg-opacity-70"
                      >
                        ›
                      </button>
                      <div className="absolute bottom-16 left-1/2 -translate-x-1/2 text-xs text-white bg-black bg-opacity-40 rounded-full px-3 py-1">
                        {index + 1} / {urls.length}
                      </div>
                    </>
                  )}
                  <a
                    href={current}
                    download
                    target="_blank"
                    rel="noopener noreferrer"
                    className="absolute bottom-3 right-3 inline-flex items-center gap-2 bg-indigo-600 text-white text-sm font-medium px-4 py-2.5 rounded-xl shadow-lg hover:bg-indigo-700 active:scale-95 transition-all"
                  >
                    <Download size={18} />
                    下载图片
                  </a>
                </>
              );
            })()}
            <button
              onClick={() => setOverlayImages(null)}
              className="absolute top-2 right-2 bg-black bg-opacity-50 text-white rounded-full p-2 hover:bg-opacity-75"
            >
              <X size={20} />
            </button>
          </div>
        </div>
      )}

      {/* Desktop Table View */}
      <div ref={desktopListScrollRef} className="hidden">
        <div className="grid grid-cols-1 lg:grid-cols-2 xl:grid-cols-2 2xl:grid-cols-3 gap-6">
          {filteredOrders.map(order => (
            <div key={order.id} className={`bg-white rounded-xl shadow-sm border overflow-hidden hover:shadow-md hover:border-indigo-200 transition-all flex flex-col ${order.status === OrderStatus.PENDING_EXCEPTION ? 'border-gray-100 border-l-4 border-l-red-500' : 'border-gray-100'} ${urlOrderId === order.id ? 'ring-2 ring-indigo-500' : ''}`}>
              <div className="px-5 py-3 border-b border-gray-50 flex justify-between items-center bg-gray-50/50">
                <div className="flex items-center gap-3 text-sm text-gray-500">
                  <span className="font-mono text-gray-400">#{order.orderNo || order.id.slice(0, 8)}</span>
                  <span className="w-px h-3 bg-gray-300"></span>
                  <div className="flex items-center gap-1.5 cursor-pointer hover:text-indigo-600 transition-colors group/copy min-w-0 overflow-hidden"
                    onClick={(e) => {
                      e.stopPropagation();
                      handleCopyCustomerInfo(order.customerName);
                    }}>
                    <div className="animate-marquee min-w-max font-medium text-gray-700">
                      <span>{order.customerName}</span>
                      <span className="pl-6" aria-hidden="true">{order.customerName}</span>
                    </div>
                    <span className="opacity-0 group-hover/copy:opacity-100 text-[10px] bg-gray-200 text-gray-600 px-1 rounded flex-shrink-0">复制</span>
                  </div>
                </div>
                <Tag color={getAntdStatusColor(order.status)} className="m-0 border-0 rounded-full px-3">
                  {getOrderStatusDisplayText(order)}
                </Tag>
              </div>
              {order.createdAt && (
                <div className="px-5 py-1.5 text-xs text-gray-400 border-b border-gray-50">
                  {(() => {
                    const d = new Date(order.createdAt);
                    return `${d.getFullYear()}年${d.getMonth() + 1}月${d.getDate()}日 ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
                  })()}
                </div>
              )}

              <div className="p-5 flex gap-4 items-stretch">
                <div className="w-32 h-32 flex-shrink-0 bg-gray-100 rounded-lg overflow-hidden relative group cursor-pointer ring-1 ring-black/5"
                  onClick={() => { const imgs = getOrderImages(order); if (imgs.length > 0) setOverlayImages({ urls: imgs, index: 0 }); }}>
                  {getOrderImages(order).length > 0 ? (
                    <>
                      <img src={getOrderImages(order)[0]} alt={getProductDisplayName(order)} className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-110" />
                      <div className="absolute inset-0 bg-black/0 group-hover:bg-black/10 transition-colors" />
                      {getOrderImages(order).length > 1 && (
                        <div className="absolute bottom-0 right-0 bg-black/60 text-white text-xs px-2 py-0.5 rounded-tl-lg backdrop-blur-sm">
                          {getOrderImages(order).length}张
                        </div>
                      )}
                    </>
                  ) : (
                    <div className="w-full h-full flex items-center justify-center text-gray-300">
                      <FileText size={32} />
                    </div>
                  )}
                </div>

                <div className="flex-1 min-w-0 h-32 flex flex-col justify-between overflow-hidden">
                  <div className="min-h-0">
                    <h3 className="font-bold text-gray-800 text-base leading-tight line-clamp-2" title={getProductDisplayName(order)}>{getProductDisplayName(order)}</h3>
                    {order.productName && (
                      <p className="text-sm font-semibold text-gray-600 mt-0.5 line-clamp-1 sm:text-xs sm:font-normal sm:text-gray-500">规格：{order.productName}</p>
                    )}
                    <div className="flex flex-wrap gap-2 mt-1.5">
                      {order.stockType && (
                        <span className={`text-[11px] px-1.5 py-0.5 rounded border ${order.stockType === StockType.IN_STOCK ? 'bg-green-50 text-green-700 border-green-100' : order.stockType === StockType.TO_ORDER ? 'bg-amber-50 text-amber-700 border-amber-100' : 'bg-blue-50 text-blue-700 border-blue-100'}`}>{getStockTypeText(order.stockType)}</span>
                      )}
                      {order.wechatAccount && (
                        <span className="text-[11px] px-1.5 py-0.5 rounded border border-gray-100 bg-gray-50 text-gray-500">{order.wechatAccount.accountName}</span>
                      )}
                    </div>
                    <div className="flex items-center gap-3 mt-1.5 flex-wrap">
                      {canViewCost && order.costPrice != null && (
                        <span className="text-xs font-semibold text-red-600">成本 ¥{order.costPrice.toFixed(2)}</span>
                      )}
                      <span className={`inline-flex items-center gap-1.5 text-xs font-semibold ${order.settled ? 'text-emerald-600' : 'text-amber-600'}`}>
                        {order.settled ? <CheckCircle size={14} className="flex-shrink-0" /> : <AlertCircle size={14} className="flex-shrink-0" />}
                        {order.settled ? '已结账' : '未结账'}
                      </span>
                      <span className={`inline-flex items-center gap-1.5 text-xs font-semibold ${order.pickupSettled ? 'text-emerald-600' : 'text-amber-600'}`}>
                        {order.pickupSettled ? <CheckCircle size={14} className="flex-shrink-0" /> : <AlertCircle size={14} className="flex-shrink-0" />}
                        {order.pickupSettled ? '拿货已结' : '拿货未结'}
                      </span>
                    </div>
                  </div>
                  <div className="flex items-end justify-between gap-2 flex-shrink-0">
                    <div className="flex items-baseline text-gray-900">
                      <span className="text-xs font-medium">¥</span>
                      <span className="text-xl font-bold font-mono tracking-tight">{order.price}</span>
                      <span className="text-xs text-gray-500 ml-1">×{order.quantity}</span>
                    </div>
                    <button
                      onClick={() => openActionMenu(order)}
                      className="px-4 py-2 bg-indigo-600 text-white text-sm font-medium rounded-xl hover:bg-indigo-700 shadow-sm active:scale-95"
                    >
                      管理
                    </button>
                  </div>
                </div>
              </div>

              {order.status === OrderStatus.PENDING_EXCEPTION && (
                <div className="px-5 py-2.5 bg-red-50 border-t border-red-100 text-xs text-red-800 flex items-start gap-2">
                  <AlertCircle size={14} className="flex-shrink-0 mt-0.5 text-red-600" aria-hidden />
                  <div className="min-w-0">
                    <span className="font-semibold">待处理异常</span>
                    {order.exceptionNote?.trim() ? (
                      <span className="block mt-1 text-red-700 break-words">{order.exceptionNote}</span>
                    ) : null}
                  </div>
                </div>
              )}

              {(order.trackingNumber || order.notes) && (
                <div className="px-5 py-3 bg-gray-50 border-t border-gray-100 text-xs text-gray-500 flex flex-col gap-1.5">
                  {order.trackingNumber && (
                    <div className="flex items-center gap-2">
                      <Truck size={14} className="text-indigo-500 flex-shrink-0" />
                      <span className="font-mono text-gray-700 bg-white px-1.5 py-0.5 rounded border border-gray-200 select-all">{order.trackingNumber}</span>
                    </div>
                  )}
                  {order.notes && (
                    <div className="flex items-start gap-2">
                      <span className="font-bold text-gray-400 flex-shrink-0">备注:</span>
                      <span className="line-clamp-1 text-gray-600">{order.notes}</span>
                    </div>
                  )}
                </div>
              )}
            </div>
          ))}
          {hasMore && <div ref={loadMoreSentinelDesktopRef} className="h-4" />}
          {loadingMore && <div className="py-3 text-center text-sm text-gray-400">加载中...</div>}
        </div>
      </div>

      {/* --- Action Modal / Bottom Sheet --- */}
      {actionMode !== 'none' && selectedOrder && createPortal(
        <div className="fixed inset-0 z-[9999] flex items-end md:items-center justify-center pointer-events-none">
          <div
            className="absolute inset-0 bg-black/60 pointer-events-auto animate-[backdrop-fade-in_0.2s_ease-out]"
            onClick={closeActionMenu}
          />
          <div className="bg-white w-full md:max-w-md md:rounded-2xl rounded-t-3xl shadow-2xl overflow-hidden md:animate-[fade-in_0.2s_ease-out] max-h-[90vh] flex flex-col pointer-events-auto relative z-10 will-change-transform md:will-change-auto animate-[bottom-sheet-slide-up_0.25s_ease-out]">
            <div className="md:hidden w-full flex justify-center pt-3 pb-1" onClick={closeActionMenu}>
              <div className="w-12 h-1.5 bg-gray-200 rounded-full" />
            </div>

            <div className="flex justify-between items-center px-5 py-3 border-b border-gray-50 bg-white sticky top-0 z-20">
              <h3 className="text-lg font-bold text-gray-800">
                {actionMode === 'menu' ? '订单详情' :
                  actionMode === 'edit' ? '编辑订单' :
                    actionMode === 'ship' ? '发货' :
                      actionMode === 'complete' ? '完成订单' :
                        actionMode === 'exception' ? '标记异常' :
                          actionMode === 'refund' ? '退换货处理' : '调货处理'}
              </h3>
              <button
                onClick={closeActionMenu}
                className="p-2 -mr-2 rounded-full hover:bg-gray-100 text-gray-400 hover:text-gray-600 transition-colors"
              >
                <X size={22} />
              </button>
            </div>

            <div className="overflow-y-auto p-5 space-y-5 overscroll-contain">
              {actionMode === 'menu' && (
                <div className="space-y-6">
                  <div className={`p-3 rounded-lg flex justify-between items-center ${selectedOrder.status === OrderStatus.PENDING_EXCEPTION ? 'bg-red-50 border border-red-200' : 'bg-blue-50'}`}>
                    <div className="min-w-0 overflow-hidden flex-1">
                      <div className={`text-xs ${selectedOrder.status === OrderStatus.PENDING_EXCEPTION ? 'text-red-700' : 'text-gray-500'}`}>当前状态</div>
                      <div className="text-sm font-medium text-gray-800 mt-0.5 overflow-hidden flex items-center">
                        <div className="animate-marquee min-w-max flex-shrink-0">
                          <span className="font-bold">{selectedOrder.customerName}</span>
                          <span className="font-bold pl-2" aria-hidden="true">{selectedOrder.customerName}</span>
                        </div>
                        <span className="font-bold flex-shrink-0"> 的订单</span>
                      </div>
                    </div>
                    <span className={`text-xs font-medium px-2 py-1 rounded-full ${selectedOrder.status === OrderStatus.PENDING_EXCEPTION ? 'bg-red-100 text-red-700' :
                        selectedOrder.status === OrderStatus.PENDING_SHIP ? 'bg-blue-100 text-blue-700' :
                          selectedOrder.status === OrderStatus.SHIPPED ? 'bg-purple-100 text-purple-700' :
                            selectedOrder.status === OrderStatus.COMPLETED ? 'bg-green-100 text-green-700' :
                              selectedOrder.status === OrderStatus.RETURN_EXCHANGE ? 'bg-orange-100 text-orange-700' :
                                'bg-gray-100 text-gray-700'
                      }`}>
                      {getOrderStatusDisplayText(selectedOrder)}
                    </span>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    {mode === 'delivery' && selectedOrder.trackingNumber && (
                      <button
                        onClick={() => {
                          if (navigator.clipboard) {
                            navigator.clipboard.writeText(selectedOrder.trackingNumber!).then(() => staticDialog.alert('已复制', '物流单号已复制'));
                          }
                        }}
                        className="py-2 px-3 bg-indigo-50 text-indigo-700 rounded-lg text-xs font-medium hover:bg-indigo-100 border border-indigo-100"
                      >
                        复制物流单号
                      </button>
                    )}
                    <button
                      onClick={() => {
                        if (navigator.clipboard) {
                          const text = `单号: ${selectedOrder.orderNo || selectedOrder.id}\n顾客: ${selectedOrder.customerName}\n名称: ${selectedOrder.brand || '—'}\n规格: ${selectedOrder.productName || '—'}\n数量: ${selectedOrder.quantity}\n价格: ${selectedOrder.price}\n备注: ${selectedOrder.notes || '无'}`;
                          navigator.clipboard.writeText(text).then(() => staticDialog.alert('已复制', '订单信息已复制'));
                        }
                      }}
                      className="flex-1 py-3 px-4 bg-gray-100 text-gray-800 rounded-xl text-sm font-semibold hover:bg-gray-200 active:bg-gray-300 transition-colors border border-gray-200"
                    >
                      复制全部信息
                    </button>
                    <button
                      onClick={() => {
                        if (navigator.clipboard) {
                          navigator.clipboard.writeText(selectedOrder.customerName).then(() => staticDialog.alert('已复制', '顾客信息已复制'));
                        }
                      }}
                      className="flex-1 py-3 px-4 bg-gray-100 text-gray-800 rounded-xl text-sm font-semibold hover:bg-gray-200 active:bg-gray-300 transition-colors border border-gray-200"
                    >
                      复制顾客信息
                    </button>
                  </div>

                  <div className="pt-1 space-y-2">
                    {canEdit && (
                      <button
                        onClick={() => {
                          const baseImages =
                            selectedOrder.images && selectedOrder.images.length > 0
                              ? selectedOrder.images
                                .slice()
                                .sort((a, b) => a.sortOrder - b.sortOrder)
                                .map((img) => img.url)
                              : selectedOrder.imageUrl
                                ? [selectedOrder.imageUrl]
                                : [];
                          setActionData({
                            customerName: selectedOrder.customerName,
                            productName: selectedOrder.productName,
                            price: selectedOrder.price,
                            quantity: selectedOrder.quantity,
                            stockType: selectedOrder.stockType,
                            brand: selectedOrder.brand,
                            notes: selectedOrder.notes,
                            imageUrls: baseImages,
                          });
                          setActionFile(null);
                          setEditNewImages([]);
                          setActionMode('edit');
                        }}
                        className="w-full flex items-center p-3 rounded-lg bg-gray-50 hover:bg-gray-100 border border-gray-200"
                      >
                        <div className="bg-blue-100 p-2 rounded-full mr-3 text-blue-600">
                          <Edit size={18} />
                        </div>
                        <span className="font-medium text-gray-700">编辑订单</span>
                      </button>
                    )}

                    {canShip && (selectedOrder.status === OrderStatus.PENDING_SHIP ||
                      selectedOrder.status === OrderStatus.PENDING_EXCEPTION ||
                      selectedOrder.status === OrderStatus.RETURN_EXCHANGE) && (
                        <button
                          onClick={() => { setActionData({}); setActionFile(null); setActionMode('ship'); }}
                          className="w-full flex items-center p-3 rounded-lg bg-gray-50 hover:bg-gray-100 border border-gray-200"
                        >
                          <div className="bg-indigo-100 p-2 rounded-full mr-3 text-indigo-600">
                            <Truck size={18} />
                          </div>
                          <span className="font-medium text-gray-700">{(selectedOrder.status === OrderStatus.PENDING_SHIP || selectedOrder.exceptionType === 'SHIP_TIMEOUT') ? '发货' : '重新发货'}</span>
                        </button>
                      )}

                    {canShip && selectedOrder.status === OrderStatus.SHIPPED && (selectedOrder.shippingModifyCount ?? 0) < MAX_SHIPPING_MODIFY_COUNT && (
                      <button
                        onClick={() => { setActionData({ trackingNumber: selectedOrder.trackingNumber ?? '' }); setActionFile(null); setActionMode('ship'); }}
                        className="w-full flex items-center p-3 rounded-lg bg-gray-50 hover:bg-gray-100 border border-gray-200"
                      >
                        <div className="bg-indigo-100 p-2 rounded-full mr-3 text-indigo-600">
                          <Truck size={18} />
                        </div>
                        <span className="font-medium text-gray-700">重新发货</span>
                      </button>
                    )}
                    {canShip && selectedOrder.status === OrderStatus.SHIPPED && (selectedOrder.shippingModifyCount ?? 0) >= MAX_SHIPPING_MODIFY_COUNT && (
                      <div className="w-full p-3 rounded-lg bg-amber-50 border border-amber-200">
                        <p className="text-sm font-medium text-amber-800">无法修改，请找系统管理员</p>
                        {canResetShippingCount && onResetShippingModifyCount && (
                          <button
                            onClick={async () => {
                              if (!selectedOrder) return;
                              try {
                                setActionSubmitting(true);
                                const updated = await onResetShippingModifyCount(selectedOrder.id);
                                setSelectedOrder(updated);
                                onRefresh?.();
                              } catch (e: any) {
                                staticDialog.alert('操作失败', e?.message || '操作失败');
                              } finally {
                                setActionSubmitting(false);
                              }
                            }}
                            disabled={actionSubmitting}
                            className="mt-2 w-full py-2 rounded-lg bg-amber-600 text-white text-sm font-medium disabled:opacity-60"
                          >
                            {actionSubmitting ? '处理中…' : '清零次数（可再修改 3 次）'}
                          </button>
                        )}
                      </div>
                    )}
                    {canShip && selectedOrder.status === OrderStatus.SHIPPED && (
                      <button
                        onClick={() => { setActionData({}); setActionFile(null); setActionMode('complete'); }}
                        className="w-full flex items-center p-3 rounded-lg bg-gray-50 hover:bg-gray-100 border border-gray-200"
                      >
                        <div className="bg-green-100 p-2 rounded-full mr-3 text-green-600">
                          <CheckCircle size={18} />
                        </div>
                        <span className="font-medium text-gray-700">已完成</span>
                      </button>
                    )}

                    {canException && (
                      <>
                        <button
                          onClick={() => { setActionData({}); setActionFile(null); setActionMode('exception'); }}
                          className="w-full flex items-center p-3 rounded-lg bg-gray-50 hover:bg-gray-100 border border-gray-200"
                        >
                          <div className="bg-red-100 p-2 rounded-full mr-3 text-red-600">
                            <AlertCircle size={18} />
                          </div>
                          <span className="font-medium text-gray-700">处理异常</span>
                        </button>

                        <button
                          onClick={() => { setActionData({}); setActionFile(null); setActionMode('refund'); }}
                          className="w-full flex items-center p-3 rounded-lg bg-gray-50 hover:bg-gray-100 border border-gray-200"
                        >
                          <div className="bg-pink-100 p-2 rounded-full mr-3 text-pink-600">
                            <RefreshCcw size={18} />
                          </div>
                          <span className="font-medium text-gray-700">退换货</span>
                        </button>

                        <button
                          onClick={() => { setActionData({}); setActionFile(null); setActionMode('toOrder'); }}
                          className="w-full flex items-center p-3 rounded-lg bg-gray-50 hover:bg-gray-100 border border-gray-200"
                        >
                          <div className="bg-amber-100 p-2 rounded-full mr-3 text-amber-600">
                            <Package size={18} />
                          </div>
                          <span className="font-medium text-gray-700">调货</span>
                        </button>
                      </>
                    )}

                    {canDelete && (
                      <button
                        onClick={handleDelete}
                        className="w-full flex items-center p-3 rounded-lg bg-red-50 hover:bg-red-100 border border-red-100 mt-4"
                      >
                        <div className="bg-white p-2 rounded-full mr-3 text-red-600">
                          <Trash2 size={18} />
                        </div>
                        <span className="font-medium text-red-600">删除订单</span>
                      </button>
                    )}
                  </div>

                  <div className="rounded-2xl bg-white border border-gray-100 overflow-hidden shadow-sm">
                    <div className="flex items-center justify-between px-4 py-3.5 border-b border-gray-50">
                      <span className="text-sm text-gray-500">数量</span>
                      <span className="text-sm font-medium text-gray-900">×{selectedOrder.quantity}</span>
                    </div>
                    {selectedOrder.trackingNumber && (
                      <div className="flex items-center justify-between px-4 py-3.5 border-b border-gray-50">
                        <span className="text-sm text-gray-500 flex-shrink-0">物流单号</span>
                        <span className="text-sm font-medium text-gray-900 break-all text-right ml-3">{selectedOrder.trackingNumber}</span>
                      </div>
                    )}
                    {selectedOrder.status === OrderStatus.SHIPPED && (
                      <div className="flex items-center justify-between px-4 py-3.5 border-b border-gray-50">
                        <span className="text-sm text-gray-500 flex-shrink-0">发货/凭证修改</span>
                        <span className="text-sm font-medium text-gray-700">已修改 {(selectedOrder.shippingModifyCount ?? 0)}/{MAX_SHIPPING_MODIFY_COUNT} 次</span>
                      </div>
                    )}
                    {selectedOrder.wechatAccount && (
                      <div className="flex items-center justify-between px-4 py-3.5">
                        <span className="text-sm text-gray-500">微信号</span>
                        <span className="text-sm font-medium text-gray-900">{selectedOrder.wechatAccount.accountName}</span>
                      </div>
                    )}
                  </div>

                  {selectedOrder.status === OrderStatus.SHIPPED && (selectedOrder.shippingModifyLogs?.length ?? 0) > 0 && (
                    <div className="rounded-2xl bg-white border border-gray-100 overflow-hidden shadow-sm mt-3">
                      <button
                        type="button"
                        onClick={() => setExpandedShippingLogs((v) => !v)}
                        className="w-full flex items-center justify-between px-4 py-3.5 text-left hover:bg-gray-50 border-b border-gray-50"
                      >
                        <span className="text-sm font-medium text-gray-700">发货/凭证修改记录</span>
                        {expandedShippingLogs ? <ChevronUp size={18} className="text-gray-500" /> : <ChevronDown size={18} className="text-gray-500" />}
                      </button>
                      {expandedShippingLogs && (
                        <div className="px-4 py-3 space-y-4 border-t border-gray-50">
                          {(selectedOrder.shippingModifyLogs as ShippingModifyLogItem[]).map((log) => (
                            <div key={log.id} className="rounded-lg bg-gray-50 p-3 space-y-2">
                              <div className="flex items-center justify-between text-xs text-gray-500">
                                <span>{log.user?.name ?? '—'} · 第{log.modifyCountAfter}次</span>
                                <span>{log.createdAt ? new Date(log.createdAt).toLocaleString('zh-CN') : '—'}</span>
                              </div>
                              {log.action === 'RESET_COUNT' ? (
                                <p className="text-sm text-amber-700">管理员清零次数</p>
                              ) : (
                                <>
                                  {(log.newTrackingNumber || log.oldTrackingNumber) && (
                                    <div className="text-sm">
                                      <span className="text-gray-500">物流单号：</span>
                                      <span className="font-medium text-gray-900">{log.newTrackingNumber || log.oldTrackingNumber || '—'}</span>
                                    </div>
                                  )}
                                  {(log.newTrackingImage || log.oldTrackingImage) && (
                                    <div className="flex gap-2 flex-wrap">
                                      {[...new Set([log.newTrackingImage, log.oldTrackingImage].filter(Boolean) as string[])].map((url, idx) => (
                                        <img
                                          key={idx}
                                          src={toImageSrc(url)}
                                          alt="凭证"
                                          className="w-20 h-20 object-cover rounded-lg border border-gray-200 cursor-pointer"
                                          onClick={() => setOverlayImages({ urls: [toImageSrc(url)], index: 0 })}
                                        />
                                      ))}
                                    </div>
                                  )}
                                </>
                              )}
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}

                  {(onSettleOrder || onPickupSettleOrder) && (
                    <div className="rounded-2xl bg-white border border-gray-100 overflow-hidden shadow-sm mt-3 p-4 space-y-3">
                      <div className="flex flex-wrap gap-4">
                        {onSettleOrder && (
                          <div className="flex items-center justify-between gap-3 min-w-[140px]">
                            <span className="text-sm font-medium text-gray-700">是否已结账</span>
                            <button
                              type="button"
                              role="switch"
                              aria-checked={selectedOrder.settled}
                              disabled={!canSettle || settleSubmitting}
                              title={!canSettle ? '无结账权限，仅可查看' : undefined}
                              onClick={() => {
                                if (!canSettle) return;
                                if (selectedOrder.settled) {
                                  setConfirmReverseModal({ open: true, type: 'unsettle', orderId: selectedOrder.id, order: selectedOrder });
                                  return;
                                }
                                setSettleSubmitting(true);
                                onSettleOrder(selectedOrder.id, { settled: true, settledNote: settleNoteEdit || selectedOrder.settledNote || undefined })
                                  .then((o) => { setSelectedOrder(o); onRefresh?.(); orderApi.getStats().then(setOrderStats).catch(() => { }); })
                                  .catch((e: any) => alert(e?.message || '操作失败'))
                                  .finally(() => setSettleSubmitting(false));
                              }}
                              className={`relative inline-flex h-6 w-11 flex-shrink-0 rounded-full border-2 border-transparent transition-colors focus:outline-none disabled:opacity-50 disabled:cursor-not-allowed ${selectedOrder.settled ? 'bg-indigo-600' : 'bg-gray-200'}`}
                            >
                              <span className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow ring-0 transition ${selectedOrder.settled ? 'translate-x-5' : 'translate-x-1'}`} />
                            </button>
                          </div>
                        )}
                        {onPickupSettleOrder && (
                          <div className="flex items-center justify-between gap-3 min-w-[140px]">
                            <span className="text-sm font-medium text-gray-700">拿货已结</span>
                            <button
                              type="button"
                              role="switch"
                              aria-checked={selectedOrder.pickupSettled}
                              disabled={!canSettle}
                              title={!canSettle ? '无结账权限，仅可查看' : undefined}
                              onClick={() => openPickupSettleModal(selectedOrder)}
                              className={`relative inline-flex h-6 w-11 flex-shrink-0 rounded-full border-2 border-transparent transition-colors focus:outline-none disabled:opacity-50 disabled:cursor-not-allowed ${selectedOrder.pickupSettled ? 'bg-indigo-600' : 'bg-gray-200'}`}
                            >
                              <span className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow ring-0 transition ${selectedOrder.pickupSettled ? 'translate-x-5' : 'translate-x-1'}`} />
                            </button>
                          </div>
                        )}
                      </div>
                      {onPickupSettleOrder && !!selectedOrder.pickupSettledNote?.trim() && (
                        <p className="text-xs text-gray-600 pt-2 border-t border-gray-100 mt-2 whitespace-pre-wrap">
                          <span className="text-gray-500">拿货备注：</span>
                          {selectedOrder.pickupSettledNote}
                        </p>
                      )}
                      {onSettleOrder && (
                        <div>
                          <label className="block text-sm font-medium text-gray-700 mb-1">结账备注</label>
                          {canSettle ? (
                            <>
                              <textarea
                                rows={2}
                                className="w-full border border-gray-300 rounded-lg p-2 text-sm"
                                placeholder="选填"
                                value={settleNoteEdit !== '' ? settleNoteEdit : (selectedOrder.settledNote ?? '')}
                                onChange={(e) => setSettleNoteEdit(e.target.value)}
                              />
                              <button
                                type="button"
                                disabled={settleSubmitting}
                                onClick={() => {
                                  setSettleSubmitting(true);
                                  onSettleOrder(selectedOrder.id, { settled: !!selectedOrder.settled, settledNote: settleNoteEdit || undefined })
                                    .then((o) => { setSelectedOrder(o); setSettleNoteEdit(''); onRefresh?.(); })
                                    .catch((e: any) => alert(e?.message || '操作失败'))
                                    .finally(() => setSettleSubmitting(false));
                                }}
                                className="mt-2 w-full py-2 rounded-lg bg-indigo-600 text-white text-sm font-medium disabled:opacity-50"
                              >
                                {settleSubmitting ? '保存中…' : '保存结账备注'}
                              </button>
                            </>
                          ) : (
                            <p className="text-sm text-gray-600 whitespace-pre-wrap min-h-[2.5rem]">
                              {selectedOrder.settledNote?.trim() ? selectedOrder.settledNote : '（无备注）'}
                            </p>
                          )}
                        </div>
                      )}
                    </div>
                  )}

                  {canViewCost && (
                    <div className="rounded-2xl bg-white border border-gray-100 overflow-hidden shadow-sm mt-3 p-4 space-y-3">
                      <div className="text-sm font-medium text-gray-700">成本与盈利</div>
                      {canCost && onUpdateCost ? (
                        <>
                          <div className="grid grid-cols-2 gap-3">
                            <div>
                              <label className="block text-xs text-gray-500 mb-1">成本价</label>
                              <input
                                type="number"
                                step="0.01"
                                min="0"
                                className="w-full border border-gray-300 rounded-lg p-2 text-sm"
                                placeholder="0"
                                value={costEdit.costPrice !== '' ? costEdit.costPrice : (selectedOrder.costPrice != null ? String(selectedOrder.costPrice) : '')}
                                onChange={(e) => setCostEdit((c) => ({ ...c, costPrice: e.target.value }))}
                              />
                            </div>
                            <div>
                              <label className="block text-xs text-gray-500 mb-1">运费</label>
                              <input
                                type="number"
                                step="0.01"
                                min="0"
                                className="w-full border border-gray-300 rounded-lg p-2 text-sm"
                                placeholder="0"
                                value={costEdit.shippingCost !== '' ? costEdit.shippingCost : (selectedOrder.shippingCost != null ? String(selectedOrder.shippingCost) : '')}
                                onChange={(e) => setCostEdit((c) => ({ ...c, shippingCost: e.target.value }))}
                              />
                            </div>
                          </div>
                          <div className="text-xs text-gray-500">
                            盈利 = 售价×数量 − 成本价 − 运费
                            {selectedOrder.costPrice != null && (
                              <span className="ml-2 font-medium text-[#FF5000]">
                                ¥{(selectedOrder.price * selectedOrder.quantity - (selectedOrder.costPrice || 0) - (selectedOrder.shippingCost || 0)).toFixed(2)}
                              </span>
                            )}
                          </div>
                          <button
                            type="button"
                            disabled={costSubmitting}
                            onClick={() => {
                              const cp = costEdit.costPrice !== '' ? parseFloat(costEdit.costPrice) : (selectedOrder.costPrice ?? 0);
                              const sc = costEdit.shippingCost !== '' ? parseFloat(costEdit.shippingCost) : (selectedOrder.shippingCost ?? 0);
                              setCostSubmitting(true);
                              onUpdateCost(selectedOrder.id, { costPrice: cp, shippingCost: sc })
                                .then((o) => { setSelectedOrder({ ...selectedOrder, costPrice: cp, shippingCost: sc }); setCostEdit({ costPrice: '', shippingCost: '' }); onRefresh?.(); })
                                .catch((e: any) => alert(e?.message || '保存失败'))
                                .finally(() => setCostSubmitting(false));
                            }}
                            className="w-full py-2 rounded-lg bg-emerald-600 text-white text-sm font-medium disabled:opacity-50"
                          >
                            {costSubmitting ? '保存中…' : '保存成本'}
                          </button>
                        </>
                      ) : (
                        <div className="text-xs text-gray-500">
                          成本价 ¥{(selectedOrder.costPrice ?? 0).toFixed(2)}，运费 ¥{(selectedOrder.shippingCost ?? 0).toFixed(2)}
                          {selectedOrder.costPrice != null && (
                            <span className="ml-2 font-medium text-[#FF5000]">
                              盈利 ¥{(selectedOrder.price * selectedOrder.quantity - (selectedOrder.costPrice || 0) - (selectedOrder.shippingCost || 0)).toFixed(2)}
                            </span>
                          )}
                        </div>
                      )}
                    </div>
                  )}

                  {(selectedOrder.exceptionNote ||
                    selectedOrder.refundReason ||
                    selectedOrder.toOrderNote ||
                    selectedOrder.notes) && (
                      <div className="rounded-lg border border-gray-100 bg-gray-50 px-3 py-2 text-xs text-gray-700 space-y-1">
                        {selectedOrder.exceptionNote && (
                          <div>
                            <span className="font-medium text-red-500 mr-1">异常：</span>
                            <span>{selectedOrder.exceptionNote}</span>
                          </div>
                        )}
                        {selectedOrder.refundReason && (
                          <div>
                            <span className="font-medium text-orange-500 mr-1">退换货：</span>
                            <span>{selectedOrder.refundReason}</span>
                          </div>
                        )}
                        {selectedOrder.toOrderNote && (
                          <div>
                            <span className="font-medium text-amber-500 mr-1">调货：</span>
                            <span>{selectedOrder.toOrderNote}</span>
                          </div>
                        )}
                        {selectedOrder.notes && (
                          <div>
                            <span className="font-medium text-gray-600 mr-1">备注：</span>
                            <span>{selectedOrder.notes}</span>
                          </div>
                        )}
                      </div>
                    )}

                  {getOrderImages(selectedOrder).length > 0 && (
                    <div className="space-y-2">
                      <div className="text-xs font-medium text-gray-600">订单截图</div>
                      <div className="flex flex-wrap gap-3">
                        {getOrderImages(selectedOrder).map((url, idx) => (
                          <button
                            key={idx}
                            type="button"
                            onClick={() => setOverlayImages({ urls: getOrderImages(selectedOrder), index: idx })}
                            className="w-20 h-20 rounded-lg overflow-hidden border border-gray-200 bg-gray-50 flex items-center justify-center p-0 cursor-pointer hover:ring-2 hover:ring-indigo-400 transition-all"
                          >
                            <img
                              src={url}
                              alt={`截图${idx + 1}`}
                              className="w-full h-full object-cover"
                            />
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  <div className="rounded-2xl bg-white border border-gray-100 overflow-hidden shadow-sm mt-3 space-y-0">
                    {selectedOrder.brand && (
                      <div className="flex items-center justify-between px-4 py-3.5 border-b border-gray-50">
                        <span className="text-sm text-gray-500">名称（品牌）</span>
                        <span className="text-sm font-semibold text-gray-900">{selectedOrder.brand}</span>
                      </div>
                    )}
                    {selectedOrder.productName && (
                      <div className="flex items-center justify-between px-4 py-3.5 border-b border-gray-50">
                        <span className="text-base font-semibold text-gray-600 sm:text-sm sm:font-normal sm:text-gray-500">规格</span>
                        <span className="text-base font-semibold text-gray-900 break-all text-right max-w-[60%] sm:text-sm sm:font-medium">{selectedOrder.productName}</span>
                      </div>
                    )}
                    <div className="flex items-center justify-between px-4 py-3.5 border-b border-gray-50">
                      <span className="text-sm text-gray-500">价格</span>
                      <span className="text-base font-bold text-[#FF5000]">¥{selectedOrder.price.toFixed(2)}</span>
                    </div>
                  </div>
                  {(selectedOrder.trackingImage ||
                    selectedOrder.exceptionImage ||
                    selectedOrder.refundImage ||
                    selectedOrder.toOrderImage) && (
                      <div className="space-y-2 mt-3">
                        <div className="text-xs font-medium text-gray-600">相关图片</div>
                        <div className="flex flex-wrap gap-3">
                          {[
                            selectedOrder.trackingImage && toImageSrc(selectedOrder.trackingImage),
                            selectedOrder.exceptionImage && toImageSrc(selectedOrder.exceptionImage),
                            selectedOrder.refundImage && toImageSrc(selectedOrder.refundImage),
                            selectedOrder.toOrderImage && toImageSrc(selectedOrder.toOrderImage),
                          ].filter(Boolean).map((src, idx) => (
                            <button
                              key={idx}
                              type="button"
                              onClick={() => {
                                const urls = [
                                  selectedOrder.trackingImage && toImageSrc(selectedOrder.trackingImage),
                                  selectedOrder.exceptionImage && toImageSrc(selectedOrder.exceptionImage),
                                  selectedOrder.refundImage && toImageSrc(selectedOrder.refundImage),
                                  selectedOrder.toOrderImage && toImageSrc(selectedOrder.toOrderImage),
                                ].filter(Boolean) as string[];
                                setOverlayImages({ urls, index: idx });
                              }}
                              className="w-20 h-20 rounded-lg overflow-hidden border border-gray-200 bg-gray-50 flex items-center justify-center p-0 cursor-pointer hover:ring-2 hover:ring-indigo-400 transition-all"
                            >
                              <img
                                src={src!}
                                alt={`凭证${idx + 1}`}
                                className="w-full h-full object-cover"
                                onError={(e) => {
                                  (e.target as HTMLImageElement).src =
                                    'data:image/svg+xml,%3Csvg xmlns="http://www.w3.org/2000/svg" width="80" height="80"%3E%3Crect fill="%23f3f4f6" width="80" height="80"/%3E%3Ctext x="50%25" y="50%25" text-anchor="middle" dy=".3em" fill="%239ca3af" font-size="12"%3E图%3C/text%3E%3C/svg%3E';
                                }}
                              />
                            </button>
                          ))}
                        </div>
                      </div>
                    )}
                </div>
              )}

              {actionMode === 'ship' && (
                <div className="p-4 space-y-4">
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">物流单号</label>
                    <input type="text" className="w-full border border-gray-300 rounded-lg p-2 focus:ring-2 focus:ring-indigo-500 outline-none"
                      placeholder="输入物流单号"
                      value={actionData.trackingNumber ?? ''}
                      onChange={(e) => setActionData({ ...actionData, trackingNumber: e.target.value })}
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">发货照片</label>
                    <label className="flex flex-col items-center justify-center w-full h-32 border-2 border-gray-300 border-dashed rounded-lg cursor-pointer hover:bg-gray-50">
                      {actionFile && actionFilePreview ? (
                        <img
                          src={actionFilePreview}
                          alt="发货预览"
                          className="w-full h-full object-contain rounded-lg"
                        />
                      ) : (
                        <div className="flex flex-col items-center justify-center pt-5 pb-6">
                          <Camera className="w-8 h-8 text-gray-400 mb-2" />
                          <p className="text-xs text-gray-500">点击上传照片</p>
                        </div>
                      )}
                      <input type="file" className="hidden" accept="image/*" onChange={handleFileChange} />
                    </label>
                  </div>
                  <button onClick={handleActionSubmit} disabled={actionSubmitting} className="w-full bg-indigo-600 text-white py-3 rounded-lg font-medium shadow-md disabled:opacity-60 disabled:cursor-not-allowed inline-flex items-center justify-center gap-2">
                    {actionSubmitting ? (<><span className="inline-block w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />提交中…</>) : '确认发货'}
                  </button>
                </div>
              )}

              {actionMode === 'complete' && (
                <div className="p-4 space-y-4">
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">物流单号</label>
                    <input type="text" className="w-full border border-gray-300 rounded-lg p-2 focus:ring-2 focus:ring-indigo-500 outline-none"
                      placeholder="输入物流单号"
                      value={actionData.trackingNumber ?? ''}
                      onChange={(e) => setActionData({ ...actionData, trackingNumber: e.target.value })}
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">照片</label>
                    <label className="flex flex-col items-center justify-center w-full h-32 border-2 border-gray-300 border-dashed rounded-lg cursor-pointer hover:bg-gray-50">
                      {actionFile && actionFilePreview ? (
                        <img
                          src={actionFilePreview}
                          alt="完成预览"
                          className="w-full h-full object-contain rounded-lg"
                        />
                      ) : (
                        <div className="flex flex-col items-center justify-center pt-5 pb-6">
                          <Camera className="w-8 h-8 text-gray-400 mb-2" />
                          <p className="text-xs text-gray-500">点击上传照片</p>
                        </div>
                      )}
                      <input type="file" className="hidden" accept="image/*" onChange={handleFileChange} />
                    </label>
                  </div>
                  <button onClick={handleActionSubmit} disabled={actionSubmitting} className="w-full bg-green-600 text-white py-3 rounded-lg font-medium shadow-md disabled:opacity-60 disabled:cursor-not-allowed inline-flex items-center justify-center gap-2">
                    {actionSubmitting ? (<><span className="inline-block w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />提交中…</>) : '确认已完成'}
                  </button>
                </div>
              )}

              {actionMode === 'exception' && (
                <div className="p-4 space-y-4">
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">备注</label>
                    <textarea className="w-full border border-gray-300 rounded-lg p-2 outline-none h-24 resize-none"
                      placeholder="填写异常说明"
                      value={actionData.note ?? ''}
                      onChange={(e) => setActionData({ ...actionData, note: e.target.value })}
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">图片</label>
                    <label className="flex flex-col items-center justify-center w-full h-32 border-2 border-gray-300 border-dashed rounded-lg cursor-pointer hover:bg-gray-50">
                      {actionFile && actionFilePreview ? (
                        <img
                          src={actionFilePreview}
                          alt="异常预览"
                          className="w-full h-full object-contain rounded-lg"
                        />
                      ) : (
                        <div className="flex flex-col items-center justify-center pt-5 pb-6">
                          <Camera className="w-8 h-8 text-gray-400 mb-2" />
                          <p className="text-xs text-gray-500">点击上传照片</p>
                        </div>
                      )}
                      <input type="file" className="hidden" accept="image/*" onChange={handleFileChange} />
                    </label>
                  </div>
                  <button onClick={handleActionSubmit} disabled={actionSubmitting} className="w-full bg-red-500 text-white py-3 rounded-lg font-medium shadow-md disabled:opacity-60 disabled:cursor-not-allowed inline-flex items-center justify-center gap-2">
                    {actionSubmitting ? (<><span className="inline-block w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />提交中…</>) : '确认'}
                  </button>
                </div>
              )}

              {actionMode === 'refund' && (
                <div className="p-4 space-y-4">
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">备注</label>
                    <textarea className="w-full border border-gray-300 rounded-lg p-2 outline-none h-24 resize-none"
                      placeholder="例如：缺货，顾客不要了"
                      value={actionData.reason ?? ''}
                      onChange={(e) => setActionData({ ...actionData, reason: e.target.value })}
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">凭证照片</label>
                    <label className="flex flex-col items-center justify-center w-full h-32 border-2 border-gray-300 border-dashed rounded-lg cursor-pointer hover:bg-gray-50">
                      {actionFile && actionFilePreview ? (
                        <img
                          src={actionFilePreview}
                          alt="退换货预览"
                          className="w-full h-full object-contain rounded-lg"
                        />
                      ) : (
                        <div className="flex flex-col items-center justify-center pt-5 pb-6">
                          <Camera className="w-8 h-8 text-gray-400 mb-2" />
                          <p className="text-xs text-gray-500">点击上传照片</p>
                        </div>
                      )}
                      <input type="file" className="hidden" accept="image/*" onChange={handleFileChange} />
                    </label>
                  </div>
                  <button onClick={handleActionSubmit} disabled={actionSubmitting} className="w-full bg-red-500 text-white py-3 rounded-lg font-medium shadow-md disabled:opacity-60 disabled:cursor-not-allowed inline-flex items-center justify-center gap-2">
                    {actionSubmitting ? (<><span className="inline-block w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />提交中…</>) : '确认退换货'}
                  </button>
                </div>
              )}

              {actionMode === 'toOrder' && (
                <div className="p-4 space-y-4">
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">备注</label>
                    <textarea className="w-full border border-gray-300 rounded-lg p-2 outline-none h-24 resize-none"
                      placeholder="填写调货说明"
                      value={actionData.note ?? ''}
                      onChange={(e) => setActionData({ ...actionData, note: e.target.value })}
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">图片</label>
                    <label className="flex flex-col items-center justify-center w-full h-32 border-2 border-gray-300 border-dashed rounded-lg cursor-pointer hover:bg-gray-50">
                      {actionFile && actionFilePreview ? (
                        <img
                          src={actionFilePreview}
                          alt="调货预览"
                          className="w-full h-full object-contain rounded-lg"
                        />
                      ) : (
                        <div className="flex flex-col items-center justify-center pt-5 pb-6">
                          <Camera className="w-8 h-8 text-gray-400 mb-2" />
                          <p className="text-xs text-gray-500">点击上传照片</p>
                        </div>
                      )}
                      <input type="file" className="hidden" accept="image/*" onChange={handleFileChange} />
                    </label>
                  </div>
                  <button onClick={handleActionSubmit} disabled={actionSubmitting} className="w-full bg-amber-500 text-white py-3 rounded-lg font-medium shadow-md disabled:opacity-60 disabled:cursor-not-allowed inline-flex items-center justify-center gap-2">
                    {actionSubmitting ? (<><span className="inline-block w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />提交中…</>) : '确认调货'}
                  </button>
                </div>
              )}

              {(['ship', 'exception', 'refund', 'toOrder'].includes(actionMode)) && (
                <div className="px-4 pb-0 -mt-2">
                  <label className="block text-xs font-bold text-gray-500 uppercase mb-1">售出微信号 (可修改)</label>
                  <select
                    className="w-full border border-gray-300 rounded-lg p-2 text-sm"
                    value={actionData.wechatAccountId || selectedOrder.wechatAccountId || ''}
                    onChange={e => setActionData({ ...actionData, wechatAccountId: e.target.value })}
                  >
                    <option value="">未指定</option>
                    {wechatAccounts.map(acc => (
                      <option key={acc.id} value={acc.id}>{acc.accountName} ({acc.wechatId}) - {acc.userId === selectedOrder.wechatAccount?.userId ? '当前' : '其他'}</option>
                    ))}
                  </select>
                  {selectedOrder.wechatAccount && (
                    <div className="mt-1 text-[10px] text-gray-400">
                      当前归属客服: {selectedOrder.wechatAccount.userId} (ID)
                    </div>
                  )}
                </div>
              )}

              {actionMode === 'edit' && (
                <div className="p-4 space-y-4">
                  <div className="grid grid-cols-2 gap-4">
                    <div className="col-span-2">
                      <label className="block text-sm font-medium text-gray-700 mb-1">顾客信息</label>
                      <textarea
                        className="mt-1 block w-full rounded-md border border-gray-300 shadow-sm focus:border-indigo-500 focus:ring-indigo-500 sm:text-sm p-2 resize-none h-24"
                        defaultValue={selectedOrder.customerName}
                        onChange={(e) =>
                          setActionData({
                            ...actionData,
                            customerName: e.target.value,
                          })
                        }
                      />
                    </div>
                    <div className="col-span-2">
                      <label className="block text-sm font-medium text-gray-700 mb-1">商品规格</label>
                      <textarea
                        className="mt-1 block w-full rounded-md border border-gray-300 shadow-sm focus:border-indigo-500 focus:ring-indigo-500 sm:text-sm p-2 resize-none h-20"
                        defaultValue={selectedOrder.productName}
                        onChange={(e) =>
                          setActionData({
                            ...actionData,
                            productName: e.target.value,
                          })
                        }
                        placeholder="请输入规格（如尺码、颜色等）"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1">价格</label>
                      <input
                        type="number"
                        className="mt-1 block w-full rounded-md border border-gray-300 shadow-sm focus:border-indigo-500 focus:ring-indigo-500 sm:text-sm p-2"
                        defaultValue={selectedOrder.price}
                        onChange={(e) =>
                          setActionData({
                            ...actionData,
                            price: Number(e.target.value),
                          })
                        }
                      />
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1">数量</label>
                      <input
                        type="number"
                        className="mt-1 block w-full rounded-md border border-gray-300 shadow-sm focus:border-indigo-500 focus:ring-indigo-500 sm:text-sm p-2"
                        defaultValue={selectedOrder.quantity}
                        onChange={(e) =>
                          setActionData({
                            ...actionData,
                            quantity: Number(e.target.value),
                          })
                        }
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-sm font-bold text-gray-700 mb-1">今日品牌</label>
                      <div className="relative">
                        <select
                          className="w-full appearance-none px-4 py-2.5 bg-gray-50 border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500 text-sm font-medium pr-10"
                          value={actionData.brand ?? selectedOrder.brand ?? ''}
                          onChange={(e) =>
                            setActionData({
                              ...actionData,
                              brand: e.target.value,
                            })
                          }
                        >
                          <option value="">选择品牌</option>
                          {(todayBrands || []).map((b) => (
                            <option key={b} value={b}>{b}</option>
                          ))}
                        </select>
                        <TagIcon className="absolute right-3 top-2.5 pointer-events-none text-gray-400" size={16} />
                      </div>
                    </div>
                    <div>
                      <label className="block text-sm font-bold text-gray-700 mb-1">货源类型</label>
                      <div className="relative">
                        <select
                          className="w-full appearance-none px-4 py-2.5 bg-gray-50 border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500 text-sm font-medium pr-10"
                          value={actionData.stockType ?? selectedOrder.stockType ?? ''}
                          onChange={(e) =>
                            setActionData({
                              ...actionData,
                              stockType: e.target.value,
                            })
                          }
                        >
                          <option value="">选择类型</option>
                          <option value={StockType.IN_STOCK}>现货</option>
                          <option value={StockType.TO_ORDER}>调货</option>
                          <option value={StockType.STOCK}>库存</option>
                        </select>
                        <Package className="absolute right-3 top-2.5 pointer-events-none text-gray-400" size={16} />
                      </div>
                    </div>
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">订单备注（选填）</label>
                    <textarea
                      className="mt-1 block w-full rounded-md border border-gray-300 shadow-sm focus:border-indigo-500 focus:ring-indigo-500 sm:text-sm p-2 resize-none h-20"
                      placeholder="填写订单备注，将在订单详情页展示"
                      value={(actionData.notes !== undefined ? actionData.notes : selectedOrder.notes) ?? ''}
                      onChange={(e) =>
                        setActionData({
                          ...actionData,
                          notes: e.target.value,
                        })
                      }
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-gray-500 uppercase mb-2">
                      已有截图
                    </label>
                    <div className="flex flex-wrap gap-2">
                      {(actionData.imageUrls || []).map((url: string, idx: number) => {
                        const urls = (actionData.imageUrls || []).map((u: string) => toImageSrc(u));
                        return (
                          <div
                            key={idx}
                            className="relative w-16 h-16 rounded overflow-hidden border border-gray-200 group cursor-pointer"
                            onClick={() => urls.length > 0 && setOverlayImages({ urls, index: idx })}
                          >
                            <img
                              src={toImageSrc(url)}
                              alt={`截图${idx + 1}`}
                              className="w-full h-full object-cover pointer-events-none"
                            />
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                e.preventDefault();
                                Modal.confirm({
                                  title: '确认删除',
                                  content: '确定要删除这张截图吗？',
                                  okText: '确定',
                                  cancelText: '取消',
                                  zIndex: 10001,
                                  onOk: () => {
                                    const list = (actionData.imageUrls || []) as string[];
                                    const next = list.filter((_, i) => i !== idx);
                                    setActionData({ ...actionData, imageUrls: next });
                                  },
                                });
                              }}
                              className="absolute top-0.5 right-0.5 bg-red-500 text-white rounded-full p-0.5 opacity-100 md:opacity-0 md:group-hover:opacity-100 transition-opacity z-10"
                              aria-label="删除该截图"
                            >
                              <X size={10} />
                            </button>
                          </div>
                        );
                      })}
                      {(actionData.imageUrls || []).length === 0 && (
                        <span className="text-xs text-gray-400">
                          暂无截图
                        </span>
                      )}
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-gray-500 uppercase mb-1">
                      新增截图
                    </label>
                    {editNewImages.length > 0 ? (
                      <div className="space-y-2">
                        <div className="flex gap-3 overflow-x-auto p-1 no-scrollbar snap-x">
                          {editNewImagesPreviewUrls.map((url, idx) => (
                            <div
                              key={idx}
                              className="relative flex-shrink-0 w-24 h-24 rounded-lg overflow-hidden border border-gray-200 shadow-sm bg-gray-50 snap-center group cursor-pointer"
                              onClick={() =>
                                editNewImagesPreviewUrls.length > 0 &&
                                setOverlayImages({ urls: editNewImagesPreviewUrls, index: idx })
                              }
                            >
                              <img
                                src={url}
                                alt={`新增${idx + 1}`}
                                className="w-full h-full object-cover pointer-events-none"
                              />
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  e.preventDefault();
                                  Modal.confirm({
                                    title: '确认删除',
                                    content: '确定要删除这张截图吗？',
                                    okText: '确定',
                                    cancelText: '取消',
                                    zIndex: 10001,
                                    onOk: () => {
                                      setEditNewImages((prev) => prev.filter((_, i) => i !== idx));
                                    },
                                  });
                                }}
                                className="absolute top-0.5 right-0.5 bg-red-500 text-white rounded-full p-0.5 opacity-100 md:opacity-0 md:group-hover:opacity-100 transition-opacity z-10"
                                aria-label="删除该图片"
                              >
                                <X size={10} />
                              </button>
                            </div>
                          ))}
                        </div>
                        <label
                          htmlFor="edit-new-images-more"
                          className="inline-flex items-center gap-1.5 text-[11px] text-indigo-600 hover:text-indigo-700 cursor-pointer"
                        >
                          <Camera size={14} />
                          添加更多图片
                        </label>
                        <input
                          id="edit-new-images-more"
                          type="file"
                          accept="image/*"
                          multiple
                          className="hidden"
                          onChange={(e) => {
                            if (e.target.files && e.target.files.length > 0) {
                              const list = Array.from(e.target.files);
                              setEditNewImages((prev) => (prev.length ? [...prev, ...list] : list));
                            }
                            e.target.value = '';
                          }}
                        />
                      </div>
                    ) : (
                      <label
                        htmlFor="edit-new-images"
                        className="flex flex-col items-center justify-center w-full h-24 border-2 border-dashed border-gray-300 rounded-lg cursor-pointer hover:bg-gray-50"
                      >
                        <Camera className="w-6 h-6 text-gray-400 mb-1" />
                        <span className="text-[11px] text-gray-400">
                          点击选择要新增的截图（可多选）
                        </span>
                        <input
                          id="edit-new-images"
                          type="file"
                          accept="image/*"
                          multiple
                          className="hidden"
                          onChange={(e) => {
                            if (e.target.files && e.target.files.length > 0) {
                              setEditNewImages(Array.from(e.target.files));
                            }
                            e.target.value = '';
                          }}
                        />
                      </label>
                    )}
                  </div>

                  <button
                    onClick={handleActionSubmit}
                    disabled={actionSubmitting}
                    className="w-full bg-blue-600 text-white py-3 rounded-lg font-medium shadow-md disabled:opacity-60 disabled:cursor-not-allowed inline-flex items-center justify-center gap-2"
                  >
                    {actionSubmitting ? (<><span className="inline-block w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />保存中…</>) : '保存修改'}
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>,
        document.body
      )}

      {quickSettleModal.open && createPortal(
        <div className="fixed inset-0 z-[10002] flex items-end md:items-center justify-center p-0 md:p-4">
          <div className="absolute inset-0 bg-black/60" onClick={() => setQuickSettleModal(prev => ({ ...prev, open: false }))} />
          <div className="relative z-10 bg-white w-full md:max-w-sm md:rounded-2xl rounded-t-3xl shadow-2xl p-5 animate-[bottom-sheet-slide-up_0.25s_ease-out] md:animate-[fade-in_0.2s_ease-out]">
            <div className="mb-4">
              <h3 className="text-lg font-bold text-gray-900">填写成本</h3>
              <p className="text-sm text-gray-500">结账前请确认成本和运费</p>
            </div>
            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">成本价</label>
                <input
                  type="number"
                  step="0.01"
                  className="w-full border border-gray-300 rounded-lg p-2.5 text-base focus:ring-2 focus:ring-indigo-500 outline-none"
                  placeholder="0.00"
                  value={quickSettleModal.costPrice}
                  onChange={e => setQuickSettleModal(prev => ({ ...prev, costPrice: e.target.value }))}
                  autoFocus
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">运费</label>
                <input
                  type="number"
                  step="0.01"
                  className="w-full border border-gray-300 rounded-lg p-2.5 text-base focus:ring-2 focus:ring-indigo-500 outline-none"
                  placeholder="0.00"
                  value={quickSettleModal.shippingCost}
                  onChange={e => setQuickSettleModal(prev => ({ ...prev, shippingCost: e.target.value }))}
                />
              </div>
              <div className="pt-2 flex gap-3">
                <button
                  onClick={() => setQuickSettleModal(prev => ({ ...prev, open: false }))}
                  className="flex-1 py-3 text-gray-600 font-medium bg-gray-100 rounded-xl"
                >
                  取消
                </button>
                <button
                  onClick={submitQuickSettle}
                  className="flex-1 py-3 text-white font-bold bg-indigo-600 rounded-xl shadow-md active:scale-95 transition-transform"
                >
                  确认结账
                </button>
              </div>
            </div>
          </div>
        </div>,
        document.body
      )}

      {confirmReverseModal.open && confirmReverseModal.order && createPortal(
        <div className="fixed inset-0 z-[10002] flex items-end md:items-center justify-center p-0 md:p-4">
          <div
            className="absolute inset-0 bg-black/60"
            onClick={() => setConfirmReverseModal(prev => ({ ...prev, open: false, order: null }))}
          />
          <div className="relative z-10 bg-white w-full md:max-w-md md:rounded-2xl rounded-t-3xl shadow-2xl max-h-[85vh] flex flex-col animate-[bottom-sheet-slide-up_0.25s_ease-out] md:animate-[fade-in_0.2s_ease-out]">
            <div className="px-5 pt-5 pb-3 border-b border-gray-100">
              <h3 className="text-lg font-bold text-gray-900">确认取消结账？</h3>
              <p className="text-sm text-gray-500 mt-1">取消后将变更为未结账状态。</p>
            </div>
            <div className="p-4 border-t border-gray-100 flex gap-3">
              <button
                type="button"
                onClick={() => setConfirmReverseModal(prev => ({ ...prev, open: false, order: null }))}
                className="flex-1 py-3 text-gray-600 font-medium bg-gray-100 rounded-xl"
              >
                点错了
              </button>
              <button
                type="button"
                onClick={() => {
                  if (!canSettle) return;
                  const { orderId } = confirmReverseModal;
                  onSettleOrder?.(orderId, { settled: false })
                    .then(() => {
                      setConfirmReverseModal(prev => ({ ...prev, open: false, order: null }));
                      onRefresh?.();
                      toggleOrderRead(orderId);
                      orderApi.getStats().then(setOrderStats).catch(() => { });
                    })
                    .catch((e: any) => alert(e?.message || '操作失败'));
                }}
                className="flex-1 py-3 text-white font-medium bg-amber-600 hover:bg-amber-700 rounded-xl"
              >
                确认取消
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}

      {pickupSettleModal.open && pickupSettleModal.order && createPortal(
        <div className="fixed inset-0 z-[10002] flex items-end md:items-center justify-center p-0 md:p-4">
          <div
            className="absolute inset-0 bg-black/60"
            onClick={() => {
              setPickupSettleModal({ open: false, order: null, nextPickupSettled: false });
              setPickupSettleNoteDraft('');
            }}
          />
          <div className="relative z-10 bg-white w-full md:max-w-md md:rounded-2xl rounded-t-3xl shadow-2xl max-h-[85vh] flex flex-col animate-[bottom-sheet-slide-up_0.25s_ease-out] md:animate-[fade-in_0.2s_ease-out]">
            <div className="px-5 pt-5 pb-3 border-b border-gray-100">
              <h3 className="text-lg font-bold text-gray-900">
                {pickupSettleModal.nextPickupSettled ? '确认标记拿货已结？' : '确认标记拿货未结？'}
              </h3>
              <p className="text-sm text-gray-500 mt-1">可填写备注原因（选填）。</p>
            </div>
            <div className="p-4 space-y-3">
              <label className="block text-sm font-medium text-gray-700">备注原因</label>
              <textarea
                rows={3}
                className="w-full border border-gray-300 rounded-lg p-2 text-sm resize-none"
                placeholder="选填"
                value={pickupSettleNoteDraft}
                onChange={(e) => setPickupSettleNoteDraft(e.target.value)}
              />
            </div>
            <div className="p-4 border-t border-gray-100 flex gap-3">
              <button
                type="button"
                onClick={() => {
                  setPickupSettleModal({ open: false, order: null, nextPickupSettled: false });
                  setPickupSettleNoteDraft('');
                }}
                className="flex-1 py-3 text-gray-600 font-medium bg-gray-100 rounded-xl"
              >
                取消
              </button>
              <button
                type="button"
                onClick={submitPickupSettleModal}
                className="flex-1 py-3 text-white font-medium bg-indigo-600 hover:bg-indigo-700 rounded-xl"
              >
                确定
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}

      {sameCustomerModalOpen && createPortal(
        <div className="fixed inset-0 z-[10002] flex items-end md:items-center justify-center p-0 md:p-4">
          <div
            className="absolute inset-0 bg-black/60"
            onClick={() => {
              setSameCustomerModalOpen(false);
              sameCustomerOrderList.length > 0 && setSameCustomerOrderList([]);
              pendingShipCallbackRef.current = null;
            }}
          />
          <div className="relative z-10 bg-white w-full md:max-w-md md:rounded-2xl rounded-t-3xl shadow-2xl max-h-[85vh] flex flex-col animate-[bottom-sheet-slide-up_0.25s_ease-out] md:animate-[fade-in_0.2s_ease-out]">
            <div className="px-5 pt-5 pb-3 border-b border-gray-100">
              <h3 className="text-lg font-bold text-gray-900">该客户有相同订单，需要一起发货吗？</h3>
              <p className="text-sm text-gray-500 mt-1">以下为同一收货人/手机号的待发货订单，可一并处理。</p>
            </div>
            <div className="overflow-y-auto flex-1 p-4 space-y-3">
              {sameCustomerOrderList.map((order) => (
                <div
                  key={order.id}
                  className="flex gap-3 p-3 rounded-xl bg-gray-50 border border-gray-100 items-stretch"
                >
                  <div className="w-14 h-14 flex-shrink-0 rounded-lg bg-gray-200 overflow-hidden">
                    {getOrderImages(order).length > 0 ? (
                      <img src={getOrderImages(order)[0]} alt="" className="w-full h-full object-cover" />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center text-gray-400">
                        <FileText size={20} />
                      </div>
                    )}
                  </div>
                  <div className="min-w-0 flex-1 h-14 flex flex-col justify-between overflow-hidden">
                    <div className="font-mono text-xs text-gray-500 truncate">{order.orderNo || order.id.slice(0, 8)}</div>
                    <div className="text-sm font-medium text-gray-900 min-w-0 overflow-hidden">
                      <div className="animate-marquee min-w-max">
                        <span>{order.customerName}</span>
                        <span className="pl-6" aria-hidden="true">{order.customerName}</span>
                      </div>
                    </div>
                    <div className="text-xs text-gray-600 truncate">{order.productName || order.brand || '—'}</div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-xs text-[#FF5000] font-semibold">¥{order.price?.toFixed(2)} ×{order.quantity}</span>
                      {canViewCost && order.costPrice != null && <span className="text-[11px] font-medium text-red-600">成本 ¥{order.costPrice.toFixed(2)}</span>}
                      <span className={`inline-flex items-center gap-1 text-[11px] font-semibold ${order.settled ? 'text-emerald-600' : 'text-amber-600'}`}>
                        {order.settled ? <CheckCircle size={12} className="flex-shrink-0" /> : <AlertCircle size={12} className="flex-shrink-0" />}
                        {order.settled ? '已结账' : '未结账'}
                      </span>
                      <span className={`inline-flex items-center gap-1 text-[11px] font-semibold ${order.pickupSettled ? 'text-emerald-600' : 'text-amber-600'}`}>
                        {order.pickupSettled ? '拿货已结' : '拿货未结'}
                      </span>
                    </div>
                  </div>
                </div>
              ))}
            </div>
            <div className="p-4 border-t border-gray-100">
              <button
                type="button"
                onClick={() => {
                  setSameCustomerModalOpen(false);
                  setSameCustomerOrderList([]);
                  const fn = pendingShipCallbackRef.current;
                  pendingShipCallbackRef.current = null;
                  fn?.();
                }}
                className="w-full py-3 rounded-xl bg-indigo-600 text-white font-medium shadow-md hover:bg-indigo-700 active:bg-indigo-800"
              >
                继续
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}

      {showCopyToast && (
        <div className="fixed bottom-24 left-1/2 -translate-x-1/2 z-[10003] px-4 py-2 rounded-lg bg-gray-900/90 text-white text-sm shadow-lg animate-[fade-in_0.2s_ease-out]">
          复制成功
        </div>
      )}
    </div>
  );
};