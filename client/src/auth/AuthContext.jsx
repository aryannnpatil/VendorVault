import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import api, { setCsrfToken } from '../lib/api'

const AuthContext = createContext(null)

function getErrorMessage(error, fallback) {
  return error.response?.data?.message || fallback
}

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const acceptSession = useCallback((session) => {
    setCsrfToken(session.csrfToken)
    setUser(session.user)
    setError('')
  }, [])

  useEffect(() => {
    let active = true

    api
      .get('/auth/me')
      .then(({ data }) => {
        if (active) acceptSession(data)
      })
      .catch((requestError) => {
        if (!active) return
        setCsrfToken(null)
        if (requestError.response?.status !== 401) {
          setError(getErrorMessage(requestError, 'Unable to verify your session.'))
        }
      })
      .finally(() => {
        if (active) setLoading(false)
      })

    return () => {
      active = false
    }
  }, [acceptSession])

  const login = useCallback(async (credentials) => {
    setError('')
    try {
      const { data } = await api.post('/auth/login', credentials)
      acceptSession(data)
      return true
    } catch (requestError) {
      setError(getErrorMessage(requestError, 'Unable to sign in. Please try again.'))
      return false
    }
  }, [acceptSession])

  const logout = useCallback(async () => {
    setError('')
    try {
      await api.post('/auth/logout')
      setCsrfToken(null)
      setUser(null)
    } catch (requestError) {
      setError(getErrorMessage(requestError, 'Unable to sign out. Please try again.'))
      throw requestError
    }
  }, [])

  const value = useMemo(
    () => ({ user, loading, error, login, logout }),
    [user, loading, error, login, logout],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

// The provider and hook are intentionally colocated so auth state has one owner.
// eslint-disable-next-line react-refresh/only-export-components
export function useAuth() {
  const context = useContext(AuthContext)
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider')
  }
  return context
}
