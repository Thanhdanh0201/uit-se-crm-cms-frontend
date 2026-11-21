import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router'
import { CaretLeft, CaretRight } from '@phosphor-icons/react'
import type { HomeSlide } from './home.data'

// Thời gian hiển thị mỗi slide: 5.5 giây (đủ để người dùng đọc tiêu đề và ngắm ảnh)
const AUTO_MS = 5500

// Link nội bộ dùng router, link ngoài mở tab mới (NFR-05).
function SlideLink({ to, className, children, label }: { to: string; className?: string; children: React.ReactNode; label?: string }) {
  return /^https?:\/\//i.test(to) ? (
    <a href={to} className={className} target="_blank" rel="noopener noreferrer" aria-label={label}>{children}</a>
  ) : (
    <Link to={to} className={className} aria-label={label}>{children}</Link>
  )
}

// Slider ảnh đầu trang chủ (SCRUM-65). CSS scroll-snap: vuốt được trên điện thoại, không cần thư viện.
// Tự chuyển 5.5 giây một lần; tạm dừng khi rê chuột vào, tiếp tục khi rời chuột.
export default function HomeSlider({ slides, label = 'Tin nổi bật của Khoa', wide = false }: { slides: HomeSlide[]; label?: string; wide?: boolean }) {
  const track = useRef<HTMLDivElement>(null)
  const isUserInteractingRef = useRef(false)
  const touchTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const wheelTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const [index, setIndex] = useState(0)
  const [isHovered, setIsHovered] = useState(false)
  const multi = slides.length > 1
  const playing = multi && !isHovered

  function go(i: number) {
    const el = track.current
    if (!el) return
    const next = (i + slides.length) % slides.length
    isUserInteractingRef.current = false
    setIndex(next)

    const target = el.children[next] as HTMLElement | undefined
    const targetLeft = target ? target.offsetLeft : next * (el.clientWidth || 0)

    el.scrollTo?.({
      left: targetLeft,
      behavior: 'smooth',
    })
  }

  useEffect(() => {
    if (!playing) return
    const t = setTimeout(() => go(index + 1), AUTO_MS)
    return () => clearTimeout(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [playing, index])

  // Giữ vị trí slide chuẩn khi người dùng đổi kích thước cửa sổ trình duyệt
  useEffect(() => {
    const el = track.current
    if (!el) return
    const handleResize = () => {
      const target = el.children[index] as HTMLElement | undefined
      const targetLeft = target ? target.offsetLeft : index * (el.clientWidth || 0)
      el.scrollTo?.({ left: targetLeft, behavior: 'auto' })
    }
    window.addEventListener('resize', handleResize)
    return () => window.removeEventListener('resize', handleResize)
  }, [index])

  // Vuốt bằng tay trên mobile/trackpad: chỉ cập nhật chấm chọn khi người dùng chủ động vuốt
  function onScroll() {
    if (!isUserInteractingRef.current) return
    const el = track.current
    if (!el || el.clientWidth === 0) return
    const nextIndex = Math.round(el.scrollLeft / el.clientWidth)
    if (!isNaN(nextIndex) && nextIndex >= 0 && nextIndex < slides.length && nextIndex !== index) {
      setIndex(nextIndex)
    }
  }

  return (
    <section
      className={wide ? 'home-slider home-slider--wide' : 'home-slider'}
      aria-roledescription="carousel"
      aria-label={label}
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
      onTouchStart={() => {
        isUserInteractingRef.current = true
      }}
      onTouchEnd={() => {
        if (touchTimeoutRef.current) clearTimeout(touchTimeoutRef.current)
        touchTimeoutRef.current = setTimeout(() => {
          isUserInteractingRef.current = false
        }, 500)
      }}
      onWheel={() => {
        isUserInteractingRef.current = true
        if (wheelTimeoutRef.current) clearTimeout(wheelTimeoutRef.current)
        wheelTimeoutRef.current = setTimeout(() => {
          isUserInteractingRef.current = false
        }, 500)
      }}
    >
      <div ref={track} className="home-slider__track" onScroll={onScroll} aria-live={playing ? 'off' : 'polite'}>
        {slides.map((s, i) => {
          const wholeLink = s.linkUrl && !s.buttonLabel
          const body = (
            <>
              <img
                className="home-slider__img"
                src={s.imageUrl}
                alt={s.imageAlt}
                loading={i === 0 && !wide ? 'eager' : 'lazy'}
                fetchPriority={i === 0 && !wide ? 'high' : undefined}
                decoding="async"
              />
              <div className="home-slider__text">
                <h2 className="home-slider__title">{s.title}</h2>
                {s.caption && <p className="home-slider__caption">{s.caption}</p>}
                {s.linkUrl && s.buttonLabel && (
                  <SlideLink to={s.linkUrl} className="home-slider__button">{s.buttonLabel}</SlideLink>
                )}
              </div>
            </>
          )
          return (
            <div
              key={s.id}
              className="home-slider__slide"
              role="group"
              aria-roledescription="slide"
              aria-label={`${i + 1} / ${slides.length}`}
              aria-hidden={i !== index || undefined}
              inert={i !== index || undefined}
            >
              {wholeLink ? <SlideLink to={s.linkUrl!} className="home-slider__link" label={s.title}>{body}</SlideLink> : body}
            </div>
          )
        })}
      </div>

      {multi && (
        <div className="home-slider__controls">
          <button type="button" className="home-slider__ctrl" onClick={() => go(index - 1)} aria-label="Slide trước">
            <CaretLeft size={16} aria-hidden />
          </button>
          <div className="home-slider__dots">
            {slides.map((s, i) => (
              <button
                key={s.id}
                type="button"
                className="home-slider__dot"
                aria-label={`Xem slide ${i + 1}: ${s.title}`}
                aria-current={i === index || undefined}
                onClick={() => go(i)}
              />
            ))}
          </div>
          <button type="button" className="home-slider__ctrl" onClick={() => go(index + 1)} aria-label="Slide sau">
            <CaretRight size={16} aria-hidden />
          </button>
        </div>
      )}
    </section>
  )
}
