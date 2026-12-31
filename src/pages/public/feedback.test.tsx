// @vitest-environment jsdom
import type { ComponentType } from 'react'
import { afterEach, expect, test, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { createMemoryRouter, RouterProvider, useLoaderData } from 'react-router'
import { AuthProvider } from '../../lib/auth'
import { mockApi, ok, renderPage, reply } from '../../lib/test-utils'
import PublicLayout, { loader as layoutLoader } from '../../layouts/PublicLayout'
import Home, { loader as homeLoader } from './Home'
import Login from './Login'

// Logo, đối tác, tin công nghệ và nút Google ở trang công khai.
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const withData = (Page: ComponentType<any>) => () => <Page loaderData={useLoaderData()} />
const base = {
  '/api/auth/me': () => reply(401),
  '/api/public/home': () => ok({ featured: [], latest: [], sections: [], events: [] }),
  '/api/public/categories/tree': () => ok([]),
}
function openHome(routes: Parameters<typeof mockApi>[0]) {
  mockApi({ ...base, ...routes })
  const router = createMemoryRouter(
    [{ id: 'layouts/PublicLayout', loader: layoutLoader, Component: PublicLayout, children: [{ index: true, loader: homeLoader as never, Component: withData(Home) }] }],
    { initialEntries: ['/'] },
  )
  render(<AuthProvider><RouterProvider router={router} /></AuthProvider>)
}
const logo = (name: string, linkUrl: string | null = null) => ({ name, imageUrl: `/demo/${name}.png`, imageAlt: `Logo ${name}`, linkUrl })

test('logo header, footer, đối tác; ảnh header lỗi thì hiện lại tên Khoa', async () => {
  openHome({ '/api/public/branding': () => ok({ header: logo('khoa'), footer: logo('chan'), partners: [logo('Sao Mai', 'https://example.com'), logo('Mekong')] }) })
  const header = within(await screen.findByRole('banner'))
  fireEvent.error(header.getByRole('img', { name: 'Logo khoa' }))
  expect(await header.findByText('Khoa Công nghệ Phần mềm')).toBeTruthy()
  expect(within(screen.getByRole('contentinfo')).getByRole('img', { name: 'Logo chan' })).toBeTruthy()
  const partners = within(screen.getByRole('region', { name: 'Đối tác của Khoa' }))
  expect(partners.getAllByRole('img')).toHaveLength(2)
  expect(partners.getByRole('link').getAttribute('rel')).toBe('noopener noreferrer')
})

test('chân trang: dùng thông tin Admin nhập, ô trống không hiện; chưa nhập thì dùng mặc định', async () => {
  const footerInfo = { name: 'Khoa thử', organization: null, address: null, phone: '(028) 1234 5678, máy lẻ 9', email: null, facebookUrl: 'https://example.com/fb', youtubeUrl: null, linkedinUrl: null }
  openHome({ '/api/public/branding': () => ok({ header: null, footer: null, partners: [], footerInfo }) })
  const footer = within(await screen.findByRole('contentinfo'))
  expect(footer.getByText('Khoa thử')).toBeTruthy()
  expect(footer.getByRole('link', { name: '(028) 1234 5678' }).getAttribute('href')).toBe('tel:+842812345678')
  expect(footer.getByRole('link', { name: 'Facebook' }).getAttribute('rel')).toBe('noopener noreferrer')
  expect(footer.queryByRole('link', { name: 'YouTube' })).toBeNull()
  expect(footer.queryByText(/se@uit/)).toBeNull()
  cleanup()
  openHome({ '/api/public/branding': () => ok({ header: null, footer: null, partners: [], footerInfo: null }) })
  expect(await within(await screen.findByRole('contentinfo')).findByText('se@uit.edu.vn')).toBeTruthy()
})

test('chưa đặt logo hoặc API logo lỗi: header chữ như cũ, không có dải đối tác', async () => {
  openHome({ '/api/public/branding': () => reply(500) })
  expect(await within(await screen.findByRole('banner')).findByText('Khoa Công nghệ Phần mềm')).toBeTruthy()
  expect(screen.queryByText('Đối tác của Khoa')).toBeNull()
})

test('tin công nghệ: ghi nguồn, mở báo gốc ở thẻ mới, ảnh lỗi thì bỏ', async () => {
  openHome({ '/api/public/tech-news': () => ok([{ title: 'Chip mới', url: 'https://vnexpress.net/chip', summary: 'Tóm tắt', imageUrl: 'https://i.example.com/a.jpg', source: 'VnExpress', publishedAt: '2026-12-30T02:00:00Z' }]) })
  const link = await screen.findByRole('link', { name: /Chip mới/ })
  expect([link.getAttribute('href'), link.getAttribute('target'), link.getAttribute('rel')]).toEqual(['https://vnexpress.net/chip', '_blank', 'noopener noreferrer'])
  expect(within(link).getByText(/VnExpress/)).toBeTruthy()
  const img = link.querySelector('img')!
  expect(img.getAttribute('referrerpolicy')).toBe('no-referrer')
  fireEvent.error(img)
  await waitFor(() => expect(link.querySelector('img')).toBeNull())
})

test('không lấy được tin: ẩn cả khối, trang chủ vẫn hiện', async () => {
  openHome({ '/api/public/tech-news': () => reply(500) })
  expect(await screen.findByText('Có câu hỏi cho Khoa?')).toBeTruthy()
  expect(screen.queryByText('Tin công nghệ')).toBeNull()
})

test('đăng nhập Google: link giữ trang cần quay lại, lỗi có thông báo, mã lạ không in ra', async () => {
  mockApi(base)
  renderPage('/login?error=google_email_not_allowed&next=%2Fposts%2Fa', '/login', <Login />)
  expect((await screen.findByRole('link', { name: 'Đăng nhập bằng Google' })).getAttribute('href')).toBe('/api/auth/google?next=%2Fposts%2Fa')
  expect(screen.getByText(/Email Google này chưa được phép/)).toBeTruthy()
  cleanup()
  renderPage('/login?error=toString&next=//evil.com', '/login', <Login />)
  expect((await screen.findByRole('link', { name: 'Đăng nhập bằng Google' })).getAttribute('href')).toBe('/api/auth/google?next=%2F')
  expect(screen.queryByRole('alert')).toBeNull()
})
