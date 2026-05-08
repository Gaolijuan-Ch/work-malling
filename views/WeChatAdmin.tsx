import React, { useEffect, useState } from 'react';
import { User, WeChatAccount, Role } from '../types';
import { wechatAccountApi, userApi } from '../api';
import { MessageCircle, Filter, UserCircle, RefreshCw, X } from 'lucide-react';

interface WeChatAdminProps {
  currentUser: User;
  permissions?: string[];
}

export const WeChatAdmin: React.FC<WeChatAdminProps> = ({ currentUser, permissions = [] }) => {
  const viewAll = permissions.includes('wechat:view-all');
  const canAdd = permissions.includes('wechat:add');
  const canEdit = permissions.includes('wechat:edit');
  const canDelete = permissions.includes('wechat:delete');

  const [users, setUsers] = useState<User[]>([]);
  const [selectedUserId, setSelectedUserId] = useState<string>('');
  const [keyword, setKeyword] = useState('');
  const [accounts, setAccounts] = useState<WeChatAccount[]>([]);
  const [loading, setLoading] = useState(false);
  const [newWeChat, setNewWeChat] = useState({ wechatId: '', accountName: '' });

  const [rebindModal, setRebindModal] = useState<{
    open: boolean;
    account: WeChatAccount | null;
    targetUserId: string;
  }>({ open: false, account: null, targetUserId: '' });

  useEffect(() => {
    const init = async () => {
      if (viewAll) {
        try {
          const res = await userApi.listUsers({ page: 1, limit: 200 });
          setUsers(res.list || []);
        } catch (err) {
          console.error('加载用户失败', err);
        }
      }
      setLoading(true);
      try {
        const list = await wechatAccountApi.list(viewAll ? selectedUserId || undefined : undefined);
        setAccounts(
          list.filter(
            (a) =>
              !keyword ||
              a.wechatId.includes(keyword) ||
              a.accountName.includes(keyword),
          ),
        );
      } catch (err) {
        console.error('加载微信账号失败', err);
      } finally {
        setLoading(false);
      }
    };
    init();
  }, [viewAll, selectedUserId]);

  const loadAccounts = async (userId?: string, k?: string) => {
    try {
      setLoading(true);
      const list = await wechatAccountApi.list(viewAll ? userId : undefined);
      setAccounts(
        list.filter(
          (a) =>
            !k ||
            a.wechatId.includes(k) ||
            a.accountName.includes(k),
        ),
      );
    } catch (err) {
      console.error('加载微信账号失败', err);
    } finally {
      setLoading(false);
    }
  };

  const handleAdd = async () => {
    const userId = viewAll ? selectedUserId : currentUser.id;
    if (!userId) {
      alert('请先选择客服账号');
      return;
    }
    if (!newWeChat.wechatId || !newWeChat.accountName) {
      alert('请输入微信号和账号名称');
      return;
    }
    try {
      await wechatAccountApi.create({
        userId,
        wechatId: newWeChat.wechatId,
        accountName: newWeChat.accountName,
      });
      setNewWeChat({ wechatId: '', accountName: '' });
      await loadAccounts(viewAll ? selectedUserId || undefined : undefined, keyword);
      alert('添加成功');
    } catch (err: any) {
      alert(err?.message || '添加失败');
    }
  };

  const handleDelete = async (id: string) => {
    if (!confirm('确定要删除该微信账号吗？')) return;
    try {
      await wechatAccountApi.delete(id);
      await loadAccounts(viewAll ? selectedUserId || undefined : undefined, keyword);
      alert('删除成功');
    } catch (err: any) {
      alert(err?.message || '删除失败');
    }
  };

  // 打开换绑弹窗
  const openRebindModal = (account: WeChatAccount) => {
    setRebindModal({
      open: true,
      account,
      targetUserId: account.userId,
    });
  };

  // 确认换绑
  const handleRebind = async () => {
    if (!rebindModal.account || !rebindModal.targetUserId) {
      alert('请选择目标客服');
      return;
    }
    if (rebindModal.targetUserId === rebindModal.account.userId) {
      alert('请选择不同的客服进行换绑');
      return;
    }
    try {
      await wechatAccountApi.update(rebindModal.account.id, {
        userId: rebindModal.targetUserId,
      });
      setRebindModal({ open: false, account: null, targetUserId: '' });
      await loadAccounts(selectedUserId || undefined, keyword);
      alert('换绑成功');
    } catch (err: any) {
      alert(err?.message || '换绑失败');
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <MessageCircle className="w-5 h-5 text-indigo-600" />
          <h2 className="text-lg font-bold text-gray-800">微信账号管理</h2>
        </div>
      </div>

      {/* 筛选区：仅「查看全部微信」时显示按客服筛选 */}
      <div className="bg-white rounded-xl shadow-sm border border-gray-100 p-4 space-y-3">
        <div className="flex items-center gap-2 text-xs text-gray-500 mb-1">
          <Filter className="w-4 h-4" />
          <span>筛选</span>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          {viewAll && (
            <div>
              <label className="block text-xs font-medium text-gray-700 mb-1">
                按客服筛选
              </label>
              <select
                value={selectedUserId}
                onChange={async (e) => {
                  const id = e.target.value;
                  setSelectedUserId(id);
                  await loadAccounts(id || undefined, keyword);
                }}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
              >
                <option value="">全部客服</option>
                {users
                  .filter((u) => u.role === Role.CS)
                  .map((u) => (
                    <option key={u.id} value={u.id}>
                      {u.name}（{u.username}）
                    </option>
                  ))}
              </select>
            </div>
          )}
          <div>
            <label className="block text-xs font-medium text-gray-700 mb-1">
              微信号 / 账号名称
            </label>
            <input
              type="text"
              value={keyword}
              onChange={async (e) => {
                const k = e.target.value;
                setKeyword(k);
                await loadAccounts(viewAll ? selectedUserId || undefined : undefined, k);
              }}
              className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
              placeholder="支持模糊搜索"
            />
          </div>
        </div>
      </div>

      {/* 新增微信号：仅 wechat:add 权限显示 */}
      {canAdd && (
      <div className="bg-white rounded-xl shadow-sm border border-gray-100 p-4 space-y-3">
        <div className="text-sm font-medium text-gray-800 mb-1">
          新增微信账号并绑定客服
        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          {viewAll && (
            <select
              value={selectedUserId}
              onChange={(e) => setSelectedUserId(e.target.value)}
              className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
            >
              <option value="">请选择客服</option>
              {users.filter((u) => u.role === Role.CS).map((u) => (
                <option key={u.id} value={u.id}>{u.name}（{u.username}）</option>
              ))}
            </select>
          )}
          <input
            type="text"
            placeholder="微信号"
            value={newWeChat.wechatId}
            onChange={(e) =>
              setNewWeChat((prev) => ({ ...prev, wechatId: e.target.value }))
            }
            className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
          />
          <input
            type="text"
            placeholder="账号名称（如：微信一号）"
            value={newWeChat.accountName}
            onChange={(e) =>
              setNewWeChat((prev) => ({ ...prev, accountName: e.target.value }))
            }
            className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
          />
          <button
            onClick={handleAdd}
            className="w-full bg-indigo-600 text-white py-2 rounded-lg text-sm font-medium hover:bg-indigo-700"
          >
            添加并绑定
          </button>
        </div>
        <p className="text-[11px] text-gray-400">
          {viewAll ? '请先选择客服，再添加微信账号。' : '添加后绑定到当前账号。'}
        </p>
      </div>
      )}

      {/* 列表区 */}
      <div className="bg-white rounded-xl shadow-sm border border-gray-100">
        <div className="px-4 py-3 border-b border-gray-100 text-sm font-medium text-gray-800">
          微信账号列表
        </div>
        {loading ? (
          <div className="py-6 text-center text-sm text-gray-500">加载中...</div>
        ) : accounts.length === 0 ? (
          <div className="py-6 text-center text-sm text-gray-500">
            暂无符合条件的微信账号
          </div>
        ) : (
          <div className="divide-y divide-gray-50">
            {accounts.map((acc) => (
              <div
                key={acc.id}
                className="px-4 py-3 flex items-center justify-between"
              >
                <div className="flex items-center gap-3">
                  <div className="p-2 bg-indigo-100 text-indigo-600 rounded-lg">
                    <MessageCircle size={18} />
                  </div>
                  <div className="flex-1">
                    <div className="font-medium text-gray-900">
                      {acc.accountName}
                    </div>
                    <div className="text-xs text-gray-500">{acc.wechatId}</div>
                    <div className="flex items-center gap-1 mt-1 text-xs text-indigo-600">
                      <UserCircle size={12} />
                      <span>绑定客服：{acc.ownerName || acc.user?.name || '未知'}</span>
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  {canEdit && viewAll && (
                    <button
                      onClick={() => openRebindModal(acc)}
                      className="flex items-center gap-1 px-2 py-1 text-xs text-indigo-600 hover:text-indigo-800 hover:bg-indigo-50 rounded"
                    >
                      <RefreshCw size={12} />
                      换绑
                    </button>
                  )}
                  {canDelete && (
                    <button
                      onClick={() => handleDelete(acc.id)}
                      className="text-xs text-red-500 hover:text-red-700"
                    >
                      删除
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* 换绑弹窗 */}
      {rebindModal.open && rebindModal.account && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
          <div className="bg-white rounded-xl shadow-lg w-full max-w-md mx-4 p-6">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-bold text-gray-800">换绑客服</h3>
              <button
                onClick={() => setRebindModal({ open: false, account: null, targetUserId: '' })}
                className="p-1 hover:bg-gray-100 rounded"
              >
                <X size={20} className="text-gray-500" />
              </button>
            </div>
            
            <div className="space-y-4">
              <div className="p-3 bg-gray-50 rounded-lg">
                <div className="text-sm text-gray-600 mb-1">微信账号信息</div>
                <div className="font-medium text-gray-900">{rebindModal.account.accountName}</div>
                <div className="text-xs text-gray-500">{rebindModal.account.wechatId}</div>
                <div className="text-xs text-indigo-600 mt-1">
                  当前绑定：{rebindModal.account.ownerName || rebindModal.account.user?.name || '未知'}
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  选择新的客服
                </label>
                <select
                  value={rebindModal.targetUserId}
                  onChange={(e) => setRebindModal(prev => ({ ...prev, targetUserId: e.target.value }))}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                >
                  <option value="">请选择客服</option>
                  {users
                    .filter((u) => u.role === Role.CS)
                    .map((u) => (
                      <option key={u.id} value={u.id}>
                        {u.name}（{u.username}）
                        {u.id === rebindModal.account?.userId ? ' - 当前' : ''}
                      </option>
                    ))}
                </select>
              </div>

              <div className="flex gap-3 pt-2">
                <button
                  onClick={() => setRebindModal({ open: false, account: null, targetUserId: '' })}
                  className="flex-1 px-4 py-2 border border-gray-300 text-gray-700 rounded-lg text-sm hover:bg-gray-50"
                >
                  取消
                </button>
                <button
                  onClick={handleRebind}
                  className="flex-1 px-4 py-2 bg-indigo-600 text-white rounded-lg text-sm hover:bg-indigo-700"
                >
                  确认换绑
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

