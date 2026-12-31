// @vitest-environment jsdom
import { afterEach, beforeAll, expect, test, vi } from 'vitest'
import { cleanup, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import Comments from './Comments'
import { deferred, mockApi, ok, renderPage, reply } from '../lib/test-utils'

beforeAll(() => {
  // jsdom chưa có <dialog>.showModal.
  HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) { this.open = true }
  HTMLDialogElement.prototype.close ??= function (this: HTMLDialogElement) { this.open = false }
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

const LIST = '/api/public/posts/p1/comments'
const student = { '/api/auth/me': () => ok({ id: 's1', username: 'sv01', fullName: 'Trần Minh Khôi', role: 'student', email: 'sv01@gm.uit.edu.vn' }) }
const guest = { '/api/auth/me': () => reply(401) }
const comment = (id: string, over = {}) => ({ id, authorName: 'Lê Ngọc Bảo Trân', isStaff: false, isMine: false, body: `Nội dung ${id}`, createdAt: '2026-12-01T02:00:00Z', editedAt: null, replies: [], ...over })
const list = (items: unknown[], over = {}) => ok({ enabled: true, canComment: true, deniedReason: null, totalComments: items.length, items, totalItems: items.length, page: 1, pageSize: 10, totalPages: 1, ...over })
const open = (path = '/posts/bai-1') => renderPage(path, path, <Comments postId="p1" />)
const bodyOf = (call: unknown[]) => JSON.parse(String((call[1] as RequestInit).body))

test('khách: đọc được bình luận, có link đăng nhập quay lại đúng bài, không có ô viết hay nút báo cáo', async () => {
  mockApi({ ...guest, [LIST]: () => list([comment('c1')], { canComment: false, deniedReason: 'signed_out' }) })
  open()
  expect(await screen.findByText('Nội dung c1')).toBeTruthy()
  expect(screen.getByRole('link', { name: 'Đăng nhập để bình luận' }).getAttribute('href')).toBe('/login?next=%2Fposts%2Fbai-1%23comments')
  expect(screen.queryByRole('textbox')).toBeNull()
  expect(screen.queryByRole('button', { name: 'Báo cáo' })).toBeNull()
})

test.each([
  ['blocked', /đang bị chặn bình luận/],
  ['email_not_allowed', /Chỉ email sinh viên UIT/],
])('bị từ chối vì %s: nói rõ lý do', async (deniedReason, text) => {
  mockApi({ ...student, [LIST]: () => list([], { canComment: false, deniedReason }) })
  open()
  expect(await screen.findByText(text)).toBeTruthy()
  expect(screen.queryByRole('textbox')).toBeNull()
})

test('bài tắt bình luận: vẫn đọc được bình luận cũ, không trả lời được', async () => {
  mockApi({ ...student, [LIST]: () => list([comment('c1')], { enabled: false }) })
  open()
  expect(await screen.findByText('Nội dung c1')).toBeTruthy()
  expect(screen.getByText('Bình luận đã được tắt cho bài viết này.')).toBeTruthy()
  expect(screen.queryByRole('button', { name: 'Trả lời' })).toBeNull()
})

test('gửi bình luận: chặn rỗng, chặn gửi trùng, tải lại danh sách', async () => {
  const gate = deferred<Response>()
  const items: unknown[] = []
  const api = mockApi({ ...student, [LIST]: () => list(items), '/api/comments/posts/p1': () => gate.promise })
  open()
  const box = await screen.findByLabelText(/Viết bình luận/)
  const send = screen.getByRole('button', { name: 'Gửi bình luận' })
  await userEvent.click(send)
  expect(await screen.findByText('Nhập nội dung bình luận.')).toBeTruthy()

  await userEvent.type(box, '  Bài rất hay  ')
  await userEvent.click(send)
  await userEvent.click(send)
  expect(api.calls('/api/comments/posts/p1')).toHaveLength(1)
  expect(bodyOf(api.calls('/api/comments/posts/p1')[0])).toEqual({ body: 'Bài rất hay' })

  items.push(comment('moi', { isMine: true, body: 'Bài rất hay' }))
  gate.resolve(ok({}, '', 201))
  expect(await screen.findByText('Bài rất hay', { selector: 'p' })).toBeTruthy()
  expect(box).toHaveProperty('value', '')
})

test('lỗi khi gửi: giữ nguyên chữ đã gõ và báo lý do', async () => {
  mockApi({ ...student, [LIST]: () => list([]), '/api/comments/posts/p1': () => reply(429, { status: 429, code: 'rate_limited' }) })
  open()
  const box = await screen.findByLabelText(/Viết bình luận/)
  await userEvent.type(box, 'Xin chào')
  await userEvent.click(screen.getByRole('button', { name: 'Gửi bình luận' }))
  expect(await screen.findByText(/thao tác quá nhanh/)).toBeTruthy()
  expect(box).toHaveProperty('value', 'Xin chào')
})

test('trả lời gắn vào bình luận gốc; trả lời không có nút trả lời tiếp', async () => {
  const api = mockApi({ ...student, [LIST]: () => list([comment('c1', { replies: [comment('r1', { isStaff: true, authorName: 'Ban Biên Tập' })] })]), '/api/comments/posts/p1': () => ok({}) })
  open()
  await screen.findByText('Nội dung r1')
  expect(screen.getAllByRole('button', { name: 'Trả lời' })).toHaveLength(1)
  await userEvent.click(screen.getByRole('button', { name: 'Trả lời' }))
  await userEvent.type(screen.getByLabelText(/Trả lời Lê Ngọc Bảo Trân/), 'Cảm ơn bạn')
  await userEvent.click(screen.getByRole('button', { name: 'Gửi trả lời' }))
  await waitFor(() => expect(api.calls('/api/comments/posts/p1')).toHaveLength(1))
  expect(bodyOf(api.calls('/api/comments/posts/p1')[0])).toEqual({ body: 'Cảm ơn bạn', parentId: 'c1' })
})

test('bình luận của mình: sửa, xóa có xác nhận; không tự báo cáo được', async () => {
  const api = mockApi({ ...student, [LIST]: () => list([comment('c1', { isMine: true, editedAt: '2026-12-01T03:00:00Z' })]), '/api/comments/c1': () => ok() })
  open()
  expect(await screen.findByText(/Đã chỉnh sửa/)).toBeTruthy()
  expect(screen.queryByRole('button', { name: 'Báo cáo' })).toBeNull()

  await userEvent.click(screen.getByRole('button', { name: 'Sửa' }))
  const box = screen.getByLabelText(/Sửa bình luận/)
  await userEvent.clear(box)
  await userEvent.type(box, 'Đã sửa lại')
  await userEvent.click(screen.getByRole('button', { name: 'Lưu' }))
  await waitFor(() => expect(api.calls('/api/comments/c1')).toHaveLength(1))
  expect(bodyOf(api.calls('/api/comments/c1')[0])).toEqual({ body: 'Đã sửa lại' })

  await userEvent.click(await screen.findByRole('button', { name: 'Xóa' }))
  expect(api.calls('/api/comments/c1')).toHaveLength(1) // chưa xác nhận thì chưa gọi
  await userEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Xóa' }))
  await waitFor(() => expect(api.calls('/api/comments/c1')).toHaveLength(2))
  expect((api.calls('/api/comments/c1')[1][1] as RequestInit).method).toBe('DELETE')
})

test('báo cáo vi phạm: chọn lý do rồi gửi', async () => {
  const api = mockApi({ ...student, [LIST]: () => list([comment('c1')]), '/api/comments/c1/report': () => ok() })
  open()
  await userEvent.click(await screen.findByRole('button', { name: 'Báo cáo' }))
  await userEvent.click(screen.getByLabelText('Thông tin sai lệch'))
  await userEvent.click(screen.getByRole('button', { name: 'Gửi báo cáo' }))
  expect(await screen.findByText(/Đã gửi báo cáo/)).toBeTruthy()
  expect(bodyOf(api.calls('/api/comments/c1/report')[0])).toEqual({ reason: 'misinformation' })
})

test('bình luận đã bị người viết xóa: giữ chỗ, vẫn hiện trả lời; nội dung có thẻ HTML chỉ là chữ', async () => {
  mockApi({ ...student, [LIST]: () => list([comment('c1', { body: null, replies: [comment('r1', { body: '<img src=x onerror=alert(1)>' })] })]) })
  const { container } = open()
  expect(await screen.findByText('Bình luận đã được người viết xóa.')).toBeTruthy()
  expect(screen.getByText('<img src=x onerror=alert(1)>')).toBeTruthy()
  expect(container.querySelector('img')).toBeNull()
  expect(screen.queryByRole('button', { name: 'Trả lời' })).toBeNull()
})

test('website tiếng Anh: chữ tiếng Anh, link đăng nhập /en', async () => {
  mockApi({ ...guest, [LIST]: () => list([], { canComment: false, deniedReason: 'signed_out' }) })
  open('/en/posts/post-1')
  expect((await screen.findByRole('link', { name: 'Sign in to comment' })).getAttribute('href')).toContain('/en/login?next=')
})
