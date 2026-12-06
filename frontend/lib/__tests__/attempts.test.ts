import { describe, expect, it } from 'vitest'
import { formatDurationSeconds } from '@/lib/attempts'

describe('attempts utils', () => {
  it('định dạng thời gian giây sang mm:ss và hh:mm:ss', () => {
    expect(formatDurationSeconds(0)).toBe('00:00')
    expect(formatDurationSeconds(65)).toBe('01:05')
    expect(formatDurationSeconds(3661)).toBe('01:01:01')
    expect(formatDurationSeconds(-5)).toBe('00:00')
  })
})
