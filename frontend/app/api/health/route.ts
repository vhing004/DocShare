import { NextResponse } from 'next/server'

/**
 * GET /api/health
 * Proxy sang Django health check endpoint.
 * Dùng để frontend kiểm tra kết nối từ server-side.
 */
export async function GET() {
  try {
    const apiUrl = process.env.API_INTERNAL_URL || 'http://api:8000'
    const response = await fetch(`${apiUrl}/api/health/`, {
      cache: 'no-store',
      signal: AbortSignal.timeout(5000),
    })

    if (!response.ok) {
      return NextResponse.json(
        { status: 'error', message: `API trả về HTTP ${response.status}` },
        { status: 502 }
      )
    }

    const data = await response.json()
    return NextResponse.json(data)
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unknown error'
    return NextResponse.json(
      { status: 'error', message: `Không kết nối được: ${message}` },
      { status: 503 }
    )
  }
}
