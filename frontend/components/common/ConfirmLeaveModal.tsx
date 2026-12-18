'use client'

import { AlertTriangle, Loader2, Save, X } from 'lucide-react'

interface ConfirmLeaveModalProps {
  isOpen: boolean
  title?: string
  description?: string
  stayLabel?: string
  leaveLabel?: string
  saveAndLeaveLabel?: string
  showSaveAndLeave?: boolean
  isSaving?: boolean
  onStay: () => void
  onLeave: () => void
  onSaveAndLeave?: () => void
}

/**
 * Modal xác nhận khi người dùng chuẩn bị rời khỏi màn hình đang thao tác dở
 * (ví dụ: xem lại/sửa đề thi, đang làm bài thi, hoặc biểu mẫu có thay đổi chưa lưu).
 */
export function ConfirmLeaveModal({
  isOpen,
  title = 'Bạn có chắc muốn thoát?',
  description = 'Bạn đang thực hiện dở thao tác trên trang này. Nếu rời đi ngay, các thay đổi chưa lưu hoặc tiến trình hiện tại có thể bị gián đoạn.',
  stayLabel = 'Ở lại tiếp tục',
  leaveLabel = 'Vẫn thoát',
  saveAndLeaveLabel = 'Lưu & Thoát',
  showSaveAndLeave = false,
  isSaving = false,
  onStay,
  onLeave,
  onSaveAndLeave,
}: ConfirmLeaveModalProps) {
  if (!isOpen) return null

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="confirm-leave-title"
    >
      <div className="w-full max-w-md rounded-2xl border border-gray-200 bg-white p-6 shadow-xl dark:border-zinc-700 dark:bg-zinc-900">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-300">
              <AlertTriangle className="h-5 w-5" />
            </div>
            <h2
              id="confirm-leave-title"
              className="text-base font-semibold text-gray-900 dark:text-zinc-100"
            >
              {title}
            </h2>
          </div>
          <button
            type="button"
            onClick={onStay}
            disabled={isSaving}
            aria-label="Đóng hộp thoại"
            className="rounded-lg p-1 text-gray-400 hover:bg-gray-100 hover:text-gray-600 disabled:opacity-50 dark:hover:bg-zinc-800"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <p className="mt-3 text-sm leading-relaxed text-gray-600 dark:text-zinc-300">
          {description}
        </p>

        <div className="mt-6 flex flex-wrap items-center justify-end gap-2">
          <button
            type="button"
            onClick={onStay}
            disabled={isSaving}
            className="rounded-lg border border-gray-300 bg-white px-3.5 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-50 dark:border-zinc-600 dark:bg-zinc-800 dark:text-zinc-200 dark:hover:bg-zinc-700"
          >
            {stayLabel}
          </button>

          <button
            type="button"
            onClick={onLeave}
            disabled={isSaving}
            className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2 text-sm font-medium text-red-700 hover:bg-red-100 disabled:opacity-50 dark:border-red-900/50 dark:bg-red-950/40 dark:text-red-300 dark:hover:bg-red-950/70"
          >
            {leaveLabel}
          </button>

          {showSaveAndLeave && onSaveAndLeave && (
            <button
              type="button"
              onClick={onSaveAndLeave}
              disabled={isSaving}
              className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3.5 py-2 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-60"
            >
              {isSaving ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Save className="h-4 w-4" />
              )}
              {saveAndLeaveLabel}
            </button>
          )}
        </div>
      </div>
    </div>
  )
}
