export enum Role {
  ADMIN = 'ADMIN',
  CS = 'CS', // Customer Service
  SHIPPER = 'SHIPPER'
}

export enum OrderStatus {
  PENDING_SHIP = 'PENDING_SHIP',           // 待发货
  SHIPPED = 'SHIPPED',                      // 已发货
  PENDING_EXCEPTION = 'PENDING_EXCEPTION',  // 待处理异常
  RETURN_EXCHANGE = 'RETURN_EXCHANGE',      // 退货/换货中
  COMPLETED = 'COMPLETED'                   // 已完成
}

export enum StockType {
  IN_STOCK = 'IN_STOCK',    // 现货
  TO_ORDER = 'TO_ORDER',    // 调货
  STOCK = 'STOCK',          // 库存
}

export interface User {
  id: string;
  username?: string;
  name: string;
  role: Role;
  avatar: string;
  phone?: string;
  commissionRate?: number; // Added: Commission percentage
}

export interface Order {
  id: string;
  orderNo?: string;
  customerName: string;
  productName: string; // 商品规格（与品牌一起：名称为今日品牌，规格为本字段）
  price: number;
  quantity: number;
  status: OrderStatus;
  createdAt: string; // ISO Date string
  updatedAt?: string;
  notes?: string;
  imageUrl?: string;
  // 多图（与后端 OrderImage 对应）
  images?: {
    id: string;
    url: string;
    sortOrder: number;
  }[];

  // New fields for mobile operations
  trackingNumber?: string;
  trackingImage?: string;
  paymentImage?: string;
  paymentNote?: string;
  refundReason?: string;
  refundImage?: string;
  exceptionNote?: string;
  exceptionImage?: string;
  exceptionType?: string;   // SHIP_TIMEOUT | OTHER
  exceptionOverdueMinutes?: number; // 仅当 exceptionType 为 SHIP_TIMEOUT 时有值，表示已超时分钟数
  toOrderNote?: string;
  toOrderImage?: string;
  costPrice?: number;
  shippingCost?: number;
  stockType?: StockType; // 货源类型：现货/调货/库存
  brand?: string; // 今日品牌（名称）
  wechatAccountId?: string; // 关联的微信账号ID
  wechatAccount?: WeChatAccount; // 关联的微信账号信息
  createdBy?: { id: string; name: string; }; // 创建者信息
  /** 发货/快递凭证修改次数（最多 3 次，管理员可清零） */
  shippingModifyCount?: number;
  /** 订单详情接口返回：发货/凭证修改记录列表 */
  shippingModifyLogs?: ShippingModifyLogItem[];
  /** 是否已结账 */
  settled?: boolean;
  settledAt?: string | null;
  settledNote?: string | null;
  /** 拿货是否已结 */
  pickupSettled?: boolean;
  pickupSettledAt?: string | null;
  pickupSettledNote?: string | null;
}

/** 订单详情中的发货/凭证修改记录（含操作人、时间、单号、凭证图） */
export interface ShippingModifyLogItem {
  id: string;
  action: string;
  oldTrackingNumber?: string | null;
  newTrackingNumber?: string | null;
  oldTrackingImage?: string | null;
  newTrackingImage?: string | null;
  modifyCountAfter: number;
  createdAt: string;
  user?: { id: string; name: string } | null;
}

export interface WeChatAccount {
  id: string;
  userId: string;
  wechatId: string;
  accountName: string; // 微信一号、微信二号等
  accountNumber: number; // 1, 2, 3...
  createdAt: string;
  updatedAt?: string;
  ownerName?: string; // 绑定的客服名称
  user?: {
    name: string;
    username: string;
  };
}

export interface NavItem {
  label: string;
  path: string;
  icon: any; // Lucide icon component
  roles: Role[];
}

export interface FinanceStat {
  date: string;
  revenue: number;
  profit: number;
  orders: number;
}