import Link from 'next/link'
import { ArrowRight, BookOpen, CheckCircle2, FilePlus2, FolderOpen, Search } from 'lucide-react'
import { ExamCard } from '@/components/exams/ExamCard'
import { Navbar } from '@/components/layout/Navbar'
import { SUBJECT_OPTIONS } from '@/lib/documents'
import { fetchFeaturedExamsServer } from '@/lib/exams'

export const revalidate = 60

export default async function HomePage() {
  const featuredExams = await fetchFeaturedExamsServer()

  return (
    <div className="min-h-screen bg-canvas text-ink">
      <Navbar />

      <main className="mx-auto max-w-6xl space-y-14 px-4 py-10">
        {/* Editorial Hero — cấu trúc 2 cột sắc nét, không dùng gradient wash đại trà */}
        <section className="rounded-3xl border border-slate-200 bg-surface p-6 shadow-sm dark:border-slate-800 sm:p-10">
          <div className="grid items-center gap-8 lg:grid-cols-12">
            <div className="space-y-5 lg:col-span-7">
              <div className="inline-flex items-center gap-2 rounded-full border border-blue-200 bg-blue-50 px-3 py-1 text-xs font-semibold text-blue-800 dark:border-blue-900/70 dark:bg-blue-950/60 dark:text-blue-300">
                <BookOpen className="h-3.5 w-3.5" />
                <span>Bàn học trực tuyến cho học sinh &amp; giáo viên</span>
              </div>

              <h1 className="max-w-[20ch] text-3xl font-extrabold leading-tight tracking-tight text-slate-900 dark:text-slate-50 sm:text-5xl">
                Luyện đề trắc nghiệm rõ ràng, tập trung.
              </h1>

              <p className="max-w-[58ch] text-sm leading-relaxed text-slate-600 dark:text-slate-300 sm:text-base">
                Tìm đề thi tiếng Việt không dấu, dán trực tiếp một câu hỏi để tra cứu, hoặc tải lên
                file PDF/DOCX để tự động tách đề và làm bài ngay trên trình duyệt.
              </p>

              <form action="/exams" method="GET" className="flex max-w-xl gap-2 pt-1">
                <div className="relative flex-1">
                  <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    name="q"
                    placeholder="Tìm đề thi (vd: toan 12, thpt qg, dao dong co)..."
                    aria-label="Tìm kiếm đề thi trên trang chủ"
                    className="w-full rounded-xl border border-slate-300 bg-white py-3 pl-10 pr-4 text-sm text-slate-900 shadow-sm focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:focus:border-blue-400 dark:focus:ring-blue-900/40"
                  />
                </div>
                <button
                  type="submit"
                  className="shrink-0 rounded-xl bg-blue-700 px-5 py-3 text-sm font-semibold text-white transition hover:bg-blue-800 dark:bg-blue-600 dark:hover:bg-blue-500"
                >
                  Tìm đề
                </button>
              </form>
            </div>

            {/* Cột phải: Bảng thao tác nhanh có đường phân tách cấu trúc */}
            <div className="divide-y divide-slate-200 rounded-2xl border border-slate-200 bg-slate-50/70 dark:divide-slate-800 dark:border-slate-800 dark:bg-slate-900/60 lg:col-span-5">
              <Link
                href="/exams"
                className="flex items-center justify-between gap-3 p-4 transition hover:bg-white dark:hover:bg-slate-800/70"
              >
                <div className="flex items-start gap-3">
                  <div className="rounded-lg bg-blue-100 p-2 text-blue-700 dark:bg-blue-950 dark:text-blue-400">
                    <BookOpen className="h-5 w-5" />
                  </div>
                  <div>
                    <div className="text-sm font-bold text-slate-900 dark:text-slate-100">
                      Khám phá thư viện đề
                    </div>
                    <div className="text-xs text-slate-500 dark:text-slate-400">
                      Lọc theo môn học, khối lớp, độ khó và lời giải
                    </div>
                  </div>
                </div>
                <ArrowRight className="h-4 w-4 shrink-0 text-slate-400" />
              </Link>

              <Link
                href="/import"
                className="flex items-center justify-between gap-3 p-4 transition hover:bg-white dark:hover:bg-slate-800/70"
              >
                <div className="flex items-start gap-3">
                  <div className="rounded-lg bg-amber-100 p-2 text-amber-700 dark:bg-amber-950/70 dark:text-amber-400">
                    <FilePlus2 className="h-5 w-5" />
                  </div>
                  <div>
                    <div className="text-sm font-bold text-slate-900 dark:text-slate-100">
                      Nhập đề từ PDF / DOCX
                    </div>
                    <div className="text-xs text-slate-500 dark:text-slate-400">
                      Tự động tách câu hỏi, ghép đáp án và kiểm duyệt
                    </div>
                  </div>
                </div>
                <ArrowRight className="h-4 w-4 shrink-0 text-slate-400" />
              </Link>

              <Link
                href="/documents"
                className="flex items-center justify-between gap-3 p-4 transition hover:bg-white dark:hover:bg-slate-800/70"
              >
                <div className="flex items-start gap-3">
                  <div className="rounded-lg bg-emerald-100 p-2 text-emerald-700 dark:bg-emerald-950/70 dark:text-emerald-400">
                    <FolderOpen className="h-5 w-5" />
                  </div>
                  <div>
                    <div className="text-sm font-bold text-slate-900 dark:text-slate-100">
                      Kho tài liệu học tập
                    </div>
                    <div className="text-xs text-slate-500 dark:text-slate-400">
                      Xem trực tiếp PDF, tải xuống tài liệu ôn thi
                    </div>
                  </div>
                </div>
                <ArrowRight className="h-4 w-4 shrink-0 text-slate-400" />
              </Link>

              <div className="flex items-center gap-2 px-4 py-3 text-xs text-slate-500 dark:text-slate-400">
                <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
                <span>Hỗ trợ chế độ Luyện tập, Thi thử &amp; tự lưu tiến độ khi mất mạng</span>
              </div>
            </div>
          </div>
        </section>

        {/* Duyệt nhanh theo môn học */}
        <section className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-xl font-bold text-slate-900 dark:text-slate-100">
              Duyệt nhanh theo môn học
            </h2>
            <Link
              href="/exams"
              className="inline-flex items-center gap-1 text-sm font-medium text-blue-700 hover:underline dark:text-blue-400"
            >
              Xem tất cả <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-6">
            {SUBJECT_OPTIONS.slice(0, 6).map((subject) => (
              <Link
                key={subject.value}
                href={`/exams?subject=${subject.value}`}
                className="flex items-center justify-center rounded-xl border border-slate-200 bg-surface px-4 py-3 text-sm font-semibold text-slate-800 transition hover:border-blue-500 hover:bg-blue-50/70 hover:text-blue-700 dark:border-slate-800 dark:text-slate-200 dark:hover:border-blue-500/70 dark:hover:bg-blue-950/40 dark:hover:text-blue-300"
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
              <h2 className="text-xl font-bold text-slate-900 dark:text-slate-100">
                Đề thi nổi bật
              </h2>
              <p className="text-sm text-slate-500 dark:text-slate-400">
                Các đề thi công khai có nhiều lượt luyện tập nhất trên DocShare.
              </p>
            </div>
            <Link
              href="/exams?sort=popular"
              className="inline-flex items-center gap-1 text-sm font-medium text-blue-700 hover:underline dark:text-blue-400"
            >
              Xem thêm <ArrowRight className="h-4 w-4" />
            </Link>
          </div>

          {featuredExams.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-300 bg-surface p-8 text-center text-sm text-slate-500 dark:border-slate-700 dark:text-slate-400">
              Chưa có đề thi công khai nào. Hãy là người đầu tiên{' '}
              <Link
                href="/import"
                className="font-semibold text-blue-700 hover:underline dark:text-blue-400"
              >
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
