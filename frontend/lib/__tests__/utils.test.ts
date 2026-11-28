import { describe, it, expect } from 'vitest'
import { removeVietnameseDiacritics, formatFileSize, formatDuration } from '../utils'

describe('utils', () => {
  it('bỏ dấu tiếng Việt đúng', () => {
    expect(removeVietnameseDiacritics('Đề thi Toán THPT Quốc Gia')).toBe('De thi Toan THPT Quoc Gia')
  })

  it('định dạng dung lượng file đúng', () => {
    expect(formatFileSize(512)).toBe('512 B')
    expect(formatFileSize(1024 * 2)).toBe('2.0 KB')
    expect(formatFileSize(1024 * 1024 * 3)).toBe('3.0 MB')
  })

  it('định dạng thời gian làm bài đúng', () => {
    expect(formatDuration(65)).toBe('01:05')
  })
})
