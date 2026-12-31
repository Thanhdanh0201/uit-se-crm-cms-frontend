import { useEffect, useState } from 'react'
import { Alert, App, Button, Form, Input, Skeleton, Tabs } from 'antd'
import { api } from '../lib/api'
import type { Locale } from '../lib/dictionary'
import { defaultFooterInfo, type FooterInfo } from '../lib/footer'
import { fieldErrors, mediaErrorMessage } from './media'

type Key = keyof FooterInfo
const optional = (v?: string | null) => v?.trim() || null

const LINKS: { name: Key; label: string; placeholder: string }[] = [
  { name: 'facebookUrl', label: 'Facebook', placeholder: 'https://www.facebook.com/...' },
  { name: 'youtubeUrl', label: 'YouTube', placeholder: 'https://www.youtube.com/...' },
  { name: 'linkedinUrl', label: 'LinkedIn', placeholder: 'https://www.linkedin.com/...' },
]

function LocaleForm({ locale }: { locale: Locale }) {
  const { message } = App.useApp()
  const [form] = Form.useForm<FooterInfo>()
  const [initial, setInitial] = useState<FooterInfo | null>(null)
  const [error, setError] = useState('')
  const [saveError, setSaveError] = useState('')
  const [saving, setSaving] = useState(false)
  const [reloadKey, setReloadKey] = useState(0)

  useEffect(() => {
    const ctrl = new AbortController()
    api<FooterInfo | null | undefined>(`/api/admin/footer-info/${locale}`, { signal: ctrl.signal })
      .then((info) => {
        setError('')
        setInitial(info ?? defaultFooterInfo(locale))
      })
      .catch((err) => !ctrl.signal.aborted && setError(mediaErrorMessage(err)))
    return () => ctrl.abort()
  }, [locale, reloadKey])

  async function save(v: FooterInfo) {
    if (saving) return
    setSaving(true)
    setSaveError('')
    const json: FooterInfo = {
      name: v.name.trim(), organization: optional(v.organization), address: optional(v.address), phone: optional(v.phone), email: optional(v.email),
      facebookUrl: optional(v.facebookUrl), youtubeUrl: optional(v.youtubeUrl), linkedinUrl: optional(v.linkedinUrl),
    }
    try {
      await api(`/api/admin/footer-info/${locale}`, { method: 'PUT', json })
      message.success(`Đã lưu thông tin chân trang ${locale === 'en' ? 'tiếng Anh' : 'tiếng Việt'}.`)
    } catch (err) {
      const fields = fieldErrors(err).map((f) => ({ ...f, name: f.name as Key }))
      form.setFields(fields)
      if (!fields.length) setSaveError(mediaErrorMessage(err))
    } finally {
      setSaving(false)
    }
  }

  if (error) return <Alert type="error" showIcon title="Không tải được thông tin chân trang" description={error} action={<Button size="small" onClick={() => setReloadKey((k) => k + 1)}>Thử lại</Button>} />
  if (!initial) return <Skeleton active />
  return (
    <Form form={form} name={`footer-${locale}`} layout="vertical" initialValues={initial} onFinish={save} disabled={saving} className="footer-info">
      {saveError && <Alert type="error" showIcon title={saveError} style={{ marginBottom: 16 }} />}
      <Form.Item name="name" label="Tên đơn vị" rules={[{ required: true, whitespace: true, message: 'Nhập tên đơn vị.' }]}><Input maxLength={150} /></Form.Item>
      <Form.Item name="organization" label="Tên trường"><Input maxLength={200} /></Form.Item>
      <Form.Item name="address" label="Địa chỉ" className="footer-info__wide"><Input maxLength={300} /></Form.Item>
      <Form.Item name="phone" label="Điện thoại" extra="Số máy viết trước, ghi chú viết sau. Ví dụ: (028) 3725 2002, số nội bộ 120" rules={[{ pattern: /^\s*\+?[\d(][\d\s().-]{5,}/, message: 'Điện thoại phải bắt đầu bằng số máy.' }]}><Input maxLength={100} /></Form.Item>
      <Form.Item name="email" label="Email liên hệ" rules={[{ type: 'email', message: 'Email không đúng định dạng.' }]}><Input maxLength={254} /></Form.Item>
      {LINKS.map((l) => (
        <Form.Item key={l.name} name={l.name} label={l.label} rules={[{ pattern: /^\s*https?:\/\/\S+\s*$/i, message: 'Đường dẫn phải bắt đầu bằng http:// hoặc https://.' }]}>
          <Input maxLength={500} placeholder={l.placeholder} />
        </Form.Item>
      ))}
      <div className="footer-info__wide"><Button type="primary" htmlType="submit" loading={saving}>Lưu chân trang</Button></div>
    </Form>
  )
}

// Thông tin chân trang, mỗi website một bản. Đổi thẻ ngôn ngữ không làm mất nội dung đang nhập.
export default function FooterInfoForm() {
  return (
    <section aria-labelledby="footer-info-title" style={{ marginTop: 32 }}>
      <strong id="footer-info-title">Thông tin chân trang</strong>
      <p className="muted" style={{ fontSize: 'var(--text-sm)', margin: '4px 0 8px' }}>Ô để trống thì website không hiện dòng đó. Các liên kết ở chân trang lấy từ menu chính.</p>
      <Tabs items={(['vi', 'en'] as const).map((l) => ({ key: l, label: l === 'vi' ? 'Tiếng Việt' : 'English', children: <LocaleForm locale={l} /> }))} />
    </section>
  )
}
