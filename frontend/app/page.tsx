import Link from 'next/link'
import { ArrowRight, BookOpen, FilePlus2, FolderOpen, Search, Sparkles } from 'lucide-react'
import { ExamCard } from '@/components/exams/ExamCard'
import { Navbar } from '@/components/layout/Navbar'
import { SUBJECT_OPTIONS } from '@/lib/documents'
import { fetchFeaturedExamsServer } from '@/lib/exams'

export const dynamic = 'force-dynamic'

export default async function HomePage() {
  const featuredExams = await fetchFeaturedExamsServer()

  return (
    <div className="min-h-screen bg-gray-50">
      <Navbar />

      <main className="mx-auto max-w-6xl space-y-12 px-4 py-10">
        {/* Hero & Thanh tìm kiếm nhanh */}
        <section className="rounded-3xl bg-gradient-to-br from-blue-600 via-blue-700 to-indigo-800 px-6 py-12 text-white shadow-lg sm:px-10">
          <div className="mx-auto max-w-3xl space-y-5 text-center">
            <div className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3.5 py-1 text-xs font-semibold backdrop-blur">
              <Sparkles className="h-3.5 w-3.5" />
              <span>Luyện thi trắc nghiệm thông minh &amp; Kho tài liệu học tập</span>
            </div>

            <h1 className="text-3xl font-extrabold tracking-tight sm:text-5xl">
              Tìm đề thi, luyện tập &amp; chấm điểm tức thì
            </h1>
            <p className="text-sm text-blue-100 sm:text-base">
              Nhập đề từ PDF/DOCX trong vài giây, tìm kiếm tiếng Việt không dấu hoặc dán trực tiếp
              nội dung câu hỏi để ôn tập hiệu quả.
            </p>

            <form action="/exams" method="GET" className="mx-auto flex max-w-2xl gap-2 pt-2">
              <div className="relative flex-1">
                <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
                <input
                  type="text"
                  name="q"
                  placeholder="Tìm đề thi (vd: toan 12, thpt qg, dao dong co)..."
                  aria-label="Tìm kiếm đề thi trên trang chủ"
                  className="w-full rounded-xl border-0 bg-white py-3 pl-10 pr-4 text-sm text-gray-900 shadow-sm focus:outline-none focus:ring-2 focus:ring-blue-300"
                />
              </div>
              <button
                type="submit"
                className="shrink-0 rounded-xl bg-amber-400 px-5 py-3 text-sm font-bold text-gray-900 transition hover:bg-amber-300"
              >
                Tìm đề
              </button>
            </form>

            <div className="flex flex-wrap justify-center gap-3 pt-2 text-sm">
              <Link
                href="/exams"
                className="inline-flex items-center gap-1.5 rounded-xl bg-white px-4 py-2 font-semibold text-blue-700 hover:bg-blue-50"
              >
                <BookOpen className="h-4 w-4" />
                <span>Khám phá thư viện đề</span>
              </Link>
              <Link
                href="/import"
                className="inline-flex items-center gap-1.5 rounded-xl border border-white/30 bg-white/10 px-4 py-2 font-semibold text-white hover:bg-white/20"
              >
                <FilePlus2 className="h-4 w-4" />
                <span>Nhập đề từ PDF / DOCX</span>
              </Link>
              <Link
                href="/documents"
                className="inline-flex items-center gap-1.5 rounded-xl border border-white/30 bg-white/10 px-4 py-2 font-semibold text-white hover:bg-white/20"
              >
                <FolderOpen className="h-4 w-4" />
                <span>Kho tài liệu</span>
              </Link>
            </div>
          </div>
        </section>

        {/* Duyệt nhanh theo môn học */}
        <section className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-xl font-bold text-gray-900">Duyệt nhanh theo môn học</h2>
            <Link
              href="/exams"
              className="inline-flex items-center gap-1 text-sm font-medium text-blue-600 hover:underline"
            >
              Xem tất cả <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 md:grid-cols-6">
            {SUBJECT_OPTIONS.slice(0, 6).map((subject) => (
              <Link
                key={subject.value}
                href={`/exams?subject=${subject.value}`}
                className="flex items-center justify-center rounded-xl border border-gray-200 bg-white px-4 py-3 text-sm font-semibold text-gray-800 shadow-sm transition hover:border-blue-400 hover:bg-blue-50 hover:text-blue-700"
              >
                {subject.label}
              </Link>
            ))}
          </div>
        </section>

        {/* Đề thi nổi bật */}
        <section className="space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-xl font-bold text-gray-900">Đề thi nổi bật</h2>
              <p className="text-sm text-gray-500">
                Các đề thi công khai có nhiều lượt luyện tập nhất trên DocShare.
              </p>
            </div>
            <Link
              href="/exams?sort=popular"
              className="inline-flex items-center gap-1 text-sm font-medium text-blue-600 hover:underline"
            >
              Xem thêm <ArrowRight className="h-4 w-4" />
            </Link>
          </div>

          {featuredExams.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-gray-300 bg-white p-8 text-center text-sm text-gray-500">
              Chưa có đề thi công khai nào. Hãy là người đầu tiên{' '}
              <Link href="/import" className="font-semibold text-blue-600 hover:underline">
                nhập và xuất bản đề thi
              </Link>
              !
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
              {featuredExams.map((exam) => (
                <ExamCard key={exam.id} exam={exam} />
              ))}
            </div>
          )}
        </section>
      </main>
    </div>
  )
}
