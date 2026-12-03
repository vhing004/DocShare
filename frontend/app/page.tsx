import Link from 'next/link'
import { Navbar } from '@/components/layout/Navbar'
import { checkApiHealth } from '@/lib/api'

// Trang home tạm — sẽ được thay bằng trang thật ở Bước 7 (Thư viện đề)
export default async function HomePage() {
  let apiStatus = '⏳ Đang kiểm tra...'
  let apiDetail = ''

  try {
    const health = await checkApiHealth()
    if (health.status === 'ok') {
      apiStatus = '✅ API: Kết nối thành công'
      apiDetail = `DB: ${health.db} | Redis: ${health.redis} | Celery: ${health.celery}`
    } else {
      apiStatus = `⚠️ API: ${health.status}`
      apiDetail = `DB: ${health.db} | Redis: ${health.redis}`
    }
  } catch {
    apiStatus = '❌ API: Không kết nối được'
    apiDetail = 'Kiểm tra docker compose up đã chạy chưa'
  }

  return (
    <div className="min-h-screen bg-gray-50">
      <Navbar />
      <main className="flex flex-col items-center justify-center gap-8 px-4 py-16">
        <div className="text-center">
          <h1 className="mb-3 text-5xl font-bold text-primary-700">DocShare</h1>
          <p className="text-xl text-gray-500">Nền tảng học tập & luyện thi trắc nghiệm</p>
        </div>

        {/* Status card */}
        <div className="w-full max-w-md rounded-xl border border-gray-200 bg-white p-6 font-mono text-sm">
          <p className="mb-1 font-semibold">{apiStatus}</p>
          {apiDetail && <p className="text-xs text-gray-500">{apiDetail}</p>}
        </div>

        <div className="flex flex-wrap justify-center gap-3">
          <Link
            href="/documents"
            className="rounded-lg bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-700"
          >
            Kho tài liệu
          </Link>
          <Link
            href="/login"
            className="rounded-lg border border-gray-300 bg-white px-5 py-2.5 text-sm font-semibold text-gray-700 hover:bg-gray-50"
          >
            Đăng nhập
          </Link>
          <Link
            href="/register"
            className="rounded-lg border border-gray-300 bg-white px-5 py-2.5 text-sm font-semibold text-gray-700 hover:bg-gray-50"
          >
            Đăng ký tài khoản
          </Link>
          <Link
            href="/profile"
            className="rounded-lg border border-gray-300 bg-white px-5 py-2.5 text-sm font-semibold text-gray-700 hover:bg-gray-50"
          >
            Hồ sơ cá nhân
          </Link>
        </div>
      </main>
    </div>
  )
}
