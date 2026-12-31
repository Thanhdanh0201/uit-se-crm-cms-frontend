import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Link, NavLink, Outlet, useLoaderData, useLocation, useNavigate } from 'react-router'
import { CaretDown, CaretRight, EnvelopeSimple, FacebookLogo, Globe, LinkedinLogo, List, MagnifyingGlass, MapPin, Phone, YoutubeLogo } from '@phosphor-icons/react'
import { api } from '../lib/api'
import { useAuth } from '../lib/auth'
import { getLocaleFromPath, useDictionary } from '../lib/locale'
import type { Locale } from '../lib/dictionary'
import { defaultFooterInfo, splitPhone, type FooterInfo } from '../lib/footer'
import { buttonClass } from '../components/ui/Button'
import './layout.css'

// GET /api/public/menus/{code} (PublicMenuItemDto): backend đã bỏ mục ẩn và cả nhánh con của mục ẩn, đã sắp xếp.
// GET /api/public/branding: logo do Admin đặt trong Thư viện media. Chưa đặt thì website hiện tên Khoa bằng chữ.
export type Logo = { name: string; imageUrl: string; imageAlt: string; linkUrl: string | null }
export type Branding = { header: Logo | null; footer: Logo | null; partners: Logo[]; footerInfo?: FooterInfo | null }
const NO_BRANDING: Branding = { header: null, footer: null, partners: [] }

export type NavItem = { id: string; label: string; kind: string; url: string | null; children: NavItem[] }

// Menu dự phòng khi chưa tạo menu "main" trong trang quản trị hoặc không gọi được API.
const getFallback = (locale: Locale): NavItem[] => [
  [locale === 'en' ? 'Home' : 'Trang chủ', locale === 'en' ? '/en' : '/'],
  [locale === 'en' ? 'News' : 'Tin tức', locale === 'en' ? '/en/search' : '/search'],
].map(([label, url]) => ({ id: url, label, kind: 'route', url, children: [] }))

// Menu chính do Admin cấu hình (FR-MENU), mã "main". Nạp theo locale của URL.
export async function loader({ request }: { request?: Request } = {}) {
  let locale: Locale = 'vi'
  if (request?.url) {
    try {
      const url = new URL(request.url)
      const q = url.searchParams.get('locale')
      if (q === 'en' || q === 'vi') locale = q
      else locale = getLocaleFromPath(url.pathname)
    } catch {
      // ignore
    }
  } else if (typeof window !== 'undefined') {
    locale = getLocaleFromPath(window.location.pathname)
  }
  const fallback = getFallback(locale)
  const [nav, branding] = await Promise.all([
    api<{ items: NavItem[] }>(`/api/public/menus/main?locale=${locale}`)
      .then((menu) => (menu.items.length ? menu.items : fallback))
      .catch(() => fallback),
    api<Branding>(`/api/public/branding?locale=${locale}`).catch(() => NO_BRANDING),
  ])
  return { nav, locale, branding }
}

// Tự động revalidate layout loader khi chuyển giữa site tiếng Việt (/) và tiếng Anh (/en)
export function shouldRevalidate({
  currentUrl,
  nextUrl,
  defaultShouldRevalidate,
}: {
  currentUrl: URL
  nextUrl: URL
  defaultShouldRevalidate: boolean
}) {
  if (getLocaleFromPath(currentUrl.pathname) !== getLocaleFromPath(nextUrl.pathname)) {
    return true
  }
  return defaultShouldRevalidate
}

function parseAppUrl(url: string, locale: Locale) {
  if (!url) return { isExternal: false, path: locale === 'en' ? '/en' : '/' }
  if (!/^https?:\/\//i.test(url)) {
    let p = url.startsWith('/') ? url : `/${url}`
    if (locale === 'en' && !p.startsWith('/en') && !p.startsWith('/admin') && !p.startsWith('/api')) {
      p = p === '/' ? '/en' : `/en${p}`
    }
    return { isExternal: false, path: p }
  }
  try {
    const target = new URL(url)
    const isLocal = target.hostname === 'localhost' || target.hostname === '127.0.0.1'
    const isSameOrigin = typeof window !== 'undefined' && target.origin === window.location.origin
    if (isLocal || isSameOrigin) {
      let p = (target.pathname || '/') + target.search + target.hash
      if (locale === 'en' && !p.startsWith('/en') && !p.startsWith('/admin') && !p.startsWith('/api')) {
        p = p === '/' ? '/en' : `/en${p}`
      }
      return { isExternal: false, path: p }
    }
  } catch {
    return { isExternal: true, path: url }
  }
  return { isExternal: true, path: url }
}

function NavTo({ item, locale, className, onClick }: { item: NavItem; locale: Locale; className?: string; onClick?: () => void }) {
  if (!item.url) return <span className={className}>{item.label}</span>
  const { isExternal, path } = parseAppUrl(item.url, locale)
  if (isExternal)
    return <a href={item.url} className={className} target="_blank" rel="noopener noreferrer" onClick={onClick}>{item.label}</a>
  return <NavLink to={path} className={className} onClick={onClick}>{item.label}</NavLink>
}

// Menu con Desktop đa tầng (cấp 2 xổ xuống, cấp 3 trở đi mở sang bên, tự đảo hướng khi chạm mép màn hình)
function DesktopSubMenu({ items, locale, level = 2 }: { items: NavItem[]; locale: Locale; level?: number }) {
  const checkFlip = (el: HTMLElement | null) => {
    if (!el || typeof window === 'undefined') return
    const rect = el.getBoundingClientRect()
    if (rect.right > window.innerWidth - 16) {
      el.classList.add('site-nav__subdropdown--flip')
    } else {
      el.classList.remove('site-nav__subdropdown--flip')
    }
  }

  return (
    <ul className={level === 2 ? 'site-nav__list' : 'site-nav__sublist'}>
      {items.map((item) => {
        const hasChildren = item.children && item.children.length > 0
        return (
          <li
            key={item.id}
            className={`site-nav__item ${hasChildren ? 'site-nav__item--has-children' : ''}`}
            onMouseEnter={(e) => {
              if (hasChildren) {
                const sub = e.currentTarget.querySelector<HTMLElement>(':scope > .site-nav__subdropdown')
                checkFlip(sub)
              }
            }}
            onFocus={(e) => {
              if (hasChildren) {
                const sub = e.currentTarget.querySelector<HTMLElement>(':scope > .site-nav__subdropdown')
                checkFlip(sub)
              }
            }}
          >
            <div className="site-nav__item-row">
              <NavTo item={item} locale={locale} className="site-nav__link" />
              {hasChildren && <CaretRight size={12} aria-hidden className="site-nav__caret-right" />}
            </div>
            {hasChildren && (
              <div className="site-nav__subdropdown">
                <DesktopSubMenu items={item.children} locale={locale} level={level + 1} />
              </div>
            )}
          </li>
        )
      })}
    </ul>
  )
}

// Nhánh menu Mobile dạng cây thụt lề, đóng/mở độc lập từng nhánh
function MobileNavBranch({ item, locale, onNavigate }: { item: NavItem; locale: Locale; onNavigate?: () => void }) {
  const [open, setOpen] = useState(false)
  const hasChildren = item.children && item.children.length > 0

  return (
    <div className="site-menu__branch">
      <div className="site-menu__row">
        <NavTo item={item} locale={locale} className="site-menu__link" onClick={onNavigate} />
        {hasChildren && (
          <button
            type="button"
            className="site-menu__toggle"
            aria-expanded={open}
            aria-label={`${open ? 'Thu gọn' : 'Mở rộng'} ${item.label}`}
            onClick={(e) => {
              e.preventDefault()
              e.stopPropagation()
              setOpen((v) => !v)
            }}
          >
            <CaretDown size={14} aria-hidden className={`site-menu__caret ${open ? 'site-menu__caret--open' : ''}`} />
          </button>
        )}
      </div>
      {hasChildren && open && (
        <div className="site-menu__children">
          {item.children.map((child) => (
            <MobileNavBranch key={child.id} item={child} locale={locale} onNavigate={onNavigate} />
          ))}
        </div>
      )}
    </div>
  )
}

// Ảnh logo là URL có hạn: lỗi tải thì hiện nội dung thay thế (tên bằng chữ) thay vì ảnh vỡ.
function LogoImage({ logo, className, fallback }: { logo: Logo; className: string; fallback: ReactNode }) {
  const [failed, setFailed] = useState(false)
  const ref = useRef<HTMLImageElement>(null)
  // Ảnh có thể đã lỗi trước khi React gắn onError (HTML render từ server).
  useEffect(() => {
    const img = ref.current
    if (img?.complete && img.naturalWidth === 0 && img.currentSrc) setFailed(true)
  }, [])
  return failed ? fallback : <img ref={ref} className={className} src={logo.imageUrl} alt={logo.imageAlt || logo.name} onError={() => setFailed(true)} />
}

// Thông tin chân trang do Admin nhập theo từng website; chưa nhập thì dùng thông tin mặc định của Khoa.
function FooterAbout({ info }: { info: FooterInfo }) {
  const phone = info.phone ? splitPhone(info.phone) : null
  const social = [
    { name: 'Facebook', url: info.facebookUrl, Icon: FacebookLogo },
    { name: 'YouTube', url: info.youtubeUrl, Icon: YoutubeLogo },
    { name: 'LinkedIn', url: info.linkedinUrl, Icon: LinkedinLogo },
  ].filter((s) => s.url)
  return (
    <>
      <strong>{info.name}</strong>
      {info.organization && <p>{info.organization}</p>}
      <ul className="site-footer__contact">
        {info.address && <li><MapPin size={16} aria-hidden /> <span>{info.address}</span></li>}
        {phone && <li><Phone size={16} aria-hidden /> <span><a href={`tel:${phone.tel}`}>{phone.number}</a>{phone.note}</span></li>}
        {info.email && <li><EnvelopeSimple size={16} aria-hidden /> <a href={`mailto:${info.email}`}>{info.email}</a></li>}
      </ul>
      {social.length > 0 && (
        <ul className="site-footer__social">
          {social.map(({ name, url, Icon }) => <li key={name}><a href={url!} target="_blank" rel="noopener noreferrer" aria-label={name}><Icon size={22} aria-hidden /></a></li>)}
        </ul>
      )}
    </>
  )
}

function Partners({ logos, locale }: { logos: Logo[]; locale: Locale }) {
  if (logos.length === 0) return null
  return (
    <section className="site-partners" aria-labelledby="partners-title">
      <div className="site-partners__inner">
        <h2 id="partners-title">{locale === 'en' ? 'Our partners' : 'Đối tác của Khoa'}</h2>
        <ul>
          {logos.map((p, i) => {
            const image = <LogoImage logo={p} className="site-partners__img" fallback={<span>{p.name}</span>} />
            return (
              <li key={`${i}-${p.name}`}>
                {p.linkUrl ? <a href={p.linkUrl} target="_blank" rel="noopener noreferrer" title={p.name}>{image}</a> : image}
              </li>
            )
          })}
        </ul>
      </div>
    </section>
  )
}

export default function PublicLayout() {
  const { user, logout, loggingOut } = useAuth()
  const navigate = useNavigate()
  const menuRef = useRef<HTMLDetailsElement>(null)
  const { pathname } = useLocation()
  const { locale, t, lPath } = useDictionary()
  const loaderData = useLoaderData<typeof loader>()
  const [clientNav, setClientNav] = useState<NavItem[] | null>(() => (loaderData?.locale === locale ? loaderData.nav : null))

  // Đồng bộ và tải lại menu khi locale thay đổi (ví dụ khi chuyển ngôn ngữ trên trình duyệt)
  useEffect(() => {
    if (loaderData?.locale === locale) {
      setClientNav(loaderData.nav)
      return
    }

    let cancelled = false
    api<{ items: NavItem[] }>(`/api/public/menus/main?locale=${locale}`)
      .then((menu) => {
        if (!cancelled) {
          setClientNav(menu?.items && menu.items.length ? menu.items : getFallback(locale))
        }
      })
      .catch(() => {
        if (!cancelled) {
          setClientNav(getFallback(locale))
        }
      })

    return () => {
      cancelled = true
    }
  }, [locale, loaderData])

  const nav = (loaderData?.locale === locale ? loaderData.nav : clientNav) ?? getFallback(locale)

  const branding = loaderData?.branding ?? NO_BRANDING
  const brandText = (
    <>
      <strong>{t.brandName}</strong>
      <small>{t.brandSub}</small>
    </>
  )

  // Đóng menu mobile sau khi chuyển trang.
  useEffect(() => {
    if (menuRef.current) menuRef.current.open = false
  }, [pathname])

  async function onLogout() {
    await logout()
    navigate(lPath('/login'), { replace: true })
  }

  const handleLanguageChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
    const nextLocale = e.target.value as Locale
    if (nextLocale === 'en') {
      navigate('/en')
    } else {
      navigate('/')
    }
  }

  const languageSwitcher = (idPrefix = 'site') => (
    <div className="site-lang">
      <label htmlFor={`${idPrefix}-lang-select`} className="sr-only">
        {t.selectLanguage}
      </label>
      <div className="site-lang__wrapper">
        <Globe size={16} aria-hidden className="site-lang__icon" />
        <select
          id={`${idPrefix}-lang-select`}
          className="site-lang__select"
          value={locale}
          aria-label={t.selectLanguage}
          onChange={handleLanguageChange}
        >
          <option value="vi">Tiếng Việt</option>
          <option value="en">English</option>
        </select>
      </div>
    </div>
  )

  const account = user ? (
    <>
      {user.role !== 'student' && <Link to="/admin" className={buttonClass('secondary', 'sm')}>{t.admin}</Link>}
      <Link to={lPath('/me')} className={buttonClass('ghost', 'sm')}>{t.account}</Link>
      <button type="button" className={buttonClass('ghost', 'sm')} onClick={onLogout} disabled={loggingOut} aria-busy={loggingOut || undefined}>
        {loggingOut ? t.signingOut : t.signOut}
      </button>
    </>
  ) : (
    <Link to={lPath('/login')} className={buttonClass('primary', 'sm')}>{t.signIn}</Link>
  )

  const closeMobileMenu = () => {
    if (menuRef.current) menuRef.current.open = false
  }

  return (
    <>
      <a href="#main" className="skip-link">{t.skipLink}</a>
      <header className="site-header">
        <div className="site-header__inner">
          <Link to={locale === 'en' ? '/en' : '/'} className="brand" aria-label={branding.header ? t.brandName : undefined}>
            {branding.header ? <LogoImage key={branding.header.imageUrl} logo={branding.header} className="brand__logo" fallback={brandText} /> : brandText}
          </Link>

          <nav
            className="site-nav"
            aria-label={t.navMain}
            onKeyDown={(e) => {
              if (e.key === 'Escape') {
                (document.activeElement as HTMLElement)?.blur()
              }
            }}
          >
            {nav.map((n) =>
              n.children.length ? (
                // Mở bằng rê chuột hoặc Tab vào (focus-within), Esc để thoát.
                <div key={n.id} className="site-nav__group">
                  <NavTo item={n} locale={locale} className="site-nav__parent" />
                  <CaretDown size={12} aria-hidden className="site-nav__caret" />
                  <div className="site-nav__dropdown">
                    <DesktopSubMenu items={n.children} locale={locale} level={2} />
                  </div>
                </div>
              ) : (
                <NavTo key={n.id} item={n} locale={locale} />
              ),
            )}
          </nav>

          <div className="site-actions">
            <Link to={lPath('/search')} className={`${buttonClass('ghost', 'sm')} ui-btn--icon`} aria-label={t.search} title={t.search}>
              <MagnifyingGlass size={18} aria-hidden />
            </Link>
            {languageSwitcher('header')}
            <span className="site-actions__account">{account}</span>
            <details ref={menuRef} className="site-menu">
              <summary className={`${buttonClass('ghost', 'sm')} ui-btn--icon`} aria-label={t.openMenu}>
                <List size={20} aria-hidden />
              </summary>
              <nav className="site-menu__panel" aria-label={t.navMobile}>
                <div className="site-menu__lang-mobile">
                  {languageSwitcher('mobile')}
                </div>
                {nav.map((n) => (
                  <MobileNavBranch key={n.id} item={n} locale={locale} onNavigate={closeMobileMenu} />
                ))}
                <div className="site-menu__account">{account}</div>
              </nav>
            </details>
          </div>
        </div>
      </header>

      <main id="main" className="container">
        <Outlet />
      </main>

      <Partners logos={branding.partners} locale={locale} />

      <footer className="site-footer">
        <div className="site-footer__inner">
          <div className="site-footer__about">
            {branding.footer && <LogoImage key={branding.footer.imageUrl} logo={branding.footer} className="site-footer__logo" fallback={null} />}
            <FooterAbout info={branding.footerInfo ?? defaultFooterInfo(locale)} />
          </div>
          <nav className="site-footer__links" aria-label={t.footerLinks}>
            {/* Mục cấp 1 của menu chính, cùng nguồn với header. */}
            {nav.map((n) => <NavTo key={n.id} item={n} locale={locale} />)}
          </nav>
        </div>
      </footer>
    </>
  )
}
