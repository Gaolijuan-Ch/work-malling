import { Order, OrderStatus, StockType } from '../types';

/** 订单卡片/详情主标题展示用：仅显示名称（今日品牌），规格单独一行展示 */
export function getProductDisplayName(order: Order): string {
  return (order.brand || '').trim() || '未选品牌';
}

/**
 * 订单状态中文映射
 */
export const OrderStatusText: Record<OrderStatus, string> = {
  [OrderStatus.PENDING_SHIP]: '待发货',
  [OrderStatus.SHIPPED]: '已发货',
  [OrderStatus.PENDING_EXCEPTION]: '待处理异常',
  [OrderStatus.RETURN_EXCHANGE]: '退货/换货中',
  [OrderStatus.COMPLETED]: '已完成',
};

/**
 * 获取订单状态中文
 */
export function getOrderStatusText(status: OrderStatus): string {
  return OrderStatusText[status] || status;
}

/**
 * 订单卡片/列表用：已发货时显示「已发货」或「已发货 修改x次」，其他状态同 getOrderStatusText / getExceptionDisplayText
 */
export function getOrderStatusDisplayText(order: { status: OrderStatus; shippingModifyCount?: number; exceptionType?: string; exceptionOverdueMinutes?: number }): string {
  if (order.status === OrderStatus.SHIPPED) {
    const n = order.shippingModifyCount ?? 0;
    return n === 0 ? '已发货' : `已发货 修改${n}次`;
  }
  if (order.status === OrderStatus.PENDING_EXCEPTION && getExceptionDisplayText(order)) {
    return getExceptionDisplayText(order);
  }
  return getOrderStatusText(order.status);
}

/** 异常类型中文 */
export const ExceptionTypeText: Record<string, string> = {
  SHIP_TIMEOUT: '发货超时',
  OTHER: '其他异常',
};

/**
 * 待处理异常时的展示文案：仅两种——发货超时显示「发货超时x分钟」或超过60分钟为「发货超时N小时」，否则「待处理异常」
 */
export function getExceptionDisplayText(order: { status: string; exceptionType?: string; exceptionOverdueMinutes?: number }): string {
  if (order.status !== 'PENDING_EXCEPTION') return '';
  if (order.exceptionType === 'SHIP_TIMEOUT' && typeof order.exceptionOverdueMinutes === 'number') {
    const m = order.exceptionOverdueMinutes;
    if (m >= 60) {
      const h = m / 60;
      const hStr = h % 1 === 0 ? String(Math.round(h)) : h.toFixed(1);
      return `发货超时${hStr}小时`;
    }
    return `发货超时${m}分钟`;
  }
  return '待处理异常';
}

/**
 * 现货/调货中文映射
 */
export const StockTypeText: Record<StockType, string> = {
  [StockType.IN_STOCK]: '现货',
  [StockType.TO_ORDER]: '调货',
  [StockType.STOCK]: '库存',
};

/**
 * 获取现货/调货中文
 */
export function getStockTypeText(stockType?: StockType): string {
  return stockType ? StockTypeText[stockType] : '';
}
