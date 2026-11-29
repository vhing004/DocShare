'use client'

import { useEffect, useRef } from 'react'

declare global {
  interface Window {
    google?: {
      accounts: {
        id: {
          initialize: (config: {
            client_id: string
            callback: (response: { credential: string }) => void
          }) => void
          renderButton: (
            parent: HTMLElement,
            options: { theme?: string; size?: string; width?: string; text?: string }
          ) => void
        }
      }
    }
  }
}

interface GoogleLoginButtonProps {
  onSuccess: (credential: string) => Promise<void> | void
  onError?: (message: string) => void
}

export function GoogleLoginButton({ onSuccess, onError }: GoogleLoginButtonProps) {
  const buttonRef = useRef<HTMLDivElement>(null)
  const clientId = process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID

  useEffect(() => {
    if (!clientId || !buttonRef.current) return

    const initButton = () => {
      if (!window.google?.accounts?.id || !buttonRef.current) return
      window.google.accounts.id.initialize({
        client_id: clientId,
        callback: async (response) => {
          if (!response.credential) {
            onError?.('Không nhận được mã xác thực từ Google.')
            return
          }
          await onSuccess(response.credential)
        },
      })
      buttonRef.current.innerHTML = ''
      window.google.accounts.id.renderButton(buttonRef.current, {
        theme: 'outline',
        size: 'large',
        width: '360',
        text: 'continue_with',
      })
    }

    if (window.google?.accounts?.id) {
      initButton()
      return
    }

    const script = document.createElement('script')
    script.src = 'https://accounts.google.com/gsi/client'
    script.async = true
    script.defer = true
    script.onload = initButton
    document.body.appendChild(script)

    return () => {
      script.onload = null
    }
  }, [clientId, onError, onSuccess])

  if (!clientId) {
    return (
      <div className="rounded-lg border border-dashed border-gray-300 bg-gray-50 px-3 py-2 text-center text-xs text-gray-500">
        Đăng nhập Google chưa cấu hình (<code>NEXT_PUBLIC_GOOGLE_CLIENT_ID</code>)
      </div>
    )
  }

  return <div ref={buttonRef} className="flex justify-center" />
}
