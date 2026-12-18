'use client'

import { useEffect } from 'react'
import { useRouter } from 'next/navigation'
import { Loader2 } from 'lucide-react'

/**
 * Cổng kiểm duyệt đã được hợp nhất vào /admin để vận hành trên 1 cổng duy nhất.
 */
export default function ModerationRedirectPage() {
  const router = useRouter()

  useEffect(() => {
    router.replace('/admin?tab=reports')
  }, [router])

  return (
    <div className="flex min-h-[40vh] items-center justify-center gap-2 text-sm text-ink-muted">
      <Loader2 className="h-5 w-5 animate-spin" />
      <span>Đang chuyển hướng tới Cổng quản trị...</span>
    </div>
  )
}
