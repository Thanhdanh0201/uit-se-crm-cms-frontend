import { useEffect, useState } from 'react'
import { Alert, App, Button, Drawer, Empty, Form, Input, Popconfirm, Skeleton } from 'antd'
import { Plus, Trash } from '@phosphor-icons/react'
import { api, ApiError } from '../lib/api'

// DTO theo backend CommentEmailRuleDto.
type Rule = { id: string; pattern: string; note: string | null; createdAt: string }
type Values = { pattern: string; note?: string }

const errorMessage = (err: unknown) =>
  !(err instanceof ApiError) ? 'Không kết nối được máy chủ. Kiểm tra mạng rồi thử lại.'
    : err.status === 403 ? 'Bạn không có quyền thực hiện thao tác này.'
      : err.status === 404 ? 'Mục này đã được xóa trước đó.'
        : 'Không thực hiện được lúc này. Vui lòng thử lại sau.'

// Danh sách tên miền và email được phép bình luận. Dùng ở trang Người dùng và trang Bình luận.
export default function CommentEmailRulesDrawer({ open, onClose, onChanged }: { open: boolean; onClose: () => void; onChanged?: () => void }) {
  const { message } = App.useApp()
  const [form] = Form.useForm<Values>()
  const [rules, setRules] = useState<Rule[] | null>(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [reloadKey, setReloadKey] = useState(0)
  const reload = () => setReloadKey((k) => k + 1)

  useEffect(() => {
    if (!open) return
    const ctrl = new AbortController()
    setError('')
    api<Rule[]>('/api/admin/comment-email-rules', { signal: ctrl.signal })
      .then(setRules)
      .catch((err) => !ctrl.signal.aborted && setError(errorMessage(err)))
    return () => ctrl.abort()
  }, [open, reloadKey])

  async function add(values: Values) {
    if (busy) return
    setBusy(true)
    try {
      const rule = await api<Rule>('/api/admin/comment-email-rules', { method: 'POST', json: { pattern: values.pattern.trim(), note: values.note?.trim() || null } })
      message.success(`Đã thêm ${rule.pattern}.`)
      form.resetFields()
      reload()
      onChanged?.()
    } catch (err) {
      if (err instanceof ApiError && err.errors) form.setFields(Object.entries(err.errors).map(([k, errors]) => ({ name: (k[0].toLowerCase() + k.slice(1)) as keyof Values, errors })))
      else message.error(errorMessage(err))
    } finally {
      setBusy(false)
    }
  }

  async function remove(r: Rule) {
    if (busy) return
    setBusy(true)
    try {
      await api(`/api/admin/comment-email-rules/${r.id}`, { method: 'DELETE' })
      message.success(`Đã xóa ${r.pattern}.`)
      onChanged?.()
    } catch (err) {
      message.error(errorMessage(err))
    } finally {
      setBusy(false)
      reload()
    }
  }

  return (
    <Drawer open={open} title="Email được phép bình luận" size={520} onClose={onClose}>
      <p className="muted" style={{ marginTop: 0 }}>
        Tài khoản có email khớp danh sách này được bình luận, và được tạo tự động khi đăng nhập Google lần đầu.
        Quyền đặt riêng cho từng người ở trang Người dùng luôn được ưu tiên hơn danh sách này.
      </p>
      <Form form={form} layout="vertical" onFinish={add} disabled={busy}>
        <Form.Item
          name="pattern"
          label="Tên miền hoặc email"
          extra="Ví dụ gm.uit.edu.vn cho cả tên miền, hoặc một địa chỉ email đầy đủ."
          rules={[
            { required: true, whitespace: true, message: 'Nhập tên miền hoặc email.' },
            { pattern: /^\s*([^\s@]*@)?([a-z0-9]([a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,}\s*$/i, message: 'Nhập tên miền (ví dụ gm.uit.edu.vn) hoặc email đầy đủ.' },
          ]}
        >
          <Input maxLength={254} autoComplete="off" autoCapitalize="none" spellCheck={false} />
        </Form.Item>
        <Form.Item name="note" label="Ghi chú" rules={[{ max: 200, message: 'Ghi chú tối đa 200 ký tự.' }]}>
          <Input maxLength={200} placeholder="Ví dụ: Email sinh viên UIT" />
        </Form.Item>
        <Button type="primary" htmlType="submit" icon={<Plus size={16} />} loading={busy}>Thêm vào danh sách</Button>
      </Form>

      <div style={{ marginTop: 24 }}>
        {error && <Alert type="error" showIcon title="Không tải được danh sách" description={error} action={<Button size="small" onClick={reload}>Thử lại</Button>} />}
        {!rules && !error && <Skeleton active />}
        {rules?.length === 0 && <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="Danh sách trống. Chỉ quản trị viên, biên tập viên và người được cho phép riêng mới bình luận được." />}
        {rules && rules.length > 0 && (
          <ul className="slide-list" aria-label="Danh sách được phép">
            {rules.map((r) => (
              <li key={r.id} className="home-section-row">
                <div className="home-section-row__info">
                  <div style={{ fontWeight: 600, overflowWrap: 'anywhere' }}>{r.pattern.includes('@') ? r.pattern : `@${r.pattern}`}</div>
                  <div className="muted" style={{ fontSize: 'var(--text-sm)' }}>{r.note ?? (r.pattern.includes('@') ? 'Một email' : 'Mọi email thuộc tên miền')}</div>
                </div>
                <Popconfirm title={`Xóa ${r.pattern}?`} description="Người dùng khớp mục này sẽ không bình luận được nữa. Bình luận cũ vẫn giữ nguyên." okText="Xóa" cancelText="Hủy" okButtonProps={{ danger: true }} onConfirm={() => remove(r)}>
                  <Button type="text" danger icon={<Trash size={16} />} disabled={busy} aria-label={`Xóa ${r.pattern}`} />
                </Popconfirm>
              </li>
            ))}
          </ul>
        )}
      </div>
    </Drawer>
  )
}
