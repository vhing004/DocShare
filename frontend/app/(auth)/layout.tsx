import Link from 'next/link'
import { BookOpen } from 'lucide-react'

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-canvas px-4 py-12 text-ink">
      <Link
        href="/"
        className="mb-6 flex items-center gap-2 text-2xl font-bold text-blue-700 dark:text-blue-400"
      >
        <BookOpen className="h-7 w-7" />
        <span>DocShare</span>
      </Link>
      <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-surface p-8 shadow-sm dark:border-slate-800">
        {children}
      </div>
    </div>
  )
}
