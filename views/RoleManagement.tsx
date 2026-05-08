import React, { useState, useEffect } from 'react';
import { roleApi, type RoleWithPermissions, type PermissionItem } from '../api';
import { Shield, Edit, Loader2 } from 'lucide-react';
import { Modal, Checkbox, message } from 'antd';

interface RoleManagementProps {
  permissions?: string[];
}

export const RoleManagement: React.FC<RoleManagementProps> = ({ permissions = [] }) => {
  const canEdit = permissions.includes('role:edit');
  const [roles, setRoles] = useState<RoleWithPermissions[]>([]);
  const [allPermissions, setAllPermissions] = useState<PermissionItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [editingRole, setEditingRole] = useState<RoleWithPermissions | null>(null);
  const [selectedPermIds, setSelectedPermIds] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);

  const load = async () => {
    setLoading(true);
    try {
      const [rolesRes, permsRes] = await Promise.all([
        roleApi.listRoles(),
        roleApi.listPermissions(),
      ]);
      setRoles(rolesRes);
      setAllPermissions(permsRes);
    } catch (e: any) {
      message.error(e?.message || '加载失败');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const openEdit = (role: RoleWithPermissions) => {
    setEditingRole(role);
    setSelectedPermIds(role.permissions.map((p) => p.id));
  };

  const closeEdit = () => {
    setEditingRole(null);
  };

  const togglePermission = (permId: string, checked: boolean) => {
    setSelectedPermIds((prev) =>
      checked ? [...prev, permId] : prev.filter((id) => id !== permId)
    );
  };

  const savePermissions = async () => {
    if (!editingRole) return;
    setSaving(true);
    try {
      await roleApi.updateRolePermissions(editingRole.id, selectedPermIds);
      message.success('权限已更新');
      await load();
      closeEdit();
    } catch (e: any) {
      message.error(e?.message || '保存失败');
    } finally {
      setSaving(false);
    }
  };

  const byModule = allPermissions.reduce<Record<string, PermissionItem[]>>((acc, p) => {
    const m = p.module || 'other';
    if (!acc[m]) acc[m] = [];
    acc[m].push(p);
    return acc;
  }, {});

  if (loading) {
    return (
      <div className="flex items-center justify-center py-12">
        <Loader2 className="w-8 h-8 animate-spin text-indigo-600" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-2">
        <Shield className="w-6 h-6 text-indigo-600" />
        <h2 className="text-xl font-bold text-gray-800">角色与权限</h2>
      </div>
      <p className="text-sm text-gray-500">为每个角色勾选可用的权限，保存后该角色下所有用户立即生效。</p>

      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
        {roles.map((role) => (
          <div
            key={role.id}
            className="bg-white rounded-xl border border-gray-200 shadow-sm p-4"
          >
            <div className="flex justify-between items-start mb-3">
              <div>
                <h3 className="font-semibold text-gray-900">{role.roleName}</h3>
                <p className="text-xs text-gray-500">{role.roleCode}</p>
                {role.description && (
                  <p className="text-xs text-gray-600 mt-1">{role.description}</p>
                )}
              </div>
              {canEdit && (
              <button
                onClick={() => openEdit(role)}
                className="p-2 text-indigo-600 hover:bg-indigo-50 rounded-lg transition-colors"
                title="编辑权限"
              >
                <Edit size={18} />
              </button>
              )}
            </div>
            <div className="flex flex-wrap gap-1">
              {role.permissions.slice(0, 8).map((p) => (
                <span
                  key={p.id}
                  className="px-2 py-0.5 text-xs rounded-full bg-gray-100 text-gray-700"
                >
                  {p.permissionName}
                </span>
              ))}
              {role.permissions.length > 8 && (
                <span className="text-xs text-gray-400">+{role.permissions.length - 8}</span>
              )}
            </div>
          </div>
        ))}
      </div>

      <Modal
        title={editingRole ? `编辑权限：${editingRole.roleName}` : '编辑权限'}
        open={!!editingRole}
        onCancel={closeEdit}
        onOk={savePermissions}
        okText="保存"
        cancelText="取消"
        confirmLoading={saving}
        width={560}
        destroyOnClose
      >
        {editingRole && (
          <div className="max-h-96 overflow-y-auto space-y-4">
            {Object.entries(byModule).map(([module, perms]) => (
              <div key={module}>
                <div className="font-medium text-gray-700 mb-2 capitalize">{module}</div>
                <div className="flex flex-wrap gap-2">
                  {perms.map((p) => (
                    <Checkbox
                      key={p.id}
                      checked={selectedPermIds.includes(p.id)}
                      onChange={(e) => togglePermission(p.id, e.target.checked)}
                    >
                      {p.permissionName}
                    </Checkbox>
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}
      </Modal>
    </div>
  );
};
