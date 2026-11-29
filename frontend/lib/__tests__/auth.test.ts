import { describe, expect, it } from 'vitest'
import { getAccessToken, setAccessToken } from '@/lib/api'

describe('auth token memory store', () => {
  it('stores and clears access token in memory', () => {
    setAccessToken(null)
    expect(getAccessToken()).toBeNull()

    setAccessToken('jwt-access-token')
    expect(getAccessToken()).toBe('jwt-access-token')

    setAccessToken(null)
    expect(getAccessToken()).toBeNull()
  })
})
