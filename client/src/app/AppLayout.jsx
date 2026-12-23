import { NavLink, Outlet } from 'react-router-dom'
import {
  BarChart3,
  ClipboardList,
  FileText,
  LayoutDashboard,
  PackageCheck,
  Users,
} from 'lucide-react'
import { useState } from 'react'
import { useAuth } from '../auth/AuthContext'

const navigation = [
  { label: 'Dashboard', to: '/', icon: LayoutDashboard, end: true },
  { label: 'Vendors', to: '/vendors', icon: Users },
  { label: 'Purchase orders', to: '/purchase-orders', icon: ClipboardList },
  { label: 'Invoices', to: '/invoices', icon: FileText },
  { label: 'Performance', to: '/performance', icon: BarChart3 },
  { label: 'Users', to: '/users', icon: PackageCheck, roles: ['admin'] },
]

function AppLayout() {
  const { user, logout, error } = useAuth()
  const [logoutError, setLogoutError] = useState('')

  async function handleLogout() {
    setLogoutError('')
    try {
      await logout()
    } catch {
      setLogoutError('Sign out failed. Please try again.')
    }
  }

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 md:flex">
      <aside className="border-b border-slate-200 bg-white px-5 py-5 md:flex md:w-64 md:flex-col md:border-b-0 md:border-r">
        <div className="mb-6 flex items-center gap-3 md:mb-10">
          <div className="grid size-10 place-items-center rounded-xl bg-indigo-600 text-lg font-bold text-white">
            V
          </div>
          <div>
            <p className="font-semibold tracking-tight">VendorVault</p>
            <p className="text-xs text-slate-500">Procurement workspace</p>
          </div>
        </div>

        <nav aria-label="Main navigation" className="flex gap-2 overflow-x-auto md:flex-col">
          {navigation
            .filter(({ roles }) => !roles || roles.includes(user.role))
            .map(({ label, to, icon: Icon, end }) => (
            <NavLink
              key={to}
              to={to}
              end={end}
              className={({ isActive }) =>
                `flex shrink-0 items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition ${
                  isActive
                    ? 'bg-indigo-50 text-indigo-700'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                }`
              }
            >
              <Icon size={18} aria-hidden="true" />
              {label}
            </NavLink>
            ))}
        </nav>

        <div className="mt-auto hidden rounded-xl bg-slate-50 p-4 text-sm text-slate-600 md:block">
          <p className="font-medium text-slate-800">Foundation phase</p>
          <p className="mt-1 text-xs leading-5">
            Your procurement workspace is ready to be configured.
          </p>
        </div>
      </aside>

      <main className="min-w-0 flex-1">
        <header className="flex h-16 items-center justify-between border-b border-slate-200 bg-white px-6 md:px-10">
          <p className="text-sm font-medium text-slate-500">Vendor management</p>
          <div className="flex items-center gap-3">
            <div className="hidden text-right sm:block">
              <p className="text-sm font-medium text-slate-800">{user.name}</p>
              <p className="text-xs capitalize text-slate-500">
                {user.role.replace('_', ' ')}
              </p>
            </div>
            <button
              className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
              onClick={handleLogout}
              type="button"
            >
              Sign out
            </button>
          </div>
        </header>
        {(logoutError || error) && (
          <p className="border-b border-red-200 bg-red-50 px-6 py-2 text-sm text-red-700" role="alert">
            {logoutError || error}
          </p>
        )}
        <div className="mx-auto max-w-7xl p-6 md:p-10">
          <Outlet />
        </div>
      </main>
    </div>
  )
}

export default AppLayout
