import { useCallback, useEffect, useState } from 'react'
import { UserPlus } from 'lucide-react'
import { useAuth } from '../../auth/AuthContext'
import api from '../../lib/api'

const roles = ['admin', 'procurement_manager', 'viewer']
const initialForm = { name: '', email: '', password: '', role: 'viewer' }

function UserManagementPage() {
  const { user: currentUser } = useAuth()
  const [users, setUsers] = useState([])
  const [page, setPage] = useState(1)
  const [pagination, setPagination] = useState(null)
  const [form, setForm] = useState(initialForm)
  const [editingUserId, setEditingUserId] = useState(null)
  const [editForm, setEditForm] = useState({ name: '', email: '' })
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  useEffect(() => {
    let active = true
    api
      .get('/users', { params: { page, limit: 20 } })
      .then(({ data }) => {
        if (active) {
          setUsers(data.users)
          setPagination(data.pagination)
        }
      })
      .catch((requestError) => {
        if (active) {
          setError(requestError.response?.data?.message || 'Unable to load users.')
        }
      })
      .finally(() => {
        if (active) setLoading(false)
      })

    return () => {
      active = false
    }
  }, [page])

  const loadUsers = useCallback(async () => {
    try {
      const { data } = await api.get('/users', { params: { page, limit: 20 } })
      setUsers(data.users)
      setPagination(data.pagination)
    } catch (requestError) {
      setError(requestError.response?.data?.message || 'Unable to load users.')
    }
  }, [page])

  async function createUser(event) {
    event.preventDefault()
    setSaving(true)
    setError('')
    setNotice('')
    try {
      await api.post('/users', form)
      setForm(initialForm)
      setNotice('User created.')
      await loadUsers()
    } catch (requestError) {
      setError(requestError.response?.data?.message || 'Unable to create user.')
    } finally {
      setSaving(false)
    }
  }

  async function updateUser(id, changes) {
    setError('')
    setNotice('')
    try {
      const { data } = await api.patch(`/users/${id}`, changes)
      setUsers((current) => current.map((user) => (user.id === id ? data.user : user)))
      setNotice('User details updated.')
      return true
    } catch (requestError) {
      setError(requestError.response?.data?.message || 'Unable to update user.')
      return false
    }
  }

  async function saveUserDetails(id) {
    const saved = await updateUser(id, editForm)
    if (saved) setEditingUserId(null)
  }

  async function updateRole(id, role) {
    setError('')
    setNotice('')
    try {
      const { data } = await api.patch(`/users/${id}/role`, { role })
      setUsers((current) => current.map((user) => (user.id === id ? data.user : user)))
      setNotice('User role updated.')
    } catch (requestError) {
      setError(requestError.response?.data?.message || 'Unable to update user role.')
      await loadUsers()
    }
  }

  async function toggleActive(user) {
    setError('')
    setNotice('')
    try {
      const { data } = await api.patch(`/users/${user.id}/status`, {
        isActive: !user.isActive,
      })
      setUsers((current) => current.map((item) => (item.id === user.id ? data.user : item)))
      setNotice(`User ${data.user.isActive ? 'activated' : 'deactivated'}.`)
    } catch (requestError) {
      setError(requestError.response?.data?.message || 'Unable to update account status.')
      await loadUsers()
    }
  }

  return (
    <div>
      <div className="mb-8">
        <p className="text-sm font-medium text-indigo-600">Administration</p>
        <h1 className="mt-1 text-3xl font-semibold tracking-tight">Users and roles</h1>
        <p className="mt-2 text-sm text-slate-600">
          Invite workspace users and manage their access.
        </p>
      </div>

      {(error || notice) && (
        <p
          className={`mb-5 rounded-lg border px-4 py-3 text-sm ${
            error
              ? 'border-red-200 bg-red-50 text-red-700'
              : 'border-emerald-200 bg-emerald-50 text-emerald-800'
          }`}
          role={error ? 'alert' : 'status'}
        >
          {error || notice}
        </p>
      )}

      <section className="mb-6 rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="mb-5 flex items-center gap-3">
          <span className="grid size-9 place-items-center rounded-lg bg-indigo-50 text-indigo-700">
            <UserPlus size={18} aria-hidden="true" />
          </span>
          <div>
            <h2 className="font-semibold">Add a user</h2>
            <p className="text-sm text-slate-500">The password is set securely at creation.</p>
          </div>
        </div>
        <form className="grid gap-4 md:grid-cols-2 xl:grid-cols-4" onSubmit={createUser}>
          <input
            aria-label="Name"
            className="rounded-lg border border-slate-300 px-3 py-2.5 text-sm"
            maxLength={100}
            minLength={2}
            onChange={(event) => setForm({ ...form, name: event.target.value })}
            placeholder="Full name"
            required
            value={form.name}
          />
          <input
            aria-label="Email"
            className="rounded-lg border border-slate-300 px-3 py-2.5 text-sm"
            onChange={(event) => setForm({ ...form, email: event.target.value })}
            placeholder="Email address"
            required
            type="email"
            value={form.email}
          />
          <input
            aria-label="Temporary password"
            className="rounded-lg border border-slate-300 px-3 py-2.5 text-sm"
            minLength={12}
            onChange={(event) => setForm({ ...form, password: event.target.value })}
            placeholder="Temporary password (12+ characters)"
            required
            type="password"
            value={form.password}
          />
          <div className="flex gap-2">
            <select
              aria-label="New user role"
              className="min-w-0 flex-1 rounded-lg border border-slate-300 px-3 py-2.5 text-sm"
              onChange={(event) => setForm({ ...form, role: event.target.value })}
              value={form.role}
            >
              {roles.map((role) => (
                <option key={role} value={role}>
                  {role.replace('_', ' ')}
                </option>
              ))}
            </select>
            <button
              className="rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-medium text-white hover:bg-indigo-700 disabled:opacity-60"
              disabled={saving}
              type="submit"
            >
              {saving ? 'Adding…' : 'Add'}
            </button>
          </div>
        </form>
      </section>

      <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
        <div className="border-b border-slate-200 px-5 py-4">
          <h2 className="font-semibold">Workspace users</h2>
        </div>
        {loading ? (
          <p className="p-6 text-sm text-slate-600">Loading users…</p>
        ) : users.length === 0 ? (
          <p className="p-6 text-sm text-slate-600">No users found.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] text-left text-sm">
              <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="px-5 py-3 font-medium">Name / email</th>
                  <th className="px-5 py-3 font-medium">Role</th>
                  <th className="px-5 py-3 font-medium">Status</th>
                  <th className="px-5 py-3 font-medium">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {users.map((user) => (
                  <tr key={user.id}>
                    <td className="px-5 py-4">
                      {editingUserId === user.id ? (
                        <div className="space-y-2">
                          <input
                            aria-label={`Name for ${user.email}`}
                            className="w-full rounded-md border border-slate-300 px-2 py-1.5"
                            maxLength={100}
                            minLength={2}
                            onChange={(event) =>
                              setEditForm((current) => ({ ...current, name: event.target.value }))
                            }
                            value={editForm.name}
                          />
                          <input
                            aria-label={`Email for ${user.email}`}
                            className="w-full rounded-md border border-slate-300 px-2 py-1.5"
                            onChange={(event) =>
                              setEditForm((current) => ({ ...current, email: event.target.value }))
                            }
                            type="email"
                            value={editForm.email}
                          />
                        </div>
                      ) : (
                        <>
                          <p className="font-medium text-slate-900">{user.name}</p>
                          <p className="mt-1 text-slate-500">{user.email}</p>
                        </>
                      )}
                    </td>
                    <td className="px-5 py-4">
                      <select
                        aria-label={`Role for ${user.email}`}
                        className="rounded-md border border-slate-300 bg-white px-2 py-1.5 capitalize"
                        onChange={(event) => updateRole(user.id, event.target.value)}
                        disabled={user.id === currentUser.id}
                        value={user.role}
                      >
                        {roles.map((role) => (
                          <option key={role} value={role}>
                            {role.replace('_', ' ')}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td className="px-5 py-4">
                      <span
                        className={`rounded-full px-2.5 py-1 text-xs font-medium ${
                          user.isActive
                            ? 'bg-emerald-50 text-emerald-700'
                            : 'bg-slate-100 text-slate-600'
                        }`}
                      >
                        {user.isActive ? 'Active' : 'Inactive'}
                      </span>
                    </td>
                    <td className="px-5 py-4">
                      <div className="flex items-center gap-3">
                        {editingUserId === user.id ? (
                          <>
                            <button
                              className="font-medium text-indigo-700 hover:text-indigo-900"
                              onClick={() => saveUserDetails(user.id)}
                              type="button"
                            >
                              Save
                            </button>
                            <button
                              className="text-slate-500 hover:text-slate-800"
                              onClick={() => setEditingUserId(null)}
                              type="button"
                            >
                              Cancel
                            </button>
                          </>
                        ) : (
                          <button
                            className="font-medium text-indigo-700 hover:text-indigo-900"
                            onClick={() => {
                              setEditForm({ name: user.name, email: user.email })
                              setEditingUserId(user.id)
                            }}
                            type="button"
                          >
                            Edit
                          </button>
                        )}
                        <button
                          className="font-medium text-indigo-700 hover:text-indigo-900"
                          onClick={() => toggleActive(user)}
                          type="button"
                        >
                          {user.isActive ? 'Deactivate' : 'Activate'}
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {pagination && pagination.pages > 1 && (
          <div className="flex items-center justify-between border-t border-slate-200 px-5 py-3 text-sm">
            <span className="text-slate-500">
              Page {pagination.page} of {pagination.pages}
            </span>
            <div className="flex gap-2">
              <button
                className="rounded-md border border-slate-300 px-3 py-1.5 disabled:opacity-50"
                disabled={page <= 1}
                onClick={() => setPage((current) => current - 1)}
                type="button"
              >
                Previous
              </button>
              <button
                className="rounded-md border border-slate-300 px-3 py-1.5 disabled:opacity-50"
                disabled={page >= pagination.pages}
                onClick={() => setPage((current) => current + 1)}
                type="button"
              >
                Next
              </button>
            </div>
          </div>
        )}
      </section>
    </div>
  )
}

export default UserManagementPage
