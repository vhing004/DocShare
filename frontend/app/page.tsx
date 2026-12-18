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
        {/* Editorial Hero — kết hợp tương phản #fefcfa & #010002 */}
        <section className="rounded-3xl border border-line bg-surface p-6 shadow-sm sm:p-10">
          <div className="grid items-center gap-8 lg:grid-cols-12">
            <div className="space-y-5 lg:col-span-7">
              <div className="inline-flex items-center gap-2 rounded-full bg-accent px-3 py-1 text-xs font-semibold text-accent-ink">
                <BookOpen className="h-3.5 w-3.5" />
                <span>Bàn học trực tuyến cho học sinh &amp; giáo viên</span>
              </div>

              <h1 className="max-w-[20ch] text-3xl font-extrabold leading-tight tracking-tight text-ink sm:text-5xl">
                Luyện đề trắc nghiệm rõ ràng, tập trung.
              </h1>

              <p className="max-w-[58ch] text-sm leading-relaxed text-ink-muted sm:text-base">
                Tìm đề thi tiếng Việt không dấu, dán trực tiếp một câu hỏi để tra cứu, hoặc tải lên
                file PDF/DOCX để tự động tách đề và làm bài ngay trên trình duyệt.
              </p>

              <form action="/exams" method="GET" className="flex max-w-xl gap-2 pt-1">
                <div className="relative flex-1">
                  <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-muted" />
                  <input
                    type="text"
                    name="q"
                    placeholder="Tìm đề thi (vd: toan 12, thpt qg, dao dong co)..."
                    aria-label="Tìm kiếm đề thi trên trang chủ"
                    className="w-full rounded-xl border border-line bg-canvas py-3 pl-10 pr-4 text-sm text-ink shadow-sm focus:border-accent focus:outline-none focus:ring-2 focus:ring-ink/10"
                  />
                </div>
                <button
                  type="submit"
                  className="shrink-0 rounded-xl bg-accent px-5 py-3 text-sm font-semibold text-accent-ink transition hover:bg-accent-hover"
                >
                  Tìm đề
                </button>
              </form>
            </div>

            {/* Cột phải: Bảng thao tác nhanh nền #010002 chữ #fefcfa tạo điểm nhấn hai màu */}
            <div className="divide-y divide-white/15 rounded-2xl bg-accent text-accent-ink shadow-md lg:col-span-5">
              <Link
                href="/exams"
                className="flex items-center justify-between gap-3 rounded-t-2xl p-4 transition hover:bg-white/10"
              >
                <div className="flex items-start gap-3">
                  <div className="rounded-lg bg-white/15 p-2 text-accent-ink">
                    <BookOpen className="h-5 w-5" />
                  </div>
                  <div>
                    <div className="text-sm font-bold text-accent-ink">Khám phá thư viện đề</div>
                    <div className="text-xs text-accent-ink/75">
                      Lọc theo môn học, khối lớp, độ khó và lời giải
                    </div>
                  </div>
                </div>
                <ArrowRight className="h-4 w-4 shrink-0 text-accent-ink/70" />
              </Link>

              <Link
                href="/import"
                className="flex items-center justify-between gap-3 p-4 transition hover:bg-white/10"
              >
                <div className="flex items-start gap-3">
                  <div className="rounded-lg bg-white/15 p-2 text-accent-ink">
                    <FilePlus2 className="h-5 w-5" />
                  </div>
                  <div>
                    <div className="text-sm font-bold text-accent-ink">Nhập đề từ PDF / DOCX</div>
                    <div className="text-xs text-accent-ink/75">
                      Tự động tách câu hỏi, ghép đáp án và kiểm duyệt
                    </div>
                  </div>
                </div>
                <ArrowRight className="h-4 w-4 shrink-0 text-accent-ink/70" />
              </Link>

              <Link
                href="/documents"
                className="flex items-center justify-between gap-3 p-4 transition hover:bg-white/10"
              >
                <div className="flex items-start gap-3">
                  <div className="rounded-lg bg-white/15 p-2 text-accent-ink">
                    <FolderOpen className="h-5 w-5" />
                  </div>
                  <div>
                    <div className="text-sm font-bold text-accent-ink">Kho tài liệu học tập</div>
                    <div className="text-xs text-accent-ink/75">
                      Xem trực tiếp PDF, tải xuống tài liệu ôn thi
                    </div>
                  </div>
                </div>
                <ArrowRight className="h-4 w-4 shrink-0 text-accent-ink/70" />
              </Link>

              <div className="flex items-center gap-2 px-4 py-3 text-xs text-accent-ink/80">
                <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
                <span>Hỗ trợ chế độ Luyện tập, Thi thử &amp; tự lưu tiến độ khi mất mạng</span>
              </div>
            </div>
          </div>
        </section>

        {/* Duyệt nhanh theo môn học */}
        <section className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-xl font-bold text-ink">Duyệt nhanh theo môn học</h2>
            <Link
              href="/exams"
              className="inline-flex items-center gap-1 text-sm font-medium text-ink underline-offset-4 hover:underline"
            >
              Xem tất cả <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-6">
            {SUBJECT_OPTIONS.slice(0, 6).map((subject) => (
              <Link
                key={subject.value}
                href={`/exams?subject=${subject.value}`}
                className="flex items-center justify-center rounded-xl border border-line bg-surface px-4 py-3 text-sm font-semibold text-ink transition hover:border-accent hover:bg-accent hover:text-accent-ink"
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
              <h2 className="text-xl font-bold text-ink">Đề thi nổi bật</h2>
              <p className="text-sm text-ink-muted">
                Các đề thi công khai có nhiều lượt luyện tập nhất trên DocShare.
              </p>
            </div>
            <Link
              href="/exams?sort=popular"
              className="inline-flex items-center gap-1 text-sm font-medium text-ink underline-offset-4 hover:underline"
            >
              Xem thêm <ArrowRight className="h-4 w-4" />
            </Link>
          </div>

          {featuredExams.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-line bg-surface p-8 text-center text-sm text-ink-muted">
              Chưa có đề thi công khai nào. Hãy là người đầu tiên{' '}
              <Link href="/import" className="font-semibold text-ink underline underline-offset-4">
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
