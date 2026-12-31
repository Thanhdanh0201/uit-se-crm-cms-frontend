import { useEffect, useState } from 'react'
import { Alert, App, Button, Card, Empty, Grid, Input, Popconfirm, Segmented, Space, Table, Tag } from 'antd'
import { Check, EnvelopeSimple, Eye, EyeSlash, Prohibit, Trash } from '@phosphor-icons/react'
import { api, ApiError } from '../../lib/api'
import { RequireRole, useAuth } from '../../lib/auth'
import { noIndex } from '../../lib/seo'
import { useListParams } from '../../lib/useListParams'
import CommentEmailRulesDrawer from '../../admin/CommentEmailRulesDrawer'

export const meta = () => noIndex('Bình luận')

// DTO theo backend AdminCommentDto.
type Reason = 'spam' | 'offensive' | 'misinformation' | 'other'
type Row = {
  id: string
  body: string
  isHidden: boolean
  isReply: boolean
  createdAt: string
  editedAt: string | null
  authorId: string
  authorName: string
  authorEmail: string | null
  authorCommentAccess: 'allow' | 'block' | null
  postId: string
  postTitle: string
  postSlug: string
  postLocale: 'vi' | 'en'
  openReports: Reason[]
}
type Page = { items: Row[]; totalItems: number; page: number; pageSize: number }

const STATUS = [
  { value: 'all', label: 'Tất cả' },
  { value: 'reported', label: 'Bị báo cáo' },
  { value: 'visible', label: 'Đang hiện' },
  { value: 'hidden', label: 'Đã ẩn' },
]
const REASON_LABEL: Record<Reason, string> = { spam: 'Quảng cáo, spam', offensive: 'Xúc phạm, thô tục', misinformation: 'Thông tin sai lệch', other: 'Lý do khác' }
const PAGE_SIZES = [10, 20, 50]
const dateFmt = new Intl.DateTimeFormat('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh', dateStyle: 'short', timeStyle: 'short' })

// URL của trang -> query của GET /api/admin/comments, bỏ giá trị lạ.
export function commentsQuery(params: URLSearchParams): string {
  const size = Number(params.get('pageSize'))
  const q = new URLSearchParams({ page: String(Math.max(1, Math.floor(Number(params.get('page')) || 1))), pageSize: String(PAGE_SIZES.includes(size) ? size : 20) })
  const status = params.get('status')
  if (status && status !== 'all' && STATUS.some((s) => s.value === status)) q.set('status', status)
  const keyword = params.get('keyword')?.trim()
  if (keyword) q.set('search', keyword)
  const postId = params.get('postId')
  if (postId && /^[0-9a-f-]{36}$/i.test(postId)) q.set('postId', postId)
  return q.toString()
}

// Gộp báo cáo cùng lý do: "Quảng cáo, spam (2)".
export function reportSummary(reasons: Reason[]): string[] {
  const count = new Map<Reason, number>()
  reasons.forEach((r) => count.set(r, (count.get(r) ?? 0) + 1))
  return [...count].map(([r, n]) => `${REASON_LABEL[r] ?? r}${n > 1 ? ` (${n})` : ''}`)
}

const errorMessage = (err: unknown) =>
  !(err instanceof ApiError) ? 'Không kết nối được máy chủ. Kiểm tra mạng rồi thử lại.'
    : err.status === 403 ? 'Bạn không có quyền thực hiện thao tác này.'
      : err.status === 404 ? 'Bình luận không còn tồn tại. Danh sách đã được tải lại.'
        : 'Không thực hiện được lúc này. Vui lòng thử lại sau.'

function CommentsContent() {
  const { message } = App.useApp()
  // Màn đủ rộng: ghim cột thao tác để không phải cuộn ngang mới thấy. Điện thoại thì không, cột ghim sẽ che nội dung.
  const pinActions = Grid.useBreakpoint().md ? ('right' as const) : undefined
  const { user: me } = useAuth()
  const list = useListParams(20)
  const query = commentsQuery(list.params)
  const status = STATUS.some((s) => s.value === list.params.get('status')) ? list.params.get('status')! : 'all'
  const postId = list.params.get('postId')
  const [data, setData] = useState<Page | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [busyId, setBusyId] = useState<string | null>(null)
  const [reloadKey, setReloadKey] = useState(0)
  const reload = () => setReloadKey((k) => k + 1)

  useEffect(() => {
    const ctrl = new AbortController()
    setLoading(true)
    setError('')
    api<Page>(`/api/admin/comments?${query}`, { signal: ctrl.signal })
      .then((r) => {
        // Xử lý hết dòng của trang cuối: lùi về trang còn dữ liệu.
        if (r.items.length === 0 && r.page > 1) list.update({ page: Math.max(1, Math.ceil(r.totalItems / r.pageSize)) })
        else setData(r)
      })
      .catch((err) => {
        if (ctrl.signal.aborted) return
        setData(null)
        setError(errorMessage(err))
      })
      .finally(() => !ctrl.signal.aborted && setLoading(false))
    return () => ctrl.abort()
  }, [query, reloadKey]) // eslint-disable-line react-hooks/exhaustive-deps

  async function run(row: Row, action: () => Promise<unknown>, success: string) {
    if (busyId) return
    setBusyId(row.id)
    try {
      await action()
      message.success(success)
    } catch (err) {
      message.error(errorMessage(err))
    } finally {
      setBusyId(null)
      reload()
    }
  }

  const setHidden = (r: Row) => run(r, () => api(`/api/admin/comments/${r.id}/hidden`, { method: 'PATCH', json: { isHidden: !r.isHidden } }), r.isHidden ? 'Đã hiện lại bình luận.' : 'Đã ẩn bình luận.')
  const filtered = Boolean(list.keyword || status !== 'all' || postId)

  return (
    <Card
      title={<Segmented value={status} options={STATUS} aria-label="Lọc theo trạng thái" onChange={(v) => list.update({ status: v === 'all' ? null : v })} />}
      extra={
        <Space wrap>
          {postId && <Tag closable onClose={(e) => { e.preventDefault(); list.update({ postId: null }) }}>Chỉ một bài viết</Tag>}
          <Input.Search
            key={list.keyword}
            allowClear
            defaultValue={list.keyword}
            placeholder="Tìm nội dung, người viết, bài"
            aria-label="Tìm bình luận"
            onSearch={(v) => list.update({ keyword: v.trim() })}
            style={{ width: 260 }}
          />
          <Button icon={<EnvelopeSimple size={16} />} onClick={() => list.update({ action: 'rules' })}>Email được phép</Button>
        </Space>
      }
    >
      {error && <Alert type="error" showIcon style={{ marginBottom: 16 }} title="Không tải được danh sách bình luận" description={error} action={<Button size="small" onClick={reload}>Thử lại</Button>} />}
      <Table<Row>
        rowKey="id"
        loading={loading}
        dataSource={data?.items ?? []}
        scroll={{ x: 'max-content' }}
        locale={{
          emptyText: error ? ' ' : (
            <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description={status === 'reported' && !list.keyword ? 'Không có bình luận nào đang bị báo cáo.' : filtered ? 'Không có bình luận khớp bộ lọc.' : 'Chưa có bình luận nào.'}>
              {filtered && <Button onClick={() => list.update({ keyword: null, status: null, postId: null })}>Xóa bộ lọc</Button>}
            </Empty>
          ),
        }}
        pagination={{
          current: list.page,
          pageSize: PAGE_SIZES.includes(list.pageSize) ? list.pageSize : 20,
          total: data?.totalItems ?? 0,
          showSizeChanger: true,
          pageSizeOptions: PAGE_SIZES,
          showTotal: (t) => `Tổng ${t} bình luận`,
          onChange: (page, pageSize) => list.update(pageSize !== list.pageSize ? { pageSize, page: 1 } : { page }),
        }}
        columns={[
          {
            title: 'Bình luận',
            key: 'body',
            render: (_, r) => (
              <div className="comment-cell">
                <div style={{ whiteSpace: 'pre-wrap' }}>{r.body}</div>
                {(r.isReply || r.editedAt || r.isHidden || r.openReports.length > 0) && <Space size={4} wrap style={{ marginTop: 4 }}>
                  {r.isReply && <Tag>Trả lời</Tag>}
                  {r.editedAt && <Tag>Đã chỉnh sửa</Tag>}
                  {r.isHidden && <Tag color="red">Đã ẩn</Tag>}
                  {reportSummary(r.openReports).map((t) => <Tag key={t} color="orange">Báo cáo: {t}</Tag>)}
                </Space>}
              </div>
            ),
          },
          {
            title: 'Người viết',
            key: 'author',
            render: (_, r) => (
              <div>
                <div style={{ fontWeight: 500 }}>{r.authorName} {r.authorCommentAccess === 'block' && <Tag color="red">Bị chặn</Tag>}</div>
                <div className="muted" style={{ fontSize: 'var(--text-xs)' }}>{r.authorEmail ?? 'Chưa có email'}</div>
              </div>
            ),
          },
          {
            title: 'Bài viết',
            key: 'post',
            render: (_, r) => (
              <a href={`${r.postLocale === 'en' ? '/en' : ''}/posts/${r.postSlug}#comments`} target="_blank" rel="noopener noreferrer" style={{ display: 'block', maxWidth: 220, whiteSpace: 'normal' }}>{r.postTitle}</a>
            ),
          },
          { title: 'Thời gian', dataIndex: 'createdAt', render: (v: string) => dateFmt.format(new Date(v)) },
          {
            title: '',
            key: 'actions',
            fixed: pinActions,
            align: 'right',
            render: (_, r) => (
              <Space size={4}>
                {r.openReports.length > 0 && !r.isHidden && (
                  <Button type="text" icon={<Check size={16} />} disabled={!!busyId} title="Bỏ qua báo cáo" aria-label={`Bỏ qua báo cáo bình luận của ${r.authorName}`} onClick={() => run(r, () => api(`/api/admin/comments/${r.id}/dismiss-reports`, { method: 'POST' }), 'Đã bỏ qua báo cáo.')} />
                )}
                <Button
                  type="text"
                  icon={r.isHidden ? <Eye size={16} /> : <EyeSlash size={16} />}
                  loading={busyId === r.id}
                  disabled={!!busyId}
                  title={r.isHidden ? 'Hiện lại' : 'Ẩn'}
                  aria-label={`${r.isHidden ? 'Hiện lại' : 'Ẩn'} bình luận của ${r.authorName}`}
                  onClick={() => setHidden(r)}
                />
                {r.authorCommentAccess !== 'block' && r.authorId !== me?.id && (
                  <Popconfirm title={`Chặn ${r.authorName} bình luận?`} description="Người này không viết hoặc sửa bình luận được nữa. Bỏ chặn ở trang Người dùng." okText="Chặn" cancelText="Hủy" okButtonProps={{ danger: true }} onConfirm={() => run(r, () => api(`/api/admin/users/${r.authorId}/comment-access`, { method: 'PATCH', json: { access: 'block' } }), `Đã chặn ${r.authorName} bình luận.`)}>
                    <Button type="text" danger icon={<Prohibit size={16} />} disabled={!!busyId} aria-label={`Chặn ${r.authorName} bình luận`} />
                  </Popconfirm>
                )}
                <Popconfirm title="Xóa bình luận này?" description="Xóa cả các trả lời bên dưới, không khôi phục được. Muốn tạm gỡ thì dùng Ẩn." okText="Xóa" cancelText="Hủy" okButtonProps={{ danger: true }} onConfirm={() => run(r, () => api(`/api/admin/comments/${r.id}`, { method: 'DELETE' }), 'Đã xóa bình luận.')}>
                  <Button type="text" danger icon={<Trash size={16} />} disabled={!!busyId} aria-label={`Xóa bình luận của ${r.authorName}`} />
                </Popconfirm>
              </Space>
            ),
          },
        ]}
      />
      <CommentEmailRulesDrawer open={list.params.get('action') === 'rules'} onClose={list.closeDrawer} />
    </Card>
  )
}

export default function Comments() {
  return (
    <RequireRole roles={['admin']}>
      <CommentsContent />
    </RequireRole>
  )
}
