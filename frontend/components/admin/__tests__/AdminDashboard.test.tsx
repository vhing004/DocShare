import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import AdminDashboardPage from '@/app/admin/page'
import api from '@/lib/api'

const router = { push: vi.fn(), replace: vi.fn() }
let query = ''
let role = 'admin'
vi.mock('next/navigation', () => ({
  useRouter: () => router,
  useSearchParams: () => new URLSearchParams(query),
}))
vi.mock('@/components/auth/AuthProvider', () => ({ useAuth: () => ({ user: { id: 1, role } }) }))
vi.mock('@/lib/api', () => ({ default: { get: vi.fn(), post: vi.fn() } }))

const get = vi.mocked(api.get)
const empty = { data: { count: 0, next: null, previous: null, results: [] } }
const exam = { id: 'e1', title: 'Đề số 41', owner: { display_name: 'GV' } }
const stats = { data: { pending_exams: 43, pending_reports: 7, as_of: '2026-12-31T06:00:00Z' } }

beforeEach(() => {
  vi.resetAllMocks()
  role = 'admin'
  query = 'tab=overview'
  get.mockResolvedValue(empty)
})
afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
  vi.useRealTimers()
})

describe('Dashboard quản trị', () => {
  it('chỉ gọi thống kê, không cập nhật ở nền, làm mới khi quay lại', async () => {
    vi.useFakeTimers()
    const visible = vi.spyOn(document, 'hidden', 'get').mockReturnValue(false)
    get.mockResolvedValue(stats)
    await act(async () => {
      render(<AdminDashboardPage />)
    })
    expect(screen.getByText('43')).toBeTruthy()
    expect(get).toHaveBeenCalledTimes(1)
    expect(get).toHaveBeenCalledWith('/moderation/stats/')
    visible.mockReturnValue(true)
    await act(async () => {
      await vi.advanceTimersByTimeAsync(60000)
    })
    expect(get).toHaveBeenCalledTimes(1)
    visible.mockReturnValue(false)
    await act(async () => {
      document.dispatchEvent(new Event('visibilitychange'))
    })
    expect(get).toHaveBeenCalledTimes(2)
  })

  it('giữ trang 3 và lấy tổng mới từ API sau khi duyệt', async () => {
    query = 'tab=exams&page=3'
    const exams = [
      exam,
      { ...exam, id: 'e2', title: 'Đề số 42' },
      { ...exam, id: 'e3', title: 'Đề số 43' },
    ]
    get
      .mockResolvedValueOnce({ data: { count: 43, previous: '2', results: exams } })
      .mockResolvedValueOnce({ data: { count: 42, previous: '2', results: exams.slice(1) } })
    vi.mocked(api.post).mockResolvedValue({ data: exam })
    render(<AdminDashboardPage />)
    expect(await screen.findByText('43')).toBeTruthy()
    expect(get).toHaveBeenCalledTimes(1)
    fireEvent.click(screen.getAllByText('Duyệt công khai')[0])
    expect(await screen.findByText('42')).toBeTruthy()
    expect(screen.queryByText('Đề số 41')).toBeNull()
    expect(get).toHaveBeenLastCalledWith('/moderation/exams/', {
      params: { review_status: 'pending_review', page: 3 },
    })
    fireEvent.click(screen.getByText('Trước'))
    expect(router.push).toHaveBeenCalledWith('/admin?tab=exams&page=2', { scroll: false })
  })

  it('lùi trang sau khi duyệt đề cuối', async () => {
    query = 'tab=exams&page=2'
    get.mockResolvedValueOnce({ data: { count: 21, previous: '1', results: [exam] } })
    vi.mocked(api.post).mockResolvedValue({ data: exam })
    render(<AdminDashboardPage />)
    fireEvent.click(await screen.findByText('Duyệt công khai'))
    await waitFor(() =>
      expect(router.replace).toHaveBeenCalledWith('/admin?tab=exams&page=1', { scroll: false })
    )
  })

  it('đổi bộ lọc báo cáo về trang đầu và giữ các bộ lọc khác', async () => {
    query = 'tab=reports&target_type=exam&page=2'
    render(<AdminDashboardPage />)
    expect(await screen.findByText('Không có kết quả phù hợp.')).toBeTruthy()
    expect(get).toHaveBeenCalledWith('/moderation/reports/', {
      params: { page: 2, status: 'active', target_type: 'exam' },
    })
    fireEvent.change(screen.getByLabelText('Trạng thái báo cáo'), { target: { value: 'resolved' } })
    expect(router.push).toHaveBeenCalledWith(
      '/admin?tab=reports&target_type=exam&status=resolved',
      { scroll: false }
    )
  })

  it('tách lỗi từng tab và bỏ qua phản hồi cũ', async () => {
    query = 'tab=logs'
    get.mockRejectedValueOnce(new Error('offline'))
    const view = render(<AdminDashboardPage />)
    expect(await screen.findByRole('alert')).toBeTruthy()
    let finish!: (v: typeof empty) => void
    get.mockReturnValueOnce(
      new Promise<typeof empty>((resolve) => {
        finish = resolve
      })
    )
    fireEvent.click(screen.getByText('Thử lại'))
    query = 'tab=overview'
    get.mockResolvedValue(stats)
    view.rerender(<AdminDashboardPage />)
    expect(await screen.findByText('43')).toBeTruthy()
    await act(async () => finish(empty))
    expect(screen.queryByRole('alert')).toBeNull()
    expect(screen.getByText('43')).toBeTruthy()
  })

  it.each(['users', 'logs'])('không tải %s sau khi tài khoản bị hạ quyền', async (tab) => {
    query = 'tab=' + tab
    const view = render(<AdminDashboardPage />)
    await screen.findByText('Không có kết quả phù hợp.')
    expect(get.mock.calls[0][0]).toBe('/moderation/' + tab + '/')
    role = 'moderator'
    get.mockResolvedValue(stats)
    view.rerender(<AdminDashboardPage />)
    expect(await screen.findByText('43')).toBeTruthy()
    expect(get).toHaveBeenCalledTimes(2)
    role = 'member'
    view.rerender(<AdminDashboardPage />)
    expect(screen.queryByText('43')).toBeNull()
    expect(get).toHaveBeenCalledTimes(2)
  })

  it('gộp các lần gõ tìm kiếm trong 300 ms', async () => {
    vi.useFakeTimers()
    query = 'tab=users&role=member&page=2'
    await act(async () => {
      render(<AdminDashboardPage />)
    })
    const input = screen.getByPlaceholderText(/Tìm theo email/)
    fireEvent.change(input, { target: { value: 'vi' } })
    fireEvent.change(input, { target: { value: 'vinh' } })
    act(() => vi.advanceTimersByTime(299))
    expect(router.replace).not.toHaveBeenCalled()
    act(() => vi.advanceTimersByTime(1))
    expect(router.replace).toHaveBeenCalledWith('/admin?tab=users&role=member&q=vinh', {
      scroll: false,
    })
  })
})
