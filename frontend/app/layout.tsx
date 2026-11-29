import type { Metadata } from 'next'
import { Inter } from 'next/font/google'
import { AuthProvider } from '@/components/auth/AuthProvider'
import './globals.css'

const inter = Inter({
  subsets: ['latin', 'vietnamese'],
  display: 'swap',
})

export const metadata: Metadata = {
  title: {
    default: 'DocShare — Luyện thi trắc nghiệm & Kho tài liệu',
    template: '%s | DocShare',
  },
  description: 'Tải đề trắc nghiệm, làm bài online, nhận giải thích AI. Kho tài liệu học tập miễn phí.',
  keywords: ['luyện thi', 'trắc nghiệm', 'đề thi', 'tài liệu học tập', 'AI giải thích'],
}

export default function RootLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return (
    <html lang="vi" suppressHydrationWarning>
      <body className={inter.className}>
        <AuthProvider>{children}</AuthProvider>
      </body>
    </html>
  )
}
