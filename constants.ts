import { Role, OrderStatus, Order, User, FinanceStat } from './types';
import { 
  LayoutDashboard, 
  ShoppingCart, 
  Upload, 
  Package, 
  RotateCcw,
  Calculator, 
  Users, 
  MessageCircle, 
  Shield, 
} from 'lucide-react';

export const MOCK_USER_ADMIN: User = {
  id: 'u1',
  name: '管理员',
  role: Role.ADMIN,
  avatar: '', // Empty to test default char avatar
  phone: '13800138000',
  commissionRate: 0
};

export const MOCK_USER_CS: User = {
  id: 'u2',
  name: '客服 Bob',
  role: Role.CS,
  avatar: '',
  phone: '13900139000',
  commissionRate: 5
};

export const MOCK_ORDERS: Order[] = [
  {
    id: 'ORD-001',
    orderNo: 'ORD-20231025001',
    customerName: '张三',
    wechatId: 'wx_zhang',
    productName: '奢侈品手袋 X',
    price: 1200,
    quantity: 1,
    status: OrderStatus.PENDING_CHECK,
    createdAt: '2023-10-25T10:30:00Z',
    // Removed external image URL
  },
  {
    id: 'ORD-002',
    orderNo: 'ORD-20231024001',
    customerName: '李四',
    wechatId: 'wx_li',
    productName: '维生素 C 补充剂',
    price: 30,
    quantity: 5,
    status: OrderStatus.READY_TO_SHIP,
    createdAt: '2023-10-24T14:15:00Z',
  },
  {
    id: 'ORD-003',
    orderNo: 'ORD-20231023001',
    customerName: '王五',
    wechatId: 'wx_wang',
    productName: '运动鞋 Pro Max',
    price: 250,
    quantity: 1,
    status: OrderStatus.SHIPPED,
    createdAt: '2023-10-23T09:00:00Z',
  },
  {
    id: 'ORD-004',
    orderNo: 'ORD-20231025002',
    customerName: '赵六',
    wechatId: 'wx_zhao',
    productName: '婴儿配方奶粉 1段',
    price: 45,
    quantity: 6,
    status: OrderStatus.PENDING_PAYMENT,
    createdAt: '2023-10-25T16:20:00Z',
  }
];

export const MOCK_FINANCE_DATA: FinanceStat[] = [
  { date: '周一', revenue: 4000, profit: 800, orders: 12 },
  { date: '周二', revenue: 3000, profit: 600, orders: 8 },
  { date: '周三', revenue: 2000, profit: 400, orders: 5 },
  { date: '周四', revenue: 2780, profit: 550, orders: 9 },
  { date: '周五', revenue: 1890, profit: 300, orders: 6 },
  { date: '周六', revenue: 2390, profit: 450, orders: 10 },
  { date: '周日', revenue: 3490, profit: 700, orders: 11 },
];

/** 导航项：permission 单权限；permissionAny 满足其一即显示 */
export const NAV_ITEMS = [
  { label: '仪表盘', path: '/', icon: LayoutDashboard, permission: 'dashboard:view' },
  { label: '订单列表', path: '/orders', icon: ShoppingCart, permission: 'order:view' },
  { label: '上传订单', path: '/upload', icon: Upload, permission: 'order:add' },
  { label: '发货管理', path: '/delivery', icon: Package, permission: 'order:ship' },
  { label: '退货/换货', path: '/returns', icon: RotateCcw, permission: 'order:view' },
  { label: '财务核算', path: '/finance', icon: Calculator, permission: 'finance:view' },
  { label: '用户管理', path: '/users', icon: Users, permission: 'user:view' },
  { label: '微信号管理', path: '/wechat-admin', icon: MessageCircle, permissionAny: ['wechat:view-own', 'wechat:view-all'] },
  { label: '角色权限', path: '/role-management', icon: Shield, permission: 'role:view' },
];

/** sessionStorage：切后台/刷新后恢复订单列表已加载页数 */
export const ORDER_LIST_RESTORE_KEY = 'orderListRestoreV1';
/** sessionStorage 滚动：`${ORDER_LIST_SCROLL_KEY_PREFIX}:${'all'|'delivery'}` */
export const ORDER_LIST_SCROLL_KEY_PREFIX = 'orderListScrollV1';

export type OrderListRestoreV1 = {
  v: number;
  orderPage: number;
  startDate?: string;
  endDate?: string;
  wechat?: string;
  brand?: string;
};

export function orderListFilterFingerprint(params: {
  startDate?: string;
  endDate?: string;
  wechat?: string;
  brand?: string;
}): string {
  return JSON.stringify({
    sd: params.startDate ?? '',
    ed: params.endDate ?? '',
    w: params.wechat ?? '',
    b: params.brand ?? '',
  });
}