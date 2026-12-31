import { expect, test } from 'vitest'
import { splitPhone } from './footer'

test('tách số để bấm gọi khỏi ghi chú số nội bộ', () => {
  expect(splitPhone('(028) 3725 2002, số nội bộ 120')).toEqual({ number: '(028) 3725 2002', note: ', số nội bộ 120', tel: '+842837252002' })
  expect(splitPhone('+84 28 3725 2002')).toEqual({ number: '+84 28 3725 2002', note: '', tel: '+842837252002' })
})
