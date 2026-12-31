import { useEffect, useState } from 'react'
import { Alert, App, Button, Card, Drawer, Empty, Flex, Form, Input, Popconfirm, Segmented, Space, Switch, Table, Tag, Tooltip } from 'antd'
import { ArrowClockwise, ArrowSquareOut, Info, PencilSimple, Plus, Trash } from '@phosphor-icons/react'
import { api, ApiError } from '../../lib/api'
import { RequireRole } from '../../lib/auth'
import { noIndex } from '../../lib/seo'
import { useListParams } from '../../lib/useListParams'
import { LOCALES, localeColor, localeLabel, parseLocale } from '../../admin/locale'

export const meta = () => noIndex('Tin công nghệ (RSS)')

// DTO theo backend RssFeedDto.
type Feed = { id: string; locale: 'vi' | 'en'; name: string; url: string; isVisible: boolean; itemCount: number | null; lastFetchedAt: string | null; lastError: string | null }
type Values = { name: string; url: string; isVisible: boolean }

const dateFmt = new Intl.DateTimeFormat('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh', dateStyle: 'short', timeStyle: 'short' })

const errorMessage = (err: unknown) =>
  !(err instanceof ApiError) ? 'Không kết nối được máy chủ. Kiểm tra mạng rồi thử lại.'
    : err.status === 400 && err.errors ? Object.values(err.errors).flat().join(' ')
      : err.status === 403 ? 'Bạn không có quyền thực hiện thao tác này.'
        : err.status === 404 ? 'Nguồn tin không còn tồn tại. Danh sách đã được tải lại.'
          : 'Không thực hiện được lúc này. Vui lòng thử lại sau.'

function RssFeedsContent() {
  const { message } = App.useApp()
  const list = useListParams()
  const locale = parseLocale(list.params.get('locale'))
  const [form] = Form.useForm<Values>()
  const [feeds, setFeeds] = useState<Feed[] | null>(null)
  const [error, setError] = useState('')
  const [busyId, setBusyId] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const [drawerError, setDrawerError] = useState('')
  const [reloadKey, setReloadKey] = useState(0)
  const reload = () => setReloadKey((k) => k + 1)
  const editing = list.action === 'edit' ? (feeds?.find((f) => f.id === list.id) ?? null) : null

  useEffect(() => {
    const ctrl = new AbortController()
    setError('')
    setFeeds(null)
    api<Feed[]>(`/api/admin/rss-feeds?locale=${locale}`, { signal: ctrl.signal })
      .then(setFeeds)
      .catch((err) => !ctrl.signal.aborted && setError(errorMessage(err)))
    return () => ctrl.abort()
  }, [locale, reloadKey])

  useEffect(() => {
    setDrawerError('')
    form.resetFields()
    if (editing) form.setFieldsValue({ name: editing.name, url: editing.url, isVisible: editing.isVisible })
  }, [list.action, editing, form])

  // Thao tác trên một dòng: chỉ đổi giao diện sau khi server xác nhận.
  async function run(id: string, action: () => Promise<string>) {
    if (busyId) return
    setBusyId(id)
    try {
      message.success(await action())
    } catch (err) {
      message.error(errorMessage(err))
    } finally {
      setBusyId(null)
      reload()
    }
  }

  const refresh = (f: Feed) =>
    run(f.id, async () => {
      const r = await api<Feed>(`/api/admin/rss-feeds/${f.id}/refresh`, { method: 'POST' })
      return `Đã tải ${r.itemCount ?? 0} bài từ ${f.name}.`
    })
  const toggle = (f: Feed) =>
    run(f.id, async () => {
      await api(`/api/admin/rss-feeds/${f.id}`, { method: 'PUT', json: { name: f.name, url: f.url, isVisible: !f.isVisible } })
      return f.isVisible ? `Đã tắt nguồn ${f.name}.` : `Đã bật nguồn ${f.name}.`
    })
  const remove = (f: Feed) =>
    run(f.id, async () => {
      await api(`/api/admin/rss-feeds/${f.id}`, { method: 'DELETE' })
      return `Đã xóa nguồn ${f.name}.`
    })

  async function onSave(values: Values) {
    if (saving) return
    setSaving(true)
    setDrawerError('')
    const json = { name: values.name.trim(), url: values.url.trim(), isVisible: values.isVisible }
    try {
      const r = editing
        ? await api<Feed>(`/api/admin/rss-feeds/${editing.id}`, { method: 'PUT', json })
        : await api<Feed>('/api/admin/rss-feeds', { method: 'POST', json: { ...json, locale } })
      message.success(`Đã lưu nguồn ${r.name}.`)
      list.closeDrawer()
      reload()
    } catch (err) {
      if (err instanceof ApiError && err.errors) form.setFields(Object.entries(err.errors).map(([k, errors]) => ({ name: (k[0].toLowerCase() + k.slice(1)) as keyof Values, errors })))
      else setDrawerError(errorMessage(err))
    } finally {
      setSaving(false)
    }
  }

  return (
    <Card
      title={<Segmented value={locale} aria-label="Website" options={LOCALES} onChange={(v) => list.update({ locale: v, action: null, id: null })} />}
      extra={
        <Flex gap={8}>
          <Button icon={<ArrowSquareOut size={16} />} href={locale === 'en' ? '/en' : '/'} target="_blank" rel="noopener noreferrer">Xem trang chủ</Button>
          <Tooltip title="Thêm nguồn tin"><Button type="primary" icon={<Plus size={16} />} aria-label="Thêm nguồn tin" onClick={list.openCreate} /></Tooltip>
        </Flex>
      }
    >
      <Flex gap={8} align="center" className="muted" style={{ fontSize: 'var(--text-sm)', marginBottom: 16 }}>
        <Info size={16} aria-hidden style={{ flex: 'none' }} />
        Trang chủ hiện 6 tin mới nhất từ các nguồn đang bật, xen kẽ giữa các báo, tự cập nhật mỗi 15 phút. Tắt hết nguồn thì khối Tin công nghệ tự ẩn.
      </Flex>
      {error && <Alert type="error" showIcon style={{ marginBottom: 16 }} title="Không tải được danh sách nguồn tin" description={error} action={<Button size="small" onClick={reload}>Thử lại</Button>} />}
      <Table<Feed>
        rowKey="id"
        loading={!feeds && !error}
        dataSource={feeds ?? []}
        pagination={false}
        scroll={{ x: 'max-content' }}
        locale={{ emptyText: error ? ' ' : <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="Chưa có nguồn tin nào." /> }}
        columns={[
          {
            title: 'Nguồn tin',
            key: 'name',
            render: (_, f) => (
              <div style={{ maxWidth: 420 }}>
                <div style={{ fontWeight: 600 }}>{f.name}</div>
                <div className="muted" style={{ fontSize: 'var(--text-xs)', overflowWrap: 'anywhere', whiteSpace: 'normal' }}>{f.url}</div>
              </div>
            ),
          },
          {
            title: 'Tình trạng',
            key: 'state',
            render: (_, f) =>
              f.lastError ? <div style={{ maxWidth: 280, whiteSpace: 'normal' }}><Tag color="red">Lỗi</Tag><span className="muted" style={{ fontSize: 'var(--text-xs)' }}>{f.lastError}</span></div>
                : f.itemCount == null ? <Tag>Chưa tải</Tag>
                  : <Tag color="green">{f.itemCount} bài</Tag>,
          },
          { title: 'Tải lần cuối', dataIndex: 'lastFetchedAt', render: (v: string | null) => (v ? dateFmt.format(new Date(v)) : 'Chưa có') },
          { title: 'Hiện', key: 'isVisible', render: (_, f) => <Switch checked={f.isVisible} disabled={!!busyId} onChange={() => toggle(f)} aria-label={`${f.isVisible ? 'Tắt' : 'Bật'} nguồn ${f.name}`} /> },
          {
            title: '',
            key: 'actions',
            align: 'right',
            render: (_, f) => (
              <Space size={4}>
                <Button type="text" icon={<ArrowClockwise size={16} />} loading={busyId === f.id} disabled={!!busyId} title="Tải lại tin" aria-label={`Tải lại tin từ ${f.name}`} onClick={() => refresh(f)} />
                <Button type="text" icon={<PencilSimple size={16} />} title="Sửa" aria-label={`Sửa ${f.name}`} onClick={() => list.openEdit(f.id)} />
                <Popconfirm title={`Xóa nguồn ${f.name}?`} description="Tin từ nguồn này không còn hiện trên trang chủ. Muốn tạm ẩn thì tắt công tắc." okText="Xóa" cancelText="Hủy" okButtonProps={{ danger: true }} onConfirm={() => remove(f)}>
                  <Button type="text" danger icon={<Trash size={16} />} disabled={!!busyId} aria-label={`Xóa ${f.name}`} />
                </Popconfirm>
              </Space>
            ),
          },
        ]}
      />

      <Drawer
        open={list.action === 'create' || !!editing}
        title={<Flex gap={8} align="center"><span>{editing ? 'Sửa nguồn tin' : 'Thêm nguồn tin'}</span><Tag color={localeColor(locale)}>{localeLabel(locale)}</Tag></Flex>}
        size={480}
        onClose={list.closeDrawer}
        footer={
          <Flex justify="flex-end" gap={8}>
            <Button onClick={list.closeDrawer}>Hủy</Button>
            <Button type="primary" loading={saving} onClick={() => form.submit()}>Lưu</Button>
          </Flex>
        }
      >
        {drawerError && <Alert type="error" showIcon title={drawerError} style={{ marginBottom: 16 }} />}
        <Form form={form} layout="vertical" onFinish={onSave} disabled={saving} requiredMark initialValues={{ isVisible: true }}>
          <Form.Item name="name" label="Tên báo" extra="Hiện dưới mỗi tin để ghi rõ nguồn." rules={[{ required: true, whitespace: true, message: 'Nhập tên nguồn tin.' }, { max: 100, message: 'Tên tối đa 100 ký tự.' }]}>
            <Input maxLength={100} placeholder="Ví dụ: VnExpress" />
          </Form.Item>
          <Form.Item
            name="url"
            label="Đường dẫn RSS"
            extra="Hệ thống đọc thử nguồn khi lưu. Nguồn không đọc được sẽ báo lỗi ngay tại đây."
            rules={[{ required: true, whitespace: true, message: 'Nhập đường dẫn RSS.' }, { pattern: /^\s*https?:\/\//i, message: 'Đường dẫn phải bắt đầu bằng http:// hoặc https://.' }]}
          >
            <Input maxLength={500} placeholder="https://vnexpress.net/rss/khoa-hoc-cong-nghe.rss" autoComplete="off" />
          </Form.Item>
          <Form.Item name="isVisible" label="Hiện trên trang chủ" valuePropName="checked"><Switch /></Form.Item>
        </Form>
      </Drawer>
    </Card>
  )
}

export default function RssFeeds() {
  return (
    <RequireRole roles={['admin']}>
      <RssFeedsContent />
    </RequireRole>
  )
}
