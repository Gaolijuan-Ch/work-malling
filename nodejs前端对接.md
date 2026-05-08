# 代购管理系统 Node.js 前端对接文档 v1.0

**基础 URL:** `http://localhost:3000/api/v1` (开发环境)
**文档维护:** 后端开发组
**最后更新:** 2023-10-26

---

## 一、通用基础规范

### 1. 通用响应格式
所有接口均返回统一的 JSON 结构：

```json
// 成功响应
{
  "code": 200,
  "success": true,
  "message": "操作成功",
  "data": { ... } // 具体业务数据
}

// 失败响应
{
  "code": 400, // 见错误码表
  "success": false,
  "message": "参数校验失败：wechatId 不能为空",
  "data": null
}
```

### 2. 全局错误码表
| Code | 说明 | 前端处理逻辑 |
| :--- | :--- | :--- |
| 200 | 成功 | 正常渲染数据 |
| 400 | 请求参数错误 | 弹出 Toast 提示错误信息 |
| 401 | 未授权/Token失效 | 跳转登录页，清空本地 Token |
| 403 | 权限不足 | 跳转 403 页面或提示“无权操作” |
| 404 | 资源不存在 | 提示资源未找到 |
| 500 | 服务器内部错误 | 提示“服务器繁忙，请稍后再试” |

### 3. 请求头规范 (Headers)
*   **Content-Type**:
    *   `application/json`: 默认格式，用于提交普通数据。
    *   `multipart/form-data`: 用于文件上传接口 (如图片上传)。
*   **Authorization**: `Bearer <token>`
    *   除登录、注册、忘记密码外的接口，必须携带有效 Token。

### 4. 分页通用规则
**请求参数 (Query)**:
*   `page`: 当前页码，从 1 开始 (默认 1)。
*   `limit`: 每页条数 (默认 20，最大 100)。

**响应结构**:
```json
{
  "code": 200,
  "data": {
    "list": [ ... ], // 数据列表
    "pagination": {
      "total": 100,    // 总条数
      "page": 1,       // 当前页
      "limit": 20,     // 每页条数
      "pages": 5       // 总页数
    }
  }
}
```

---

## 二、认证模块

### 2.1 用户登录
*   **POST** `/auth/login`
*   **Body**: `{ "username": "admin", "password": "md5_hash_string" }`
*   **Response**: 返回 Token 及用户信息。

### 2.2 用户退出
*   **POST** `/auth/logout`
*   **Header**: `Authorization`
*   **Desc**: 后端注销 Token，前端需同时清空本地存储。

### 2.3 刷新 Token
*   **POST** `/auth/refresh-token`
*   **Body**: `{ "refreshToken": "..." }`
*   **Desc**: 当 AccessToken 过期但 RefreshToken 有效时调用，换取新 Token。

### 2.4 重置密码
*   **POST** `/auth/reset-password`
*   **Body**: `{ "phone": "...", "code": "...", "newPassword": "..." }`

---

## 三、权限管理模块 (RBAC)

### 3.1 角色管理 (仅超级管理员)
*   **GET** `/roles`: 获取角色列表 (ID, 名称, 权限集合)。
*   **POST** `/roles`: 新增角色 `{ "roleName": "客服经理", "permissions": ["order:view", "order:edit"], "desc": "..." }`。
*   **PUT** `/roles/:id`: 修改角色权限。
*   **DELETE** `/roles/:id`: 删除角色 (系统默认角色不可删)。

### 3.2 权限点管理
*   **GET** `/permissions`: 获取系统所有权限点树。
    *   格式示例: `[{ "code": "order", "name": "订单模块", "children": [{ "code": "order:add", "name": "新增" }] }]`

### 3.3 我的权限
*   **GET** `/user/my-permissions`
*   **Response**: `["order:view", "order:add", "finance:view"]`
*   **Desc**: 前端用于控制菜单显示和按钮隐藏。

### 3.4 权限编码规范
*   格式: `module:action`
*   示例:
    *   `order:view` (查看订单)
    *   `order:edit` (编辑订单)
    *   `order:delete` (删除订单)
    *   `finance:export` (导出报表)

---

## 四、用户管理模块

### 4.1 获取个人信息
*   **GET** `/user/profile`

### 4.2 管理员管理用户
*   **GET** `/users`: 用户列表 (支持按角色筛选)。
*   **POST** `/users`: 新增用户 (分配初始角色)。
*   **PUT** `/users/:id/roles`: 分配角色 `{ "roleIds": ["role_cs_001"] }`。
*   **PUT** `/users/:id/status`: 禁用/启用用户。

### 4.3 修改密码
*   **PUT** `/user/change-password`
*   **Body**: `{ "oldPassword": "...", "newPassword": "..." }`

### 4.4 头像上传
*   **POST** `/upload/avatar`
*   **Type**: `multipart/form-data`
*   **FileLimit**: < 2MB, jpg/png
*   **Response**: `{ "url": "/uploads/avatar/xxx.png" }`

---

## 五、订单管理模块

### 5.1 订单列表
*   **GET** `/orders`
*   **Query**: `page`, `limit`, `status`, `keyword` (搜微信号/姓名/商品)

### 5.2 订单详情
*   **GET** `/orders/:id`
*   **Response**: 返回订单完整信息，包括操作日志。

### 5.3 上传/创建订单
*   **POST** `/orders`
*   **Type**: `multipart/form-data`
*   **Fields**: `image` (必填), `wechatId`, `customerName`, `productName`, `price` (精度2位小数), `quantity` (最小1)。

### 5.4 订单状态枚举
| Enum Key | 中文说明 | 说明 |
| :--- | :--- | :--- |
| `PENDING_CHECK` | 待核对 | 刚上传，未确认信息 |
| `PENDING_PAYMENT` | 待付款 | 信息核对无误，等待顾客付款 |
| `PAID` | 已付款 | 顾客已付款，上传了支付凭证 |
| `READY_TO_SHIP` | 待发货 | 确认到账，等待发货 |
| `SHIPPED` | 已发货 | 已填写运单号 |
| `COMPLETED` | 已完成 | 交易结束 |
| `REFUNDED` | 已退款 | 发生退款 |
| `CANCELLED` | 已取消 | 订单废弃 |

### 5.5 更新订单状态/信息
*   **PUT** `/orders/:id`
*   **Body**:
    *   普通更新: `{ "customerName": "..." }`
    *   发货: `{ "status": "SHIPPED", "trackingNumber": "SF123...", "trackingImage": "file..." }`
    *   退款: `{ "status": "REFUNDED", "reason": "缺货", "refundImage": "file..." }`

### 5.6 批量操作
*   **POST** `/orders/batch`
*   **Body**: `{ "ids": ["id1", "id2"], "action": "delete" | "update_status", "payload": { "status": "PAID" } }`

### 5.7 订单导出
*   **GET** `/orders/export`
*   **Response**: `application/vnd.ms-excel` (文件流下载)

### 5.8 成本录入 (用于计算利润)
*   **PUT** `/orders/:id/cost`
*   **Body**: `{ "costPrice": 500, "shippingCost": 20 }`

---

## 六、财务管理模块

### 6.1 财务统计概览
*   **GET** `/finance/stats`
*   **Query**: `startDate`, `endDate`
*   **Response**:
    ```json
    {
      "totalRevenue": 10000,
      "totalCost": 8000,
      "totalProfit": 2000, // profit = revenue - cost - shipping
      "chartData": [ ... ]
    }
    ```

### 6.2 财务明细记录
*   **GET** `/finance/records`
*   **Query**: `type` (收入/支出), `dateRange`

---

## 七、缺失业务模块补充

### 7.1 商品模块 (Products)
*   **GET** `/products`: 商品列表。
*   **POST** `/products`: 新增商品 (名称, 默认价格, 默认成本, 库存)。
*   **GET** `/products/categories`: 商品分类管理。
*   **PUT** `/products/:id/stock`: 更新库存。

### 7.2 客户模块 (Customers)
*   **GET** `/customers`: 客户列表 (关联微信号)。
*   **GET** `/customers/:id/orders`: 查看某客户历史订单。

### 7.3 物流模块 (Logistics)
*   **GET** `/logistics/companies`: 常用快递公司列表。
*   **GET** `/logistics/tracking/:number`: 查询物流轨迹 (对接第三方API)。

### 7.4 通知模块 (Notifications)
*   **GET** `/notifications`: 获取未读消息。
*   **PUT** `/notifications/:id/read`: 标记已读。

---

## 八、前端对接核心规则 (Frontend Rules)

### 1. Token 全链路校验
*   **存储**: 登录成功后，将 `token` 存入 `localStorage` 或 `Cookie`。
*   **请求拦截**: Axios 拦截器中统一添加 Header: `config.headers.Authorization = 'Bearer ' + token`。
*   **响应拦截 (401处理)**:
    ```javascript
    axios.interceptors.response.use(response => response, error => {
      if (error.response.status === 401) {
        // Token 失效
        localStorage.removeItem('token');
        window.location.href = '/login?redirect=' + encodeURIComponent(window.location.href);
      }
      return Promise.reject(error);
    });
    ```
*   **Token 自动刷新**: (可选) 在 Token 过期前 5 分钟，前端静默调用 `/auth/refresh-token`。

### 2. 页面与按钮级权限控制
*   **路由守卫 (Router Guard)**:
    *   配置路由元信息 `meta: { permission: 'order:view' }`。
    *   在 `beforeEach` 中校验 `userPermissions.includes(to.meta.permission)`。
    *   无权限则重定向至 403 页面。
*   **按钮显隐 (Directive)**:
    *   封装 Vue 指令 `v-permission="'order:delete'"`。
    *   如果用户权限列表中不包含该编码，则 `el.parentNode.removeChild(el)` 移除按钮 DOM。

### 3. 环境区分
*   开发环境: `http://localhost:3000/api/v1`
*   生产环境: `https://api.yourdomain.com/api/v1`
*   请在 `.env` 文件中配置 `VITE_API_BASE_URL`。

