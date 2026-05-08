/**
 * API 客户端示例
 * 用于对接后端 API
 * 
 * 使用说明：
 * 1. 安装 axios: npm install axios
 * 2. 在需要的地方导入并使用
 * 3. 根据实际需求调整接口调用
 */

// import axios from 'axios';

// API 基础 URL
const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || 'http://localhost:3001/api/v1';

// 创建 axios 实例
// const apiClient = axios.create({
//   baseURL: API_BASE_URL,
//   timeout: 10000,
//   headers: {
//     'Content-Type': 'application/json'
//   }
// });

// // 请求拦截器 - 添加 Token
// apiClient.interceptors.request.use(
//   (config) => {
//     const token = localStorage.getItem('token');
//     if (token) {
//       config.headers.Authorization = `Bearer ${token}`;
//     }
//     return config;
//   },
//   (error) => {
//     return Promise.reject(error);
//   }
// );

// // 响应拦截器 - 处理错误
// apiClient.interceptors.response.use(
//   (response) => {
//     const { code, success, message, data } = response.data;
//     if (code === 200 && success) {
//       return data;
//     } else {
//       return Promise.reject(new Error(message || '请求失败'));
//     }
//   },
//   (error) => {
//     if (error.response) {
//       const { status, data } = error.response;
//       if (status === 401) {
//         // Token 失效，跳转登录页
//         localStorage.removeItem('token');
//         localStorage.removeItem('user');
//         window.location.href = '/#/login?redirect=' + encodeURIComponent(window.location.href);
//       } else if (status === 403) {
//         // 权限不足
//         console.error('权限不足');
//       } else if (status === 404) {
//         // 资源不存在
//         console.error('资源不存在');
//       } else if (status === 500) {
//         // 服务器错误
//         console.error('服务器错误');
//       }
//       return Promise.reject(new Error(data?.message || '请求失败'));
//     }
//     return Promise.reject(error);
//   }
// );

// // 认证相关 API
// export const authAPI = {
//   // 登录
//   login: (username: string, password: string) => {
//     // 前端需要对密码进行 MD5 加密
//     // 可以使用 crypto-js: npm install crypto-js
//     // import CryptoJS from 'crypto-js';
//     // const md5Password = CryptoJS.MD5(password).toString();
//     return apiClient.post('/auth/login', { username, password });
//   },
//   
//   // 退出
//   logout: () => {
//     return apiClient.post('/auth/logout');
//   },
//   
//   // 刷新 Token
//   refreshToken: (refreshToken: string) => {
//     return apiClient.post('/auth/refresh-token', { refreshToken });
//   }
// };

// // 用户相关 API
// export const userAPI = {
//   // 获取个人信息
//   getProfile: () => {
//     return apiClient.get('/user/profile');
//   },
//   
//   // 更新个人信息
//   updateProfile: (data: { name?: string; phone?: string; avatar?: string }) => {
//     return apiClient.put('/user/profile', data);
//   },
//   
//   // 修改密码
//   changePassword: (oldPassword: string, newPassword: string) => {
//     return apiClient.put('/user/change-password', { oldPassword, newPassword });
//   },
//   
//   // 获取我的权限
//   getMyPermissions: () => {
//     return apiClient.get('/user/my-permissions');
//   },
//   
//   // 获取用户列表（管理员）
//   getUsers: (params?: { page?: number; limit?: number; role?: string; keyword?: string }) => {
//     return apiClient.get('/users', { params });
//   },
//   
//   // 创建用户（管理员）
//   createUser: (data: { username: string; password: string; name: string; phone?: string; role?: string; commissionRate?: number }) => {
//     return apiClient.post('/users', data);
//   },
//   
//   // 更新用户（管理员）
//   updateUser: (id: string, data: { name?: string; phone?: string; role?: string; commissionRate?: number; status?: string }) => {
//     return apiClient.put(`/users/${id}`, data);
//   },
//   
//   // 删除用户（管理员）
//   deleteUser: (id: string) => {
//     return apiClient.delete(`/users/${id}`);
//   },
//   
//   // 上传头像
//   uploadAvatar: (file: File) => {
//     const formData = new FormData();
//     formData.append('avatar', file);
//     return apiClient.post('/user/upload/avatar', formData, {
//       headers: {
//         'Content-Type': 'multipart/form-data'
//       }
//     });
//   }
// };

// // 订单相关 API
// export const orderAPI = {
//   // 获取订单列表
//   getOrders: (params?: { page?: number; limit?: number; status?: string; keyword?: string; startDate?: string; endDate?: string }) => {
//     return apiClient.get('/orders', { params });
//   },
//   
//   // 获取订单详情
//   getOrderById: (id: string) => {
//     return apiClient.get(`/orders/${id}`);
//   },
//   
//   // 创建订单
//   createOrder: (data: { wechatId: string; customerName: string; productName: string; price: number; quantity: number; notes?: string; image?: File }) => {
//     const formData = new FormData();
//     formData.append('wechatId', data.wechatId);
//     formData.append('customerName', data.customerName);
//     formData.append('productName', data.productName);
//     formData.append('price', data.price.toString());
//     formData.append('quantity', data.quantity.toString());
//     if (data.notes) formData.append('notes', data.notes);
//     if (data.image) formData.append('image', data.image);
//     
//     return apiClient.post('/orders', formData, {
//       headers: {
//         'Content-Type': 'multipart/form-data'
//       }
//     });
//   },
//   
//   // 更新订单
//   updateOrder: (id: string, data: any) => {
//     return apiClient.put(`/orders/${id}`, data);
//   },
//   
//   // 删除订单
//   deleteOrder: (id: string) => {
//     return apiClient.delete(`/orders/${id}`);
//   },
//   
//   // 成本录入
//   updateCost: (id: string, costPrice: number, shippingCost: number) => {
//     return apiClient.put(`/orders/${id}/cost`, { costPrice, shippingCost });
//   }
// };

// export default apiClient;
