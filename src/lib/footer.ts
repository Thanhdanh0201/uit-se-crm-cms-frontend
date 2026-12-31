import { getDictionary, type Locale } from './dictionary'

// DTO theo backend FooterInfoDto. Trường null thì website không hiện dòng đó.
export type FooterInfo = {
  name: string
  organization: string | null
  address: string | null
  phone: string | null
  email: string | null
  facebookUrl: string | null
  youtubeUrl: string | null
  linkedinUrl: string | null
}

// Dùng khi quản trị viên chưa nhập, và điền sẵn vào form quản trị ở lần nhập đầu.
export function defaultFooterInfo(locale: Locale): FooterInfo {
  const t = getDictionary(locale)
  const en = locale === 'en'
  return {
    name: t.brandName,
    organization: t.brandFullUni,
    address: en
      ? 'Room E7.2, Building E, University of Information Technology, Quarter 34, Linh Xuan Ward, Ho Chi Minh City, Vietnam'
      : 'Phòng E7.2, tòa nhà E, Trường Đại học Công nghệ Thông tin, Khu phố 34, Phường Linh Xuân, TP. Hồ Chí Minh',
    phone: en ? '(028) 3725 2002, ext. 120' : '(028) 3725 2002, số nội bộ 120',
    email: 'se@uit.edu.vn',
    facebookUrl: null,
    youtubeUrl: null,
    linkedinUrl: null,
  }
}

// "(028) 3725 2002, số nội bộ 120" -> phần số để bấm gọi và phần ghi chú phía sau.
export function splitPhone(phone: string) {
  const number = phone.match(/^\+?[\d(][\d\s().-]*\d/)?.[0] ?? ''
  return { number, note: phone.slice(number.length), tel: number.replace(/[^\d+]/g, '').replace(/^0/, '+84') }
}
