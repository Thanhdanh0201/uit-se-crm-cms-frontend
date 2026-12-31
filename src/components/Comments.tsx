import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Link, useLocation } from 'react-router'
import { ArrowBendUpLeft, ChatCircleText, Flag, PencilSimple, Trash } from '@phosphor-icons/react'
import { api, ApiError } from '../lib/api'
import { useAuth } from '../lib/auth'
import type { Locale } from '../lib/dictionary'
import { useDictionary } from '../lib/locale'
import Alert from './ui/Alert'
import Badge from './ui/Badge'
import Button, { buttonClass } from './ui/Button'
import ConfirmDialog from './ui/ConfirmDialog'
import { TextArea } from './ui/Field'
import Pagination from './ui/Pagination'
import { Skeleton } from './ui/States'
import './comments.css'

// DTO theo backend CommentDto / PostCommentsDto. body = null: người viết đã xóa nhưng còn trả lời bên dưới.
type Comment = { id: string; authorName: string; isStaff: boolean; isMine: boolean; body: string | null; createdAt: string; editedAt: string | null; replies: Comment[] }
type CommentPage = {
  enabled: boolean
  canComment: boolean
  deniedReason: 'signed_out' | 'blocked' | 'email_not_allowed' | null
  totalComments: number
  items: Comment[]
  totalItems: number
  page: number
  totalPages: number
}

const MAX = 2000
const REASONS = ['spam', 'offensive', 'misinformation', 'other'] as const
type Reason = (typeof REASONS)[number]

const TEXT = {
  vi: {
    title: 'Bình luận',
    write: 'Viết bình luận',
    writeReply: (name: string) => `Trả lời ${name}`,
    edit: 'Sửa bình luận',
    hint: 'Bình luận hiển thị công khai kèm họ tên của bạn.',
    send: 'Gửi bình luận',
    sendReply: 'Gửi trả lời',
    save: 'Lưu',
    cancel: 'Hủy',
    reply: 'Trả lời',
    editShort: 'Sửa',
    delete: 'Xóa',
    report: 'Báo cáo',
    edited: 'Đã chỉnh sửa',
    staff: 'Khoa',
    you: 'Bạn',
    deleted: 'Bình luận đã được người viết xóa.',
    empty: 'Chưa có bình luận. Hãy là người đầu tiên chia sẻ ý kiến.',
    required: 'Nhập nội dung bình luận.',
    signedOut: 'Đăng nhập bằng email sinh viên UIT (@gm.uit.edu.vn) để bình luận.',
    signIn: 'Đăng nhập để bình luận',
    blocked: 'Tài khoản của bạn đang bị chặn bình luận. Liên hệ Khoa nếu bạn cho rằng đây là nhầm lẫn.',
    emailNotAllowed: 'Chỉ email sinh viên UIT (@gm.uit.edu.vn) hoặc email được Khoa cho phép mới bình luận được.',
    disabled: 'Bình luận đã được tắt cho bài viết này.',
    loadError: 'Không tải được bình luận.',
    retry: 'Thử lại',
    deleteTitle: 'Xóa bình luận này?',
    deleteText: 'Bình luận sẽ không còn hiển thị và không khôi phục được.',
    reportTitle: 'Báo cáo bình luận',
    reportText: 'Chọn lý do. Quản trị viên sẽ xem xét bình luận này.',
    reportSend: 'Gửi báo cáo',
    reported: 'Đã gửi báo cáo. Cảm ơn bạn đã góp ý.',
    reasons: { spam: 'Quảng cáo, spam', offensive: 'Xúc phạm, thô tục', misinformation: 'Thông tin sai lệch', other: 'Lý do khác' },
    tooFast: 'Bạn thao tác quá nhanh. Đợi một phút rồi thử lại.',
    network: 'Chưa thực hiện được. Kiểm tra mạng rồi thử lại.',
    gone: 'Bình luận này không còn tồn tại. Danh sách đã được tải lại.',
    parentGone: 'Bình luận này không còn trả lời được. Danh sách đã được tải lại.',
  },
  en: {
    title: 'Comments',
    write: 'Write a comment',
    writeReply: (name: string) => `Reply to ${name}`,
    edit: 'Edit comment',
    hint: 'Your comment is public and shows your full name.',
    send: 'Post comment',
    sendReply: 'Post reply',
    save: 'Save',
    cancel: 'Cancel',
    reply: 'Reply',
    editShort: 'Edit',
    delete: 'Delete',
    report: 'Report',
    edited: 'Edited',
    staff: 'Faculty',
    you: 'You',
    deleted: 'This comment was deleted by its author.',
    empty: 'No comments yet. Be the first to share your thoughts.',
    required: 'Enter your comment.',
    signedOut: 'Sign in with your UIT student email (@gm.uit.edu.vn) to comment.',
    signIn: 'Sign in to comment',
    blocked: 'Your account is blocked from commenting. Contact the Faculty if you think this is a mistake.',
    emailNotAllowed: 'Only UIT student emails (@gm.uit.edu.vn) or emails approved by the Faculty can comment.',
    disabled: 'Comments are turned off for this article.',
    loadError: 'Could not load comments.',
    retry: 'Try again',
    deleteTitle: 'Delete this comment?',
    deleteText: 'The comment will no longer be shown and cannot be restored.',
    reportTitle: 'Report comment',
    reportText: 'Choose a reason. An administrator will review this comment.',
    reportSend: 'Send report',
    reported: 'Report sent. Thank you for your feedback.',
    reasons: { spam: 'Advertising or spam', offensive: 'Offensive language', misinformation: 'False information', other: 'Other' },
    tooFast: 'You are going too fast. Wait a minute and try again.',
    network: 'Something went wrong. Check your network and try again.',
    gone: 'This comment no longer exists. The list has been reloaded.',
    parentGone: 'You can no longer reply to this comment. The list has been reloaded.',
  },
}
type Text = (typeof TEXT)['vi']

function errorText(e: unknown, t: Text): string {
  if (!(e instanceof ApiError)) return t.network
  if (e.status === 429) return t.tooFast
  if (e.status === 401) return t.signedOut
  if (e.status === 404) return t.gone
  if (e.code === 'comment_blocked') return t.blocked
  if (e.code === 'comment_email_not_allowed') return t.emailNotAllowed
  if (e.code === 'comments_disabled') return t.disabled
  if (e.code === 'parent_not_available') return t.parentGone
  return t.network
}

const timeFmt = (locale: Locale) =>
  new Intl.DateTimeFormat(locale === 'en' ? 'en-US' : 'vi-VN', { timeZone: 'Asia/Ho_Chi_Minh', dateStyle: 'short', timeStyle: 'short' })

// Ô nhập dùng chung cho viết mới, trả lời và sửa. Lỗi thì giữ nguyên chữ đã gõ.
function CommentForm({ label, submitLabel, initial = '', autoFocus, t, onSubmit, onCancel }: {
  label: string
  submitLabel: string
  initial?: string
  autoFocus?: boolean
  t: Text
  onSubmit: (body: string) => Promise<void>
  onCancel?: () => void
}) {
  const [body, setBody] = useState(initial)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const busyRef = useRef(false)

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (busyRef.current) return // chống gửi trùng (NFR-08)
    if (!body.trim()) return setError(t.required)
    busyRef.current = true
    setBusy(true)
    setError('')
    try {
      await onSubmit(body.trim())
      setBody('')
    } catch (err) {
      setError(errorText(err, t))
    } finally {
      busyRef.current = false
      setBusy(false)
    }
  }

  return (
    <form className="comment-form" onSubmit={submit} noValidate>
      <TextArea
        label={label}
        hint={onCancel ? undefined : t.hint}
        error={error || undefined}
        rows={3}
        maxLength={MAX}
        value={body}
        autoFocus={autoFocus}
        onFocus={(e) => autoFocus && e.target.setSelectionRange(e.target.value.length, e.target.value.length)} // sửa thì viết tiếp ở cuối
        readOnly={busy}
        onChange={(e) => setBody(e.target.value)}
      />
      <div className="comment-form__actions">
        <span className="muted" aria-hidden>{body.length}/{MAX}</span>
        {onCancel && <Button variant="ghost" size="sm" onClick={onCancel} disabled={busy}>{t.cancel}</Button>}
        <Button type="submit" size="sm" loading={busy}>{submitLabel}</Button>
      </div>
    </form>
  )
}

// Bình luận dưới bài viết. Tải ở trình duyệt vì quyền bình luận phụ thuộc phiên đăng nhập; server vẫn kiểm tra lại mọi thao tác.
export default function Comments({ postId }: { postId: string }) {
  const { user, loading: authLoading } = useAuth()
  const { pathname } = useLocation()
  const { locale, lPath } = useDictionary()
  const t = TEXT[locale]
  const userId = user?.id
  const [page, setPage] = useState(1)
  const [data, setData] = useState<CommentPage | null>(null)
  const [failed, setFailed] = useState(false)
  const [reloadKey, setReloadKey] = useState(0)
  // Mỗi lúc chỉ mở một ô trả lời hoặc sửa.
  const [open, setOpen] = useState<{ id: string; mode: 'reply' | 'edit' } | null>(null)
  const [dialog, setDialog] = useState<{ id: string; mode: 'delete' | 'report' } | null>(null)
  const [reason, setReason] = useState<Reason>('spam')
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState<{ tone: 'success' | 'danger'; text: string } | null>(null)
  const topRef = useRef<HTMLElement>(null)

  useEffect(() => {
    if (authLoading) return // chờ khôi phục phiên để server biết người đang đọc
    const ctrl = new AbortController()
    setFailed(false)
    api<CommentPage>(`/api/public/posts/${postId}/comments?page=${page}`, { signal: ctrl.signal })
      .then((r) => {
        // Xóa bình luận cuối cùng của trang cuối: lùi về trang còn dữ liệu.
        if (r.items.length === 0 && page > 1) setPage(Math.max(1, r.totalPages))
        else setData(r)
      })
      .catch(() => !ctrl.signal.aborted && setFailed(true))
    return () => ctrl.abort()
  }, [postId, page, userId, authLoading, reloadKey])

  const reload = () => setReloadKey((k) => k + 1)

  // Bình luận đích không còn (404, 422) thì tải lại để danh sách khớp server.
  async function mutate(action: () => Promise<unknown>) {
    setNotice(null)
    try {
      await action()
    } catch (e) {
      if (e instanceof ApiError && (e.status === 404 || e.status === 403 || e.status === 422)) {
        setNotice({ tone: 'danger', text: errorText(e, t) })
        reload()
      }
      throw e
    }
    reload()
  }

  const create = (body: string, parentId?: string) =>
    mutate(() => api(`/api/comments/posts/${postId}`, { method: 'POST', json: { body, parentId } })).then(() => {
      setOpen(null)
      if (!parentId) setPage(1) // bình luận mới nằm đầu danh sách
    })

  const save = (id: string, body: string) =>
    mutate(() => api(`/api/comments/${id}`, { method: 'PUT', json: { body } })).then(() => setOpen(null))

  async function confirmDialog() {
    if (!dialog || busy) return
    setBusy(true)
    try {
      if (dialog.mode === 'delete') await mutate(() => api(`/api/comments/${dialog.id}`, { method: 'DELETE' }))
      else {
        await mutate(() => api(`/api/comments/${dialog.id}/report`, { method: 'POST', json: { reason } }))
        setNotice({ tone: 'success', text: t.reported })
      }
    } catch (e) {
      setNotice({ tone: 'danger', text: errorText(e, t) })
    } finally {
      setBusy(false)
      setDialog(null)
    }
  }

  const fmt = timeFmt(locale)
  const canWrite = !!data?.enabled && data.canComment

  function renderComment(c: Comment, root: Comment) {
    if (c.body === null) return <p className="comment__deleted">{t.deleted}</p>
    const isOpen = open?.id === c.id
    return (
      <article className="comment" aria-label={`${c.authorName}, ${fmt.format(new Date(c.createdAt))}`}>
        <header className="comment__head">
          <span className="comment__avatar" aria-hidden>{(c.authorName.trim().split(/\s+/).pop() ?? '?').charAt(0).toUpperCase()}</span>
          <strong>{c.authorName}</strong>
          {c.isStaff && <Badge tone="brand">{t.staff}</Badge>}
          {c.isMine && <Badge>{t.you}</Badge>}
          <span className="muted comment__time">
            <time dateTime={c.createdAt}>{fmt.format(new Date(c.createdAt))}</time>
            {c.editedAt && <span title={fmt.format(new Date(c.editedAt))}> · {t.edited}</span>}
          </span>
        </header>
        {isOpen && open.mode === 'edit' ? (
          <CommentForm key={`edit-${c.id}`} label={t.edit} submitLabel={t.save} initial={c.body} autoFocus t={t} onSubmit={(b) => save(c.id, b)} onCancel={() => setOpen(null)} />
        ) : (
          <>
            <p className="comment__body">{c.body}</p>
            <div className="comment__actions">
              {canWrite && root.body !== null && c.id === root.id && (
                <button type="button" onClick={() => setOpen({ id: c.id, mode: 'reply' })}><ArrowBendUpLeft size={14} aria-hidden /> {t.reply}</button>
              )}
              {c.isMine && canWrite && <button type="button" onClick={() => setOpen({ id: c.id, mode: 'edit' })}><PencilSimple size={14} aria-hidden /> {t.editShort}</button>}
              {c.isMine && <button type="button" onClick={() => setDialog({ id: c.id, mode: 'delete' })}><Trash size={14} aria-hidden /> {t.delete}</button>}
              {user && !c.isMine && (
                <button type="button" onClick={() => { setReason('spam'); setDialog({ id: c.id, mode: 'report' }) }}><Flag size={14} aria-hidden /> {t.report}</button>
              )}
            </div>
          </>
        )}
        {isOpen && open.mode === 'reply' && (
          <CommentForm key={`reply-${c.id}`} label={t.writeReply(c.authorName)} submitLabel={t.sendReply} autoFocus t={t} onSubmit={(b) => create(b, c.id)} onCancel={() => setOpen(null)} />
        )}
      </article>
    )
  }

  return (
    <section id="comments" ref={topRef} className="comments" aria-labelledby="comments-title">
      <h2 id="comments-title"><ChatCircleText size={22} aria-hidden /> {t.title}{data ? ` (${data.totalComments})` : ''}</h2>

      {failed && (
        // Không dùng role="alert": bình luận là phần phụ, lỗi tải không được cắt ngang người đang nghe đọc bài.
        <p className="comments__failed">{t.loadError} <Button variant="secondary" size="sm" onClick={reload}>{t.retry}</Button></p>
      )}
      {!data && !failed && <Skeleton lines={3} />}

      {data && (
        <>
          {!data.enabled ? (
            <Alert>{t.disabled}</Alert>
          ) : data.canComment ? (
            <CommentForm label={t.write} submitLabel={t.send} t={t} onSubmit={(b) => create(b)} />
          ) : data.deniedReason === 'signed_out' ? (
            <div className="comments__signin">
              <p>{t.signedOut}</p>
              <Link to={`${lPath('/login')}?next=${encodeURIComponent(`${pathname}#comments`)}`} className={buttonClass('primary', 'sm')}>{t.signIn}</Link>
            </div>
          ) : (
            <Alert tone="warning">{data.deniedReason === 'blocked' ? t.blocked : t.emailNotAllowed}</Alert>
          )}

          <div aria-live="polite">{notice && <Alert tone={notice.tone}>{notice.text}</Alert>}</div>

          {data.items.length === 0 ? (
            data.enabled && <p className="muted">{t.empty}</p>
          ) : (
            <ol className="comments__list">
              {data.items.map((c) => (
                <li key={c.id}>
                  {renderComment(c, c)}
                  {c.replies.length > 0 && (
                    <ol className="comments__replies">
                      {c.replies.map((r) => <li key={r.id}>{renderComment(r, c)}</li>)}
                    </ol>
                  )}
                </li>
              ))}
            </ol>
          )}
          {data.totalPages > 1 && (
            <Pagination page={data.page} totalPages={data.totalPages} onPageChange={(p) => { setPage(p); topRef.current?.scrollIntoView() }} />
          )}
        </>
      )}

      <ConfirmDialog
        open={!!dialog}
        title={dialog?.mode === 'report' ? t.reportTitle : t.deleteTitle}
        confirmLabel={dialog?.mode === 'report' ? t.reportSend : t.delete}
        cancelLabel={t.cancel}
        danger={dialog?.mode === 'delete'}
        loading={busy}
        onConfirm={confirmDialog}
        onCancel={() => setDialog(null)}
      >
        {dialog?.mode === 'report' ? (
          <fieldset className="comments__reasons">
            <legend>{t.reportText}</legend>
            {REASONS.map((r) => (
              <label key={r} className="ui-check">
                <input type="radio" name="report-reason" value={r} checked={reason === r} onChange={() => setReason(r)} />
                {t.reasons[r]}
              </label>
            ))}
          </fieldset>
        ) : t.deleteText}
      </ConfirmDialog>
    </section>
  )
}
