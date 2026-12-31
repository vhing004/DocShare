import { afterEach, describe, expect, it, vi } from 'vitest'
import { createQuestionSaveQueue } from '@/lib/question-save-queue'
import type { ParsedQuestion } from '@/types'

const question = { id: 1, correct_answer: 'B' } as ParsedQuestion

describe('Lưu trước khi xuất bản', () => {
  afterEach(() => vi.useRealTimers())

  it('gộp thay đổi và lưu ngay cả khi chưa hết 800 ms', async () => {
    vi.useFakeTimers()
    const save = vi.fn().mockResolvedValue(question)
    const queue = createQuestionSaveQueue(save, vi.fn(), vi.fn())
    queue.schedule(1, { content: 'Câu hỏi mới' })
    queue.schedule(1, { correct_answer: 'B' })
    expect(save).not.toHaveBeenCalled()
    expect(await queue.flushAll()).toBe(true)
    await vi.advanceTimersByTimeAsync(1000)
    expect(save).toHaveBeenCalledTimes(1)
    expect(save).toHaveBeenCalledWith(1, { content: 'Câu hỏi mới', correct_answer: 'B' })
  })

  it('không dùng phản hồi cũ ghi đè thay đổi mới, chờ cả hai lần lưu', async () => {
    let finish!: (value: ParsedQuestion) => void
    const first = new Promise<ParsedQuestion>((resolve) => {
      finish = resolve
    })
    const save = vi.fn().mockReturnValueOnce(first).mockResolvedValue(question)
    const onSaved = vi.fn()
    const queue = createQuestionSaveQueue(save, onSaved, vi.fn())
    queue.schedule(1, { correct_answer: 'A' })
    const writing = queue.flushAll()
    queue.schedule(1, { correct_answer: 'B' })
    const publishing = queue.flushAll()
    expect(save).toHaveBeenCalledTimes(1)
    finish({ ...question, correct_answer: 'A' })
    expect(await Promise.all([writing, publishing])).toEqual([true, true])
    expect(save).toHaveBeenLastCalledWith(1, { correct_answer: 'B' })
    expect(onSaved).toHaveBeenCalledTimes(1)
    expect(onSaved).toHaveBeenCalledWith(question)
  })

  it('chặn khi lỗi và giữ lại bản sửa mới nhất để thử lại', async () => {
    const error = vi.fn()
    const save = vi.fn().mockRejectedValueOnce(new Error('offline')).mockResolvedValue(question)
    const queue = createQuestionSaveQueue(save, vi.fn(), error)
    queue.schedule(1, { content: 'Bản nháp', correct_answer: 'A' })
    const pending = queue.flushAll()
    queue.schedule(1, { correct_answer: 'B' })
    expect(await pending).toBe(false)
    expect(error).toHaveBeenCalledTimes(1)
    expect(await queue.flushAll()).toBe(true)
    expect(save).toHaveBeenLastCalledWith(1, { content: 'Bản nháp', correct_answer: 'B' })
  })

  it('hủy bộ hẹn giờ khi chuyển phiên', async () => {
    vi.useFakeTimers()
    const save = vi.fn()
    const queue = createQuestionSaveQueue(save, vi.fn(), vi.fn())
    queue.schedule(1, { correct_answer: 'A' })
    queue.cancel()
    await vi.advanceTimersByTimeAsync(1000)
    expect(save).not.toHaveBeenCalled()
  })
})
