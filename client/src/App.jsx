import { Navigate, Route, Routes } from 'react-router-dom'
import { useAuth } from './auth/AuthContext.jsx'
import ProtectedRoute from './auth/ProtectedRoute.jsx'
import AppLayout from './app/AppLayout.jsx'
import FeaturePlaceholder from './app/FeaturePlaceholder.jsx'
import DashboardPage from './features/dashboard/DashboardPage.jsx'
import LoginPage from './features/auth/LoginPage.jsx'
import UserManagementPage from './features/users/UserManagementPage.jsx'
import VendorsPage from './features/vendors/VendorsPage.jsx'
import VendorDetailsPage from './features/vendors/VendorDetailsPage.jsx'
import PurchaseOrdersPage from './features/purchaseOrders/PurchaseOrdersPage.jsx'
import PurchaseOrderDetailsPage from './features/purchaseOrders/PurchaseOrderDetailsPage.jsx'

function App() {
  const { user } = useAuth()

  return (
    <Routes>
      <Route
        path="/login"
        element={user ? <Navigate to="/" replace /> : <LoginPage />}
      />
      <Route
        element={
          <ProtectedRoute>
            <AppLayout />
          </ProtectedRoute>
        }
      >
        <Route index element={<DashboardPage />} />
        <Route path="vendors" element={<VendorsPage />} />
        <Route path="vendors/:id" element={<VendorDetailsPage />} />
        <Route path="purchase-orders" element={<PurchaseOrdersPage />} />
        <Route path="purchase-orders/:id" element={<PurchaseOrderDetailsPage />} />
        <Route
          path="invoices"
          element={<FeaturePlaceholder title="Invoices" />}
        />
        <Route
          path="performance"
          element={<FeaturePlaceholder title="Vendor performance" />}
        />
        <Route
          path="users"
          element={
            <ProtectedRoute roles={['admin']}>
              <UserManagementPage />
            </ProtectedRoute>
          }
        />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
  )
}

export default App
