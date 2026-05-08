import React, { useEffect, useMemo, useState } from 'react';
import { Card, Col, DatePicker, Divider, Form, InputNumber, Modal, Row, Select, Space, Table, Typography, message, Button, Input, Switch } from 'antd';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Legend } from 'recharts';
import { commissionApi, financeApi, userApi } from '../api';
import { Role } from '../types';

const { RangePicker } = DatePicker;

interface FinanceViewProps {
  permissions?: string[];
}

export const FinanceView: React.FC<FinanceViewProps> = ({ permissions = [] }) => {
  const canViewCost = permissions.length === 0 || permissions.includes('order:view-cost') || permissions.includes('order:cost');
  const [stats, setStats] = useState<any>(null);
  const [loadingStats, setLoadingStats] = useState(false);
  const [rules, setRules] = useState<any[]>([]);
  const [loadingRules, setLoadingRules] = useState(false);
  const [ruleModalOpen, setRuleModalOpen] = useState(false);
  const [editingRule, setEditingRule] = useState<any>(null);
  const [form] = Form.useForm();
  const [allUsers, setAllUsers] = useState<any[]>([]);

  const loadStats = async () => {
    setLoadingStats(true);
    try {
      const d = await financeApi.stats();
      setStats(d);
    } catch (e: any) {
      message.error(e?.message || '加载财务概览失败');
    } finally {
      setLoadingStats(false);
    }
  };

  const loadRules = async () => {
    setLoadingRules(true);
    try {
      const d = await commissionApi.list({ page: 1, limit: 100 });
      setRules(d.list || []);
    } catch (e: any) {
      message.error(e?.message || '加载提成规则失败');
    } finally {
      setLoadingRules(false);
    }
  };

  const loadUsers = async () => {
    try {
      const d = await userApi.listUsers({ page: 1, limit: 1000 });
      setAllUsers(d.list || []);
    } catch {}
  };

  useEffect(() => {
    loadStats();
    loadRules();
    loadUsers();
  }, []);

  const openCreateRule = () => {
    setEditingRule(null);
    form.resetFields();
    form.setFieldsValue({ isActive: true, commissionRate: 5, userIds: [] });
    setRuleModalOpen(true);
  };

  const openEditRule = (r: any) => {
    setEditingRule(r);
    form.setFieldsValue({
      userIds: r.userIds || [],
      minOrders: r.minOrders ?? undefined,
      maxOrders: r.maxOrders ?? undefined,
      commissionRate: r.commissionRate,
      description: r.description || '',
      isActive: r.isActive,
    });
    setRuleModalOpen(true);
  };

  const saveRule = async () => {
    const values = await form.validateFields();
    try {
      if (editingRule) {
        await commissionApi.update(editingRule.id, values);
        message.success('规则已更新');
      } else {
        await commissionApi.create(values);
        message.success('规则已创建');
      }
      setRuleModalOpen(false);
      await loadRules();
    } catch (e: any) {
      message.error(e?.message || '保存失败');
    }
  };

  const deleteRule = (r: any) => {
    Modal.confirm({
      title: '确认删除',
      content: '确定删除该提成规则吗？',
      okType: 'danger',
      onOk: async () => {
        try {
          await commissionApi.remove(r.id);
          message.success('已删除');
          await loadRules();
        } catch (e: any) {
          message.error(e?.message || '删除失败');
        }
      }
    });
  };

  return (
    <Space direction="vertical" size={16} style={{ width: '100%' }}>
      <Row gutter={[16, 16]}>
        <Col xs={24} md={canViewCost ? 8 : 12}>
          <Card loading={loadingStats} title="总营收">
            <Typography.Title level={3} style={{ margin: 0 }}>¥{stats?.totalRevenue ?? 0}</Typography.Title>
          </Card>
        </Col>
        {canViewCost && (
          <Col xs={24} md={8}>
            <Card loading={loadingStats} title="总利润">
              <Typography.Title level={3} style={{ margin: 0 }}>¥{stats?.totalProfit ?? 0}</Typography.Title>
            </Card>
          </Col>
        )}
        <Col xs={24} md={canViewCost ? 8 : 12}>
          <Card loading={loadingStats} title="订单数">
            <Typography.Title level={3} style={{ margin: 0 }}>{stats?.totalOrders ?? 0}</Typography.Title>
          </Card>
        </Col>
      </Row>

      <Card title="营收/利润趋势" loading={loadingStats}>
        <div style={{ height: 320 }}>
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={stats?.chartData || []}>
              <CartesianGrid strokeDasharray="3 3" vertical={false} />
              <XAxis dataKey="date" />
              <YAxis />
              <Tooltip />
              <Legend />
              <Bar dataKey="revenue" fill="#1677ff" name="营收" radius={[4, 4, 0, 0]} />
              {canViewCost && <Bar dataKey="profit" fill="#52c41a" name="利润" radius={[4, 4, 0, 0]} />}
            </BarChart>
          </ResponsiveContainer>
        </div>
      </Card>

      <Card
        title="提成规则编辑"
        extra={<Button type="primary" onClick={openCreateRule}>新增规则</Button>}
      >
        <Table
          rowKey="id"
          loading={loadingRules}
          dataSource={rules}
          pagination={false}
          columns={[
            { title: '适用用户', dataIndex: 'users', render: (users: any[]) => users?.map(u => u.name).join(', ') || '全部用户' },
            { title: '最小订单数', dataIndex: 'minOrders' },
            { title: '最大订单数', dataIndex: 'maxOrders' },
            { title: '提成(%)', dataIndex: 'commissionRate' },
            { title: '启用', dataIndex: 'isActive', render: (v) => (v ? '是' : '否') },
            { title: '描述', dataIndex: 'description' },
            {
              title: '操作',
              render: (_, r: any) => (
                <Space>
                  <Button onClick={() => openEditRule(r)}>编辑</Button>
                  <Button danger onClick={() => deleteRule(r)}>删除</Button>
                </Space>
              )
            }
          ]}
        />
      </Card>

      <Modal
        title={editingRule ? '编辑提成规则' : '新增提成规则'}
        open={ruleModalOpen}
        onCancel={() => setRuleModalOpen(false)}
        onOk={saveRule}
        okText="保存"
        cancelText="取消"
        destroyOnClose
      >
        <Form form={form} layout="vertical">
          <Form.Item label="适用用户（可选，不选则为通用规则）" name="userIds">
            <Select mode="multiple" placeholder="选择用户，不选则为所有用户" showSearch optionFilterProp="children">
              {allUsers.map(u => (
                <Select.Option key={u.id} value={u.id}>{u.name} ({u.username || u.id})</Select.Option>
              ))}
            </Select>
          </Form.Item>
          <Row gutter={12}>
            <Col span={12}>
              <Form.Item label="最小订单数" name="minOrders">
                <InputNumber style={{ width: '100%' }} min={0} />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item label="最大订单数" name="maxOrders">
                <InputNumber style={{ width: '100%' }} min={0} />
              </Form.Item>
            </Col>
          </Row>
          <Form.Item
            label="提成(%)"
            name="commissionRate"
            rules={[{ required: true, message: '请输入提成比例' }]}
          >
            <InputNumber style={{ width: '100%' }} min={0} max={100} />
          </Form.Item>
          <Form.Item label="描述" name="description">
            <Input.TextArea rows={3} />
          </Form.Item>
          <Form.Item label="启用" name="isActive" valuePropName="checked">
            <Switch />
          </Form.Item>
        </Form>
      </Modal>
    </Space>
  );
};