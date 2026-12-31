import { useEffect, useState } from 'react'
import { Alert, App, Button, Drawer, Empty, Flex, Form, Input, Popconfirm, Skeleton, Switch, Tag, Tooltip } from 'antd'
import { ArrowDown, ArrowUp, Info, PencilSimple, Plus, Trash } from '@phosphor-icons/react'
import { api, ApiError } from '../lib/api'
import { useListParams } from '../lib/useListParams'
import { isSafeLink } from '../pages/admin/HomeSlides'
import { moveId } from '../pages/admin/HomeSections'
import FooterInfoForm from './FooterInfoForm'
import { ImageField, type PickedImage } from './ImageField'
import { fieldErrors, mediaErrorMessage } from './media'

// DTO theo backend BrandLogoDto.
type Slot = 'header' | 'footer' | 'partner'
type BrandLogo = { id: string; slot: Slot; name: string; mediaId: string; imageUrl: string | null; imageAlt: string | null; linkUrl: string | null; sortOrder: number; isVisible: boolean }
type Values = { image?: PickedImage | null; name: string; linkUrl?: string; isVisible: boolean }

const FIXED: { slot: 'header' | 'footer'; title: string; hint: string; empty: string }[] = [
  { slot: 'header', title: 'Logo Khoa ở đầu trang', hint: 'Thay cho tên Khoa bằng chữ, cao 44px. Nên dùng logo ngang, nền trong suốt.', empty: 'Đang hiện tên Khoa bằng chữ' },
  { slot: 'footer', title: 'Logo ở chân trang', hint: 'Hiện phía trên thông tin liên hệ, cao 64px.', empty: 'Chân trang chưa có logo' },
]
const SLOT_LABEL: Record<Slot, string> = { header: 'logo đầu trang', footer: 'logo chân trang', partner: 'logo đối tác' }

const errorMessage = (err: unknown) =>
  err instanceof ApiError && err.status === 404 && !err.code ? 'Logo không còn tồn tại. Danh sách đã được tải lại.' : mediaErrorMessage(err)

// Mục "Logo và nhận diện" trong Thư viện media (chỉ Admin). Ảnh lấy từ thư viện, dùng chung cho hai website.
export default function BrandLogos() {
  const { message } = App.useApp()
  const list = useListParams()
  const [form] = Form.useForm<Values>()
  const [logos, setLogos] = useState<BrandLogo[] | null>(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [drawerError, setDrawerError] = useState('')
  const [reloadKey, setReloadKey] = useState(0)
  const reload = () => setReloadKey((k) => k + 1)

  const editing = list.action === 'edit' ? (logos?.find((l) => l.id === list.id) ?? null) : null
  const param = list.params.get('slot')
  const slot: Slot = editing?.slot ?? (param === 'header' || param === 'footer' ? param : 'partner')
  const partners = logos?.filter((l) => l.slot === 'partner') ?? []

  useEffect(() => {
    const ctrl = new AbortController()
    setError('')
    api<BrandLogo[]>('/api/admin/brand-logos', { signal: ctrl.signal })
      .then(setLogos)
      .catch((err) => !ctrl.signal.aborted && setError(errorMessage(err)))
    return () => ctrl.abort()
  }, [reloadKey])

  useEffect(() => {
    setDrawerError('')
    form.resetFields()
    if (list.action === 'create') form.setFieldsValue({ image: null, name: slot === 'partner' ? '' : 'Khoa Công nghệ Phần mềm', linkUrl: '', isVisible: true })
    if (editing) form.setFieldsValue({ image: { id: editing.mediaId, name: editing.name, altText: editing.imageAlt, url: editing.imageUrl }, name: editing.name, linkUrl: editing.linkUrl ?? '', isVisible: editing.isVisible })
  }, [list.action, editing, slot, form])

  const close = () => list.update({ action: null, id: null, slot: null })

  async function run(action: () => Promise<unknown>, success: string) {
    if (busy) return
    setBusy(true)
    try {
      await action()
      message.success(success)
      reload()
    } catch (err) {
      message.error(errorMessage(err))
      if (err instanceof ApiError && err.status === 404) reload()
    } finally {
      setBusy(false)
    }
  }

  const remove = (l: BrandLogo) => run(() => api(`/api/admin/brand-logos/${l.id}`, { method: 'DELETE' }), `Đã gỡ ${SLOT_LABEL[l.slot]} "${l.name}".`)
  const move = (index: number, dir: -1 | 1) =>
    run(() => api('/api/admin/brand-logos/order', { method: 'PUT', json: { ids: moveId(partners.map((p) => p.id), index, dir) } }), 'Đã đổi thứ tự.')
  const toggle = (l: BrandLogo) =>
    run(
      () => api(`/api/admin/brand-logos/${l.id}`, { method: 'PUT', json: { slot: l.slot, name: l.name, mediaId: l.mediaId, linkUrl: l.linkUrl, isVisible: !l.isVisible } }),
      l.isVisible ? `Đã ẩn logo "${l.name}".` : `Đã hiện logo "${l.name}".`,
    )

  async function onSave(values: Values) {
    if (busy) return
    setBusy(true)
    setDrawerError('')
    const json = { slot, name: values.name.trim(), mediaId: values.image!.id, linkUrl: values.linkUrl?.trim() || null, isVisible: values.isVisible }
    try {
      if (editing) await api(`/api/admin/brand-logos/${editing.id}`, { method: 'PUT', json })
      else await api('/api/admin/brand-logos', { method: 'POST', json })
      message.success(`Đã lưu ${SLOT_LABEL[slot]}.`)
      close()
      reload()
    } catch (err) {
      const fields = fieldErrors(err).map((f) => ({ ...f, name: (f.name === 'mediaId' ? 'image' : f.name) as keyof Values }))
      form.setFields(fields)
      if (!fields.length) setDrawerError(errorMessage(err))
    } finally {
      setBusy(false)
    }
  }

  const confirmRemove = (l: BrandLogo, button: React.ReactNode) => (
    <Popconfirm title={`Gỡ ${SLOT_LABEL[l.slot]} "${l.name}"?`} description="Logo không còn hiện trên website. Ảnh vẫn còn trong thư viện media." okText="Gỡ" cancelText="Hủy" okButtonProps={{ danger: true }} onConfirm={() => remove(l)}>
      {button}
    </Popconfirm>
  )

  return (
    <>
      <Flex gap={8} align="center" className="muted" style={{ fontSize: 'var(--text-sm)', marginBottom: 16 }}>
        <Info size={16} aria-hidden style={{ flex: 'none' }} />
        Logo dùng chung cho website tiếng Việt và tiếng Anh. Tải ảnh lên ở mục Thư viện trước, rồi chọn ở đây.
      </Flex>
      {error && <Alert type="error" showIcon style={{ marginBottom: 16 }} title="Không tải được danh sách logo" description={error} action={<Button size="small" onClick={reload}>Thử lại</Button>} />}
      {!logos && !error && <Skeleton active />}
      {logos && (
        <>
          <div className="logo-slots">
            {FIXED.map((f) => {
              const logo = logos.find((l) => l.slot === f.slot)
              return (
                <section key={f.slot} className="logo-slot" aria-label={f.title}>
                  <strong>{f.title} {logo && !logo.isVisible && <Tag>Đang ẩn</Tag>}</strong>
                  <div className="logo-slot__preview">{logo?.imageUrl ? <img src={logo.imageUrl} alt={logo.imageAlt ?? logo.name} /> : <span>{f.empty}</span>}</div>
                  <span className="muted" style={{ fontSize: 'var(--text-sm)' }}>{f.hint}</span>
                  <Flex gap={8}>
                    {logo ? (
                      <>
                        <Button icon={<PencilSimple size={16} />} onClick={() => list.openEdit(logo.id)} aria-label={`Sửa ${SLOT_LABEL[f.slot]}`}>Sửa</Button>
                        {confirmRemove(logo, <Button danger icon={<Trash size={16} />} disabled={busy} aria-label={`Gỡ ${SLOT_LABEL[f.slot]}`}>Gỡ</Button>)}
                      </>
                    ) : (
                      <Button icon={<Plus size={16} />} onClick={() => list.update({ action: 'create', id: null, slot: f.slot })} aria-label={`Đặt ${SLOT_LABEL[f.slot]}`}>Đặt logo</Button>
                    )}
                  </Flex>
                </section>
              )
            })}
          </div>

          <Flex justify="space-between" align="center" gap={8} style={{ marginBottom: 12 }}>
            <strong>Đối tác của Khoa ({partners.length})</strong>
            <Button type="primary" icon={<Plus size={16} />} onClick={() => list.update({ action: 'create', id: null, slot: 'partner' })}>Thêm đối tác</Button>
          </Flex>
          {partners.length === 0 ? (
            <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="Chưa có đối tác nào. Website chưa hiện dải logo đối tác." />
          ) : (
            <ol className="slide-list" aria-label="Thứ tự logo đối tác">
              {partners.map((l, i) => (
                <li key={l.id} className="home-section-row" style={{ opacity: l.isVisible ? 1 : 0.65 }}>
                  <span className="muted home-section-row__index">{i + 1}</span>
                  {l.imageUrl && <img src={l.imageUrl} alt="" className="logo-row__thumb" />}
                  <div className="home-section-row__info">
                    <div style={{ fontWeight: 600 }}>{l.name} {!l.isVisible && <Tag>Đang ẩn</Tag>}</div>
                    <div className="muted" style={{ fontSize: 'var(--text-sm)', overflowWrap: 'anywhere' }}>{l.linkUrl ?? 'Không gắn đường dẫn'}</div>
                  </div>
                  <div className="home-section-row__actions">
                    <Switch checked={l.isVisible} disabled={busy} onChange={() => toggle(l)} aria-label={`${l.isVisible ? 'Ẩn' : 'Hiện'} logo ${l.name}`} />
                    <Tooltip title="Lên trên"><Button type="text" icon={<ArrowUp size={16} />} aria-label={`Đưa ${l.name} lên trên`} disabled={busy || i === 0} onClick={() => move(i, -1)} /></Tooltip>
                    <Tooltip title="Xuống dưới"><Button type="text" icon={<ArrowDown size={16} />} aria-label={`Đưa ${l.name} xuống dưới`} disabled={busy || i === partners.length - 1} onClick={() => move(i, 1)} /></Tooltip>
                    <Tooltip title="Sửa"><Button type="text" icon={<PencilSimple size={16} />} aria-label={`Sửa ${l.name}`} onClick={() => list.openEdit(l.id)} /></Tooltip>
                    {confirmRemove(l, <Button type="text" danger icon={<Trash size={16} />} disabled={busy} aria-label={`Gỡ ${l.name}`} />)}
                  </div>
                </li>
              ))}
            </ol>
          )}
        </>
      )}
      <FooterInfoForm />

      <Drawer
        open={list.action === 'create' || !!editing}
        title={`${editing ? 'Sửa' : 'Thêm'} ${SLOT_LABEL[slot]}`}
        size={480}
        onClose={close}
        footer={
          <Flex justify="flex-end" gap={8}>
            <Button onClick={close}>Hủy</Button>
            <Button type="primary" loading={busy} onClick={() => form.submit()}>Lưu</Button>
          </Flex>
        }
      >
        {drawerError && <Alert type="error" showIcon title={drawerError} style={{ marginBottom: 16 }} />}
        <Form form={form} layout="vertical" onFinish={onSave} disabled={busy} requiredMark>
          <Form.Item name="image" label="Ảnh logo" extra="Nên dùng PNG hoặc WebP nền trong suốt." rules={[{ required: true, message: 'Chọn ảnh logo.' }]}>
            <ImageField title="Chọn ảnh logo" contain />
          </Form.Item>
          <Form.Item name="name" label={slot === 'partner' ? 'Tên đối tác' : 'Tên logo'} extra="Hiện thay ảnh khi ảnh không tải được." rules={[{ required: true, whitespace: true, message: 'Nhập tên.' }, { max: 150, message: 'Tên tối đa 150 ký tự.' }]}>
            <Input maxLength={150} />
          </Form.Item>
          {slot === 'partner' && (
            <Form.Item
              name="linkUrl"
              label="Website đối tác"
              extra="Không bắt buộc. Mở trong thẻ mới khi bấm vào logo."
              rules={[{ validator: (_, v?: string) => (!v?.trim() || isSafeLink(v) ? Promise.resolve() : Promise.reject(new Error('Đường dẫn phải bắt đầu bằng http:// hoặc https://.'))) }]}
            >
              <Input maxLength={500} placeholder="https://" />
            </Form.Item>
          )}
          <Form.Item name="isVisible" label="Hiển thị trên website" valuePropName="checked"><Switch /></Form.Item>
        </Form>
      </Drawer>
    </>
  )
}
