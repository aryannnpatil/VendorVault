import { useState } from 'react'
import { ArrowRight, LockKeyhole } from 'lucide-react'
import { Navigate, useLocation, useNavigate } from 'react-router-dom'
import { useAuth } from '../../auth/AuthContext'

function LoginPage() {
  const { user, loading, error, login } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const [credentials, setCredentials] = useState({ email: '', password: '' })
  const [submitting, setSubmitting] = useState(false)

  if (!loading && user) {
    return <Navigate to="/" replace />
  }

  async function handleSubmit(event) {
    event.preventDefault()
    setSubmitting(true)
    const success = await login(credentials)
    setSubmitting(false)

    if (success) {
      navigate(location.state?.from?.pathname || '/', { replace: true })
    }
  }

  return (
    <main className="grid min-h-screen bg-slate-50 lg:grid-cols-2">
      <section className="hidden flex-col justify-between bg-indigo-700 p-12 text-white lg:flex">
        <div className="flex items-center gap-3">
          <div className="grid size-10 place-items-center rounded-xl bg-white/15 text-lg font-bold">
            V
          </div>
          <span className="text-lg font-semibold">VendorVault</span>
        </div>
        <div className="max-w-lg pb-16">
          <p className="text-sm font-semibold uppercase tracking-[0.18em] text-indigo-200">
            Vendor management
          </p>
          <h1 className="mt-5 text-4xl font-semibold leading-tight tracking-tight">
            Procurement clarity starts here.
          </h1>
          <p className="mt-5 leading-7 text-indigo-100">
            Sign in to manage your organization&apos;s vendors and purchasing
            workspace.
          </p>
        </div>
        <p className="text-sm text-indigo-200">Secure access to your workspace</p>
      </section>

      <section className="flex items-center justify-center px-6 py-12">
        <div className="w-full max-w-md">
          <div className="mb-10 flex items-center gap-3 lg:hidden">
            <div className="grid size-10 place-items-center rounded-xl bg-indigo-600 text-lg font-bold text-white">
              V
            </div>
            <span className="font-semibold">VendorVault</span>
          </div>
          <div className="mb-8 grid size-12 place-items-center rounded-xl bg-indigo-50 text-indigo-700">
            <LockKeyhole size={22} aria-hidden="true" />
          </div>
          <h2 className="text-3xl font-semibold tracking-tight text-slate-900">
            Welcome back
          </h2>
          <p className="mt-2 text-sm text-slate-600">
            Enter your account details to continue.
          </p>

          {error && (
            <p
              className="mt-6 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
              role="alert"
            >
              {error}
            </p>
          )}

          <form className="mt-8 space-y-5" onSubmit={handleSubmit}>
            <label className="block text-sm font-medium text-slate-700">
              Email address
              <input
                autoComplete="email"
                className="mt-2 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-3 text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-indigo-500 focus:ring-4 focus:ring-indigo-100"
                name="email"
                onChange={(event) =>
                  setCredentials((current) => ({ ...current, email: event.target.value }))
                }
                required
                type="email"
                value={credentials.email}
              />
            </label>
            <label className="block text-sm font-medium text-slate-700">
              Password
              <input
                autoComplete="current-password"
                className="mt-2 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-3 text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-indigo-500 focus:ring-4 focus:ring-indigo-100"
                name="password"
                onChange={(event) =>
                  setCredentials((current) => ({ ...current, password: event.target.value }))
                }
                required
                type="password"
                value={credentials.password}
              />
            </label>
            <button
              className="flex w-full items-center justify-center gap-2 rounded-lg bg-indigo-600 px-4 py-3 font-medium text-white transition hover:bg-indigo-700 focus:outline-none focus:ring-4 focus:ring-indigo-200 disabled:cursor-not-allowed disabled:opacity-60"
              disabled={submitting || loading}
              type="submit"
            >
              {submitting ? 'Signing in…' : 'Sign in'}
              {!submitting && <ArrowRight size={17} aria-hidden="true" />}
            </button>
          </form>
        </div>
      </section>
    </main>
  )
}

export default LoginPage
