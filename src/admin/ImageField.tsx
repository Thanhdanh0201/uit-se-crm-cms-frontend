import { useState } from 'react'
import { Button, Flex } from 'antd'
import { ImageSquare } from '@phosphor-icons/react'
import { MediaPicker } from './MediaPicker'

export type PickedImage = { id: string; name: string; altText: string | null; url: string | null }

// Ô chọn ảnh trong Form: hiện ảnh đang chọn, mở thư viện media để đổi. contain: hiện trọn ảnh, không cắt (logo).
export function ImageField({ value, onChange, id, title = 'Chọn ảnh cho slide', contain }: {
  value?: PickedImage | null
  onChange?: (v: PickedImage | null) => void
  id?: string
  title?: string
  contain?: boolean
}) {
  const [open, setOpen] = useState(false)
  return (
    // id của Form.Item đặt ở khung ngoài (antd cuộn tới khi lỗi); không gắn vào nút để nút giữ tên "Chọn ảnh từ thư viện".
    <div className="slide-image-field" id={id}>
      {value?.url ? (
        <img src={value.url} alt={value.altText ?? ''} className={`slide-image-field__preview ${contain ? 'slide-image-field__preview--contain' : ''}`} />
      ) : (
        <span className="slide-image-field__empty" aria-hidden><ImageSquare size={32} /></span>
      )}
      <Flex gap={8} align="center" wrap>
        <Button icon={<ImageSquare size={16} />} onClick={() => setOpen(true)}>{value ? 'Đổi ảnh' : 'Chọn ảnh từ thư viện'}</Button>
        {value && <span className="muted" style={{ fontSize: 'var(--text-sm)' }}>{value.name}</span>}
      </Flex>
      <MediaPicker
        open={open}
        kinds={['image']}
        title={title}
        onCancel={() => setOpen(false)}
        onSelect={(m) => {
          setOpen(false)
          onChange?.({ id: m.id, name: m.name, altText: m.altText, url: m.url ?? m.thumbnailUrl })
        }}
      />
    </div>
  )
}
