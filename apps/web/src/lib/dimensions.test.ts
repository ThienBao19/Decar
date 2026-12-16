import { describe, expect, it } from 'vitest'

import { dimensionRows } from './dimensions'

const CAMRY = { lengthMm: 4879, widthMm: 1839, heightMm: 1445, wheelbaseMm: 2824 }

describe('dimensionRows', () => {
  it('returns the four dimensions in mm', () => {
    expect(dimensionRows(CAMRY)).toEqual([
      { label: 'Length', value: '4879 mm' },
      { label: 'Width', value: '1839 mm' },
      { label: 'Height', value: '1445 mm' },
      { label: 'Wheelbase', value: '2824 mm' },
    ])
  })

  it('returns nothing when every dimension is unknown', () => {
    expect(dimensionRows({ lengthMm: 0, widthMm: 0, heightMm: 0, wheelbaseMm: 0 })).toEqual([])
  })

  it('returns nothing without exterior data', () => {
    expect(dimensionRows(null)).toEqual([])
  })

  it('leaves out only the unknown dimension', () => {
    expect(dimensionRows({ ...CAMRY, heightMm: 0 }).map((r) => r.label)).toEqual(['Length', 'Width', 'Wheelbase'])
  })
})
