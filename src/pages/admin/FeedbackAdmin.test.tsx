// @vitest-environment jsdom
import { afterEach, beforeAll, expect, test, vi } from 'vitest'
import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { App } from 'antd'
import Comments, { commentsQuery, reportSummary } from './Comments'
import Media from './Media'
import RssFeeds from './RssFeeds'
import Users from './Users'
import { mockApi, ok, renderPage, reply } from '../../lib/test-utils'

// Trang quản trị theo góp ý sau demo: bình luận, logo, nguồn RSS, quyền bình luận theo người dùng.
beforeAll(() => {
  globalThis.ResizeObserver ??= class { observe() {} unobserve() {} disconnect() {} } as unknown as typeof ResizeObserver
  window.matchMedia ??= ((query: string) => ({
    matches: false, media: query, onchange: null,
    addListener: () => {}, removeListener: () => {}, addEventListener: () => {}, removeEventListener: () => {}, dispatchEvent: () => false,
  })) as unknown as typeof window.matchMedia
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

const as = (role: string) => ({ '/api/auth/me': () => ok({ id: 'me', username: 'admin.khoa', fullName: 'Lê Thu Hà', role, email: 'admin@uit.edu.vn' }) })
const bodyOf = (call: unknown[]) => JSON.parse(String((call[1] as RequestInit).body))
const method = (call: unknown[]) => (call[1] as RequestInit | undefined)?.method ?? 'GET'

const row = { id: 'c1', body: 'Nhận làm đồ án thuê', isHidden: false, isReply: false, createdAt: '2026-12-01T02:00:00Z', editedAt: null, authorId: 'u6', authorName: 'Hồ Nhật Nam', authorEmail: 'demo.sv06@gm.uit.edu.vn', authorCommentAccess: null, postId: 'p1', postTitle: 'Học bổng SE-Talent', postSlug: 'hoc-bong', postLocale: 'en', openReports: ['spam', 'spam', 'other'] }
const page = (items: unknown[]) => ok({ items, totalItems: items.length, page: 1, pageSize: 20, totalPages: 1 })

test('commentsQuery bỏ giá trị lạ; reportSummary gộp lý do', () => {
  expect(commentsQuery(new URLSearchParams('status=reported&keyword= a &page=2&pageSize=50'))).toBe('page=2&pageSize=50&status=reported&search=a')
  expect(commentsQuery(new URLSearchParams('status=xoa&page=-4&pageSize=999&postId=1 or 1'))).toBe('page=1&pageSize=20')
  expect(reportSummary(['spam', 'spam', 'other'])).toEqual(['Quảng cáo, spam (2)', 'Lý do khác'])
})

test('bình luận: hiện báo cáo, ẩn, chặn người viết', async () => {
  const api = mockApi({ ...as('admin'), '/api/admin/comments': () => page([row]), '/api/admin/comments/c1/hidden': () => ok(), '/api/admin/users/u6/comment-access': () => ok({}) })
  renderPage('/admin/comments', '/admin/comments', <App><Comments /></App>)
  expect(await screen.findByText('Báo cáo: Quảng cáo, spam (2)')).toBeTruthy()
  expect(screen.getByRole('link', { name: 'Học bổng SE-Talent' }).getAttribute('href')).toBe('/en/posts/hoc-bong#comments')

  await userEvent.click(screen.getByRole('button', { name: 'Ẩn bình luận của Hồ Nhật Nam' }))
  expect(await screen.findByText('Đã ẩn bình luận.')).toBeTruthy()
  expect(bodyOf(api.calls('/api/admin/comments/c1/hidden')[0])).toEqual({ isHidden: true })

  await waitFor(() => expect(screen.getByRole('button', { name: 'Chặn Hồ Nhật Nam bình luận' })).toHaveProperty('disabled', false))
  await userEvent.click(screen.getByRole('button', { name: 'Chặn Hồ Nhật Nam bình luận' }))
  expect(api.calls('/api/admin/users/u6/comment-access')).toHaveLength(0)
  await userEvent.click(await screen.findByRole('button', { name: 'Chặn' }))
  await waitFor(() => expect(api.calls('/api/admin/users/u6/comment-access')).toHaveLength(1))
  expect(bodyOf(api.calls('/api/admin/users/u6/comment-access')[0])).toEqual({ access: 'block' })
})

test('email được phép: thêm quy tắc, lỗi trùng hiện dưới ô nhập', async () => {
  let duplicate = true
  const api = mockApi({
    ...as('admin'),
    '/api/admin/comments': () => page([]),
    '/api/admin/comment-email-rules': (_, init) =>
      init?.method !== 'POST' ? ok([{ id: 'r1', pattern: 'gm.uit.edu.vn', note: null, createdAt: '2026-12-01T00:00:00Z' }])
        : duplicate ? reply(400, { status: 400, errors: { Pattern: ['Tên miền hoặc email này đã có trong danh sách.'] } })
          : ok({ id: 'r2', pattern: 'ban@gmail.com', note: null, createdAt: '2026-12-01T00:00:00Z' }),
  })
  renderPage('/admin/comments?action=rules', '/admin/comments', <App><Comments /></App>)
  expect(await screen.findByText('@gm.uit.edu.vn')).toBeTruthy()
  const input = screen.getByLabelText('Tên miền hoặc email')
  const add = screen.getByRole('button', { name: /Thêm vào danh sách/ })
  const posts = () => api.calls('/api/admin/comment-email-rules').filter((c) => method(c) === 'POST')

  await userEvent.type(input, 'khong hop le')
  await userEvent.click(add)
  expect(await screen.findByText(/Nhập tên miền \(ví dụ/)).toBeTruthy()
  expect(posts()).toHaveLength(0)

  await userEvent.clear(input)
  await userEvent.type(input, 'ban@gmail.com')
  await userEvent.click(add)
  expect(await screen.findByText('Tên miền hoặc email này đã có trong danh sách.')).toBeTruthy()
  duplicate = false
  await userEvent.click(add)
  expect(await screen.findByText('Đã thêm ban@gmail.com.')).toBeTruthy()
})

const logo = (id: string, slot: string, name: string) => ({ id, slot, name, mediaId: `m-${id}`, imageUrl: `/demo/${id}.png`, imageAlt: name, linkUrl: null, sortOrder: 0, isVisible: true })

test('logo: mục chỉ Admin thấy, đổi thứ tự đối tác, gỡ logo có xác nhận', async () => {
  const api = mockApi({
    ...as('admin'),
    '/api/media': () => page([]),
    '/api/admin/brand-logos': () => ok([logo('h', 'header', 'Logo Khoa'), logo('a', 'partner', 'Sao Mai Soft'), logo('b', 'partner', 'Mekong Cloud')]),
    '/api/admin/brand-logos/order': () => ok(),
    '/api/admin/brand-logos/h': () => ok(),
  })
  renderPage('/admin/media?tab=logos', '/admin/media', <App><Media /></App>)
  expect(await screen.findByText('Sao Mai Soft')).toBeTruthy()
  expect(screen.getByText('Chân trang chưa có logo')).toBeTruthy()
  await userEvent.click(screen.getByRole('button', { name: 'Đưa Mekong Cloud lên trên' }))
  await waitFor(() => expect(api.calls('/api/admin/brand-logos/order')).toHaveLength(1))
  expect(bodyOf(api.calls('/api/admin/brand-logos/order')[0])).toEqual({ ids: ['b', 'a'] })

  await waitFor(() => expect(screen.getByRole('button', { name: 'Gỡ logo đầu trang' })).toHaveProperty('disabled', false))
  await userEvent.click(screen.getByRole('button', { name: 'Gỡ logo đầu trang' }))
  await userEvent.click(await screen.findByRole('button', { name: 'Gỡ' }))
  await waitFor(() => expect(api.calls('/api/admin/brand-logos/h').map(method)).toEqual(['DELETE']))
})

test('chân trang: chưa nhập thì điền sẵn thông tin mặc định; lưu đúng website, ô trống gửi null; chặn link sai', async () => {
  const api = mockApi({
    ...as('admin'),
    '/api/admin/brand-logos': () => ok([]),
    '/api/admin/footer-info/vi': () => ok(null),
  })
  renderPage('/admin/media?tab=logos', '/admin/media', <App><Media /></App>)
  expect(((await screen.findByLabelText('Email liên hệ')) as HTMLInputElement).value).toBe('se@uit.edu.vn')
  await userEvent.clear(screen.getByLabelText('Địa chỉ'))
  await userEvent.type(screen.getByLabelText('Facebook'), 'javascript:alert(1)')
  await userEvent.click(screen.getByRole('button', { name: 'Lưu chân trang' }))
  expect(await screen.findByText('Đường dẫn phải bắt đầu bằng http:// hoặc https://.')).toBeTruthy()
  expect(api.calls('/api/admin/footer-info/vi')).toHaveLength(1)

  await userEvent.clear(screen.getByLabelText('Facebook'))
  await userEvent.type(screen.getByLabelText('Facebook'), 'https://example.com/fb')
  await userEvent.click(screen.getByRole('button', { name: 'Lưu chân trang' }))
  await waitFor(() => expect(api.calls('/api/admin/footer-info/vi')).toHaveLength(2))
  const put = api.calls('/api/admin/footer-info/vi')[1]
  expect(method(put)).toBe('PUT')
  expect(bodyOf(put)).toMatchObject({ name: 'Khoa Công nghệ Phần mềm', address: null, facebookUrl: 'https://example.com/fb', youtubeUrl: null })
})

test('biên tập viên mở ?tab=logos: chỉ thấy thư viện, không gọi API logo', async () => {
  const api = mockApi({ ...as('editor'), '/api/media': () => page([]) })
  renderPage('/admin/media?tab=logos', '/admin/media', <App><Media /></App>)
  expect(await screen.findByText('Thư viện chưa có tài nguyên nào.')).toBeTruthy()
  expect(screen.queryByText('Logo và nhận diện')).toBeNull()
  expect(api.calls('/api/admin/brand-logos')).toHaveLength(0)
})

test('nguồn RSS: thêm nguồn không đọc được thì lỗi hiện dưới ô đường dẫn, gửi đúng website', async () => {
  const api = mockApi({
    ...as('admin'),
    '/api/admin/rss-feeds': (_, init) => (init?.method === 'POST' ? reply(400, { status: 400, errors: { Url: ['Không đọc được nguồn RSS này.'] } }) : ok([])),
  })
  renderPage('/admin/rss-feeds?locale=en&action=create', '/admin/rss-feeds', <App><RssFeeds /></App>)
  await userEvent.type(await screen.findByLabelText('Tên báo'), 'Báo thử')
  await userEvent.type(screen.getByLabelText('Đường dẫn RSS'), 'https://example.com/rss')
  await userEvent.click(screen.getByRole('button', { name: 'Lưu' }))
  expect(await screen.findByText('Không đọc được nguồn RSS này.')).toBeTruthy()
  const post = api.calls('/api/admin/rss-feeds').find((c) => method(c) === 'POST')!
  expect(bodyOf(post)).toEqual({ name: 'Báo thử', url: 'https://example.com/rss', isVisible: true, locale: 'en' })
})

test('người dùng: lọc theo quyền bình luận trên URL, chặn phải xác nhận', async () => {
  const user = { id: 'u2', email: 'an@gm.uit.edu.vn', username: 'an', fullName: 'Trần Minh An', role: 'student', isActive: true, createdAt: '2026-09-20T02:00:00Z', commentAccess: null, canComment: true }
  const api = mockApi({ ...as('admin'), '/api/admin/users': () => page([user]), '/api/admin/users/u2/comment-access': () => ok({ ...user, commentAccess: 'block', canComment: false }) })
  renderPage('/admin/users?canComment=true', '/admin/users', <App><Users /></App>)
  const line = await screen.findByRole('row', { name: /Trần Minh An/ })
  expect(String(api.calls('/api/admin/users')[0][0])).toContain('canComment=true')
  expect(within(line).getByText('Được')).toBeTruthy()

  fireEvent.mouseDown(within(line).getByRole('combobox', { name: 'Quyền bình luận của Trần Minh An' }))
  await userEvent.click(await screen.findByText('Chặn', { selector: '.ant-select-item-option-content' }))
  expect(await screen.findAllByText('Chặn Trần Minh An bình luận?')).not.toHaveLength(0) // antd lặp tiêu đề cho trình đọc màn hình
  expect(api.calls('/api/admin/users/u2/comment-access')).toHaveLength(0)
  await userEvent.click(screen.getByRole('button', { name: 'Chặn' }))
  await waitFor(() => expect(api.calls('/api/admin/users/u2/comment-access')).toHaveLength(1))
  expect(bodyOf(api.calls('/api/admin/users/u2/comment-access')[0])).toEqual({ access: 'block' })
})
