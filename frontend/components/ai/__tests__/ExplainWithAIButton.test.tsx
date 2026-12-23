import '@testing-library/jest-dom/vitest'
import { cleanup, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { AxiosError, AxiosHeaders } from 'axios'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ExplainWithAIButton } from '@/components/ai/ExplainWithAIButton'
import * as aiApi from '@/lib/ai'

vi.mock('@/lib/ai', () => ({
  explainQuestion: vi.fn(),
}))

const mockExplainQuestion = vi.mocked(aiApi.explainQuestion)

describe('ExplainWithAIButton', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  afterEach(() => {
    cleanup()
  })

  it('gọi API giải thích AI, hiển thị badge nguồn và toggle không gọi lặp', async () => {
    const user = userEvent.setup()
    mockExplainQuestion.mockResolvedValueOnce({
      question_id: 101,
      explanation: 'Vì 1 + 1 = 2 nên chọn B.',
      source: 'cache',
      model: 'gemini/gemini-1.5-flash',
      cache_hit: true,
      quota: {
        daily_limit: 50000,
        used_today: 0,
        remaining: 50000,
        is_email_verified: true,
      },
    })

    render(<ExplainWithAIButton questionId={101} attemptId="att-1" />)

    await user.click(screen.getByRole('button', { name: /Giải thích bằng AI/i }))

    await waitFor(() => {
      expect(screen.getByText('Vì 1 + 1 = 2 nên chọn B.')).toBeInTheDocument()
    })
    expect(screen.getByText('Từ bộ nhớ đệm')).toBeInTheDocument()
    expect(mockExplainQuestion).toHaveBeenCalledTimes(1)
    expect(mockExplainQuestion).toHaveBeenCalledWith({
      question_id: 101,
      attempt_id: 'att-1',
    })

    // Ẩn và mở lại không gọi API thêm
    await user.click(screen.getByRole('button', { name: /Ẩn giải thích AI/i }))
    expect(screen.queryByText('Vì 1 + 1 = 2 nên chọn B.')).not.toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: /Xem giải thích AI/i }))
    expect(screen.getByText('Vì 1 + 1 = 2 nên chọn B.')).toBeInTheDocument()
    expect(mockExplainQuestion).toHaveBeenCalledTimes(1)
  })

  it('hiển thị thông báo lỗi rõ ràng khi vượt quota (429)', async () => {
    const user = userEvent.setup()
    const error = new AxiosError('Too Many Requests', '429', undefined, undefined, {
      status: 429,
      statusText: 'Too Many Requests',
      headers: {},
      config: { headers: new AxiosHeaders() },
      data: { detail: 'Bạn đã sử dụng hết hạn mức AI hôm nay.' },
    })
    mockExplainQuestion.mockRejectedValueOnce(error)

    render(<ExplainWithAIButton questionId={202} />)

    await user.click(screen.getByRole('button', { name: /Giải thích bằng AI/i }))

    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent(
        'Bạn đã sử dụng hết hạn mức AI hôm nay.'
      )
    })
  })
})
