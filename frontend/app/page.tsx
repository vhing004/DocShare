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
    <main className="flex min-h-screen flex-col items-center justify-center gap-8 p-8">
      <div className="text-center">
        <h1 className="text-5xl font-bold text-primary-700 mb-3">DocShare</h1>
        <p className="text-xl text-gray-500">
          Nền tảng học tập & luyện thi trắc nghiệm
        </p>
      </div>

      {/* Status card */}
      <div className="rounded-xl border border-gray-200 bg-gray-50 p-6 font-mono text-sm w-full max-w-md">
        <p className="font-semibold mb-1">{apiStatus}</p>
        {apiDetail && <p className="text-gray-500 text-xs">{apiDetail}</p>}
      </div>

      <div className="text-center text-sm text-gray-400">
        <p>Môi trường dev đang chạy tốt.</p>
        <p>Bước tiếp theo: Module Tài khoản & Phân quyền.</p>
      </div>
    </main>
  )
}
