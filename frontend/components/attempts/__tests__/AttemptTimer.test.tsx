import { describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import { AttemptTimer } from '@/components/attempts/AttemptTimer'

describe('AttemptTimer', () => {
  it('hiển thị thời gian còn lại từ expiresAt', () => {
    const future = new Date(Date.now() + 10 * 60 * 1000).toISOString()
    render(<AttemptTimer expiresAt={future} onExpire={vi.fn()} />)
    expect(screen.getByLabelText('Thời gian còn lại')).toBeTruthy()
  })

  it('gọi onExpire khi đã hết hạn', () => {
    const onExpire = vi.fn()
    const past = new Date(Date.now() - 5000).toISOString()
    render(<AttemptTimer expiresAt={past} onExpire={onExpire} />)
    expect(onExpire).toHaveBeenCalledTimes(1)
  })
})
