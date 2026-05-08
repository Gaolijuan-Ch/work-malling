import React, { useState, useEffect } from 'react';
import { User, Role } from '../types';
import { Edit, Trash2, Plus } from 'lucide-react';
import { Avatar } from '../components/Avatar';
import { Modal, Form, Input, InputNumber, Select, message } from 'antd';
import { UserOutlined, PhoneOutlined, LockOutlined } from '@ant-design/icons';
import { roleApi, userApi, type RoleWithPermissions } from '../api';

export type CommissionTierRow = { minQuantity: number; maxQuantity: number | null; amountPerPiece: number };

interface UserManagementProps {
  users: User[];
  onAddUser: (payload: { username: string; password: string; name: string; phone?: string; role?: Role; commissionRate?: number }) => Promise<User | void>;
  onUpdateUser: (id: string, payload: { name?: string; phone?: string; role?: Role; commissionRate?: number; status?: string; passwordPlain?: string }) => Promise<void>;
  onDeleteUser: (id: string) => Promise<void>;
}

export const UserManagement: React.FC<UserManagementProps> = ({ users, onAddUser, onUpdateUser, onDeleteUser }) => {
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingUser, setEditingUser] = useState<User | null>(null);
  const [roles, setRoles] = useState<RoleWithPermissions[]>([]);
  const [form] = Form.useForm();
  /** 按件数阶梯提成（仅编辑时使用），每件固定金额 */
  const [commissionTiers, setCommissionTiers] = useState<CommissionTierRow[]>([]);

  useEffect(() => {
    roleApi.listRoles().then(setRoles).catch(() => {});
  }, []);

  const openAddModal = () => {
    setEditingUser(null);
    setCommissionTiers([]);
    form.resetFields();
    setIsModalOpen(true);
  };

  const openEditModal = async (user: User) => {
    setEditingUser(user);
    form.setFieldsValue({
      name: user.name,
      phone: user.phone || '',
      role: user.role,
      newPassword: '',
    });
    setCommissionTiers([]);
    setIsModalOpen(true);
    try {
      const tiers = await userApi.getCommissionTiers(user.id);
      setCommissionTiers(tiers.map((t) => ({ minQuantity: t.minQuantity, maxQuantity: t.maxQuantity, amountPerPiece: t.amountPerPiece })));
    } catch {
      setCommissionTiers([]);
    }
  };

  const handleSubmit = async () => {
    try {
      const values = await form.validateFields();
      if (editingUser) {
        const payload: { name?: string; phone?: string; role?: Role; commissionRate?: number; passwordPlain?: string } = {
          name: values.name,
          phone: values.phone,
          role: values.role,
          commissionRate: 0,
        };
        if (values.newPassword && String(values.newPassword).trim()) {
          payload.passwordPlain = values.newPassword;
        }
        await onUpdateUser(editingUser.id, payload);
        const validTiers = commissionTiers.filter((t) => Number(t.minQuantity) >= 0 && Number(t.amountPerPiece) >= 0);
        await userApi.setCommissionTiers(editingUser.id, validTiers.map((t) => ({ minQuantity: Number(t.minQuantity), maxQuantity: t.maxQuantity == null || (t as any).maxQuantity === '' ? null : Number(t.maxQuantity), amountPerPiece: Number(t.amountPerPiece) })));
        message.success('用户更新成功');
      } else {
        const newUser = await onAddUser({
          username: values.username,
          password: values.password,
          name: values.name,
          phone: values.phone,
          role: values.role,
          commissionRate: 0,
        });
        if (newUser?.id && commissionTiers.length > 0) {
          const validTiers = commissionTiers.filter((t) => Number(t.minQuantity) >= 0 && Number(t.amountPerPiece) >= 0);
          if (validTiers.length > 0) {
            await userApi.setCommissionTiers(newUser.id, validTiers.map((t) => ({ minQuantity: Number(t.minQuantity), maxQuantity: t.maxQuantity == null || (t as any).maxQuantity === '' ? null : Number(t.maxQuantity), amountPerPiece: Number(t.amountPerPiece) })));
          }
        }
        message.success('用户创建成功');
      }
      setIsModalOpen(false);
      form.resetFields();
      setCommissionTiers([]);
    } catch (err: any) {
      if (err.errorFields) {
        return;
      }
      message.error(err?.message || (editingUser ? '更新失败' : '创建失败'));
    }
  };

  const addTier = () => {
    const nextMin = commissionTiers.length === 0 ? 1 : (commissionTiers[commissionTiers.length - 1].maxQuantity ?? commissionTiers[commissionTiers.length - 1].minQuantity) + 1;
    setCommissionTiers([...commissionTiers, { minQuantity: nextMin, maxQuantity: null, amountPerPiece: 0 }]);
  };
  const removeTier = (index: number) => {
    setCommissionTiers(commissionTiers.filter((_, i) => i !== index));
  };
  const updateTier = (index: number, field: keyof CommissionTierRow, value: number | null | '') => {
    const v = value === '' ? null : value;
    setCommissionTiers(commissionTiers.map((t, i) => (i === index ? { ...t, [field]: v } : t)));
  };

  const handleDelete = (id: string) => {
    Modal.confirm({
      title: '确认删除',
      content: '确定要删除该用户吗？此操作不可恢复。',
      okText: '确定',
      cancelText: '取消',
      okType: 'danger',
      onOk: async () => {
        try {
          await onDeleteUser(id);
          message.success('用户删除成功');
        } catch (err: any) {
          message.error(err?.message || '删除失败');
        }
      },
    });
  };

  return (
    <div className="space-y-6">
      <div className="flex justify-between items-center">
        <h2 className="text-[22px] font-semibold text-[#1c1c1e] tracking-tight">用户管理</h2>
        <button onClick={openAddModal} className="flex items-center bg-[#007AFF] text-white px-5 py-2.5 rounded-xl text-[15px] font-medium active:opacity-90 shadow-sm">
          <Plus size={18} className="mr-2" /> 新增用户
        </button>
      </div>

      <div className="grid gap-4 grid-cols-1 md:grid-cols-2 lg:grid-cols-3">
        {users.map(user => (
          <div key={user.id} className="bg-white p-5 rounded-2xl flex items-center justify-between shadow-sm border border-[#e5e5ea]/60">
            <div className="flex items-center gap-3">
              <Avatar name={user.name} url={user.avatar} />
              <div>
                <p className="font-semibold text-[17px] text-[#1c1c1e]">{user.name}</p>
                <div className="flex flex-wrap items-center gap-2 mt-1">
                  <span className={`px-2.5 py-1 text-xs rounded-full font-medium ${
                    user.role === Role.ADMIN ? 'bg-[#e5e5ea] text-[#1c1c1e]' : 
                    user.role === Role.SHIPPER ? 'bg-[#fff3e0] text-[#1c1c1e]' :
                    'bg-[#e5e5ea] text-[#1c1c1e]'
                  }`}>
                    {user.role}
                  </span>
                </div>
                <p className="text-[13px] text-[#8e8e93] mt-1">{user.phone || '无手机号'}</p>
              </div>
            </div>
            <div className="flex gap-1">
              <button onClick={() => openEditModal(user)} className="p-2.5 text-[#8e8e93] hover:bg-[#f2f2f7] rounded-xl transition-colors active:opacity-80" title="编辑（含提成设置）">
                <Edit size={20} />
              </button>
              <button onClick={() => handleDelete(user.id)} className="p-2.5 text-[#ff3b30] hover:bg-[#ffebee] rounded-xl transition-colors active:opacity-80">
                <Trash2 size={20} />
              </button>
            </div>
          </div>
        ))}
      </div>

      <Modal
        title={editingUser ? '编辑用户' : '新增用户'}
        open={isModalOpen}
        onCancel={() => {
          setIsModalOpen(false);
          form.resetFields();
        }}
        onOk={handleSubmit}
        okText={editingUser ? '保存修改' : '创建用户'}
        cancelText="取消"
        width={520}
        destroyOnClose
      >
        <Form
          form={form}
          layout="vertical"
          initialValues={{
            role: Role.CS,
          }}
        >
          {!editingUser && (
            <>
              <Form.Item
                label="用户名"
                name="username"
                rules={[
                  { required: true, message: '请输入用户名' },
                  { min: 3, message: '用户名至少3个字符' },
                ]}
              >
                <Input placeholder="例如：newuser" prefix={<UserOutlined />} />
              </Form.Item>
              <Form.Item
                label="密码"
                name="password"
                rules={[
                  { required: true, message: '请输入密码' },
                  { min: 8, message: '密码至少8个字符' },
                ]}
              >
                <Input.Password placeholder="至少 8 位" />
              </Form.Item>
              <div className="text-xs text-gray-400 mb-4">提示：提交时会按后端要求进行 MD5 传输</div>
            </>
          )}
          {editingUser && (
            <Form.Item
              label="新密码（可选）"
              name="newPassword"
              rules={[{ min: 8, message: '密码至少8个字符' }]}
            >
              <Input.Password placeholder="留空则不修改密码" prefix={<LockOutlined />} />
            </Form.Item>
          )}
          <Form.Item
            label="姓名"
            name="name"
            rules={[{ required: true, message: '请输入姓名' }]}
          >
            <Input placeholder="输入姓名" prefix={<UserOutlined />} />
          </Form.Item>
          <Form.Item
            label="手机号"
            name="phone"
            rules={[
              { required: true, message: '请输入手机号' },
              { pattern: /^1[3-9]\d{9}$/, message: '请输入正确的手机号' },
            ]}
          >
            <Input placeholder="输入手机号" prefix={<PhoneOutlined />} />
          </Form.Item>
          <Form.Item
            label="角色"
            name="role"
            rules={[{ required: true, message: '请选择角色' }]}
          >
            <Select placeholder="选择角色">
              {roles.map((r) => (
                <Select.Option key={r.id} value={r.roleCode}>
                  {r.roleName} ({r.roleCode})
                </Select.Option>
              ))}
            </Select>
          </Form.Item>
          {/* 按件数提成：编辑与新增均可设置 */}
          <div className="mt-5 pt-5 border-t border-[#e5e5ea]">
              <div className="flex items-center justify-between mb-3">
                <span className="text-[15px] font-semibold text-[#1c1c1e]">按件数提成</span>
                <button type="button" onClick={addTier} className="text-[#007AFF] text-[15px] font-medium flex items-center gap-1.5 active:opacity-70">
                  <Plus size={18} /> 添加一档
                </button>
              </div>
              <p className="text-[13px] text-[#8e8e93] mb-3">每件固定金额，如 1-10 件 3 元/件、11-20 件 5 元/件、21 件以上 6 元/件；件数止留空表示「以上」。</p>
              <div className="space-y-3 max-h-52 overflow-y-auto rounded-xl bg-[#f2f2f7] p-3">
                {commissionTiers.map((t, i) => (
                  <div key={i} className="flex items-center gap-2 flex-wrap bg-white rounded-lg px-3 py-2.5 shadow-sm">
                    <InputNumber
                      min={0}
                      placeholder="件数起"
                      value={t.minQuantity}
                      onChange={(v) => updateTier(i, 'minQuantity', v ?? 0)}
                      className="!w-20 !rounded-lg !border-[#e5e5ea] !text-[15px]"
                    />
                    <span className="text-[#8e8e93] text-sm">–</span>
                    <InputNumber
                      min={0}
                      placeholder="止(空=以上)"
                      value={t.maxQuantity ?? undefined}
                      onChange={(v) => updateTier(i, 'maxQuantity', v ?? null)}
                      className="!w-20 !rounded-lg !border-[#e5e5ea] !text-[15px]"
                    />
                    <span className="text-[#8e8e93] text-[13px]">件</span>
                    <InputNumber
                      min={0}
                      step={0.5}
                      placeholder="元/件"
                      value={t.amountPerPiece}
                      onChange={(v) => updateTier(i, 'amountPerPiece', v ?? 0)}
                      className="!w-20 !rounded-lg !border-[#e5e5ea] !text-[15px]"
                    />
                    <span className="text-[#8e8e93] text-[13px]">元/件</span>
                    <button type="button" onClick={() => removeTier(i)} className="p-1.5 text-[#ff3b30] hover:bg-[#ffebee] rounded-lg active:opacity-80 ml-auto">
                      <Trash2 size={18} />
                    </button>
                  </div>
                ))}
              </div>
            </div>
        </Form>
      </Modal>
    </div>
  );
};