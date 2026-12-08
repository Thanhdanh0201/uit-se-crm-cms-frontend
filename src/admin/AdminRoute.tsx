import { lazy, Suspense } from 'react'
import { redirect, type ClientLoaderFunctionArgs, type LoaderFunctionArgs } from 'react-router'
import { API_BASE_URL, ApiError, api } from '../lib/api'
import { CHANGE_PASSWORD_PATH, fromMe, getCachedUser, RequireRole, setCachedUser, type Me } from '../lib/auth'
import { noIndex } from '../lib/seo'

// Lazy-load AdminLayout (chứa antd, menu, sidebar) để user không có quyền không phải tải bundle admin.
const AdminLayout = lazy(() => import('./AdminLayout'))

// 1. Server SSR loader: kiểm tra phiên nếu cookie có trong request.
// Khi frontend và backend khác host, cookie HttpOnly của backend không được gửi tới SSR frontend.
export async function loader({ request }: LoaderFunctionArgs) {
  const url = new URL(request.url)
  const next = encodeURIComponent(url.pathname + url.search)
  const cookie = request.headers.get('Cookie') ?? ''

  // Để clientLoader kiểm tra phiên trực tiếp với backend bằng cookie của backend.
  if (!cookie.includes('access_token')) return null

  try {
    const res = await fetch(`${API_BASE_URL}/api/auth/me`, {
      headers: { Cookie: cookie, Accept: 'application/json' },
    })
    if (!res.ok) {
      if (res.status === 403) throw redirect('/403')
      throw redirect(`/login?next=${next}`)
    }
    const body = await res.json()
    const me = (body && typeof body === 'object' && 'data' in body ? body.data : body) as { role?: string; mustChangePassword?: boolean }
    const role = (me?.role ?? '').toLowerCase()
    if (role !== 'admin' && role !== 'editor') {
      throw redirect('/403')
    }
    if (me?.mustChangePassword) throw redirect(`${CHANGE_PASSWORD_PATH}?next=${next}`)
    return null
  } catch (err) {
    if (err instanceof Response) throw err
    // Nếu backend không phản hồi lúc SSR: clientLoader sẽ kiểm tra tiếp
    return null
  }
}

// 2. Client loader: chặn ngay khi chuyển trang client-side (SPA).
// Kiểm tra cachedUser (0ms) hoặc gọi /api/auth/me trước khi React Router kịp tải chunk của trang con (Users, Dashboard...).
export async function clientLoader({ request }: ClientLoaderFunctionArgs) {
  const url = new URL(request.url)
  const next = encodeURIComponent(url.pathname + url.search)

  let user = getCachedUser()
  if (!user) {
    try {
      const res = await api<Me>('/api/auth/me')
      user = fromMe(res)
      setCachedUser(user)
    } catch (err) {
      if (err instanceof ApiError && err.status === 403) throw redirect('/403')
      throw redirect(`/login?next=${next}`)
    }
  }

  if (user.role !== 'admin' && user.role !== 'editor') {
    throw redirect('/403')
  }
  // Mật khẩu admin cấp: đổi trước rồi mới vào trang quản trị.
  if (user.mustChangePassword) throw redirect(`${CHANGE_PASSWORD_PATH}?next=${next}`)

  return null
}
clientLoader.hydrate = true as const

export function HydrateFallback() {
  return <p className="container muted">Đang tải trang quản trị...</p>
}

export const meta = () => noIndex('Quản trị')

export default function AdminRoute() {
  return (
    <RequireRole roles={['editor', 'admin']}>
      <Suspense fallback={<p className="container muted">Đang tải trang quản trị...</p>}>
        <AdminLayout />
      </Suspense>
    </RequireRole>
  )
}
