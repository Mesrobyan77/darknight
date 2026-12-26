import { Suspense, useEffect } from 'react'
import { Navigate, Route, Routes, useLocation } from 'react-router-dom'

import Header from './components/layout/Header'
import Footer from './components/layout/Footer'
import BottomNav from './components/layout/BottomNav'
import { LoadingState, Toaster } from './components/ui/Feedback'
import ConfirmHost from './components/ui/ConfirmHost'
import PageGuard from './components/ui/PageGuard'
import { useAuthStore } from './store/auth'
import { useI18n } from './lib/i18n'
import { page } from './lib/page'

/* Route-level code splitting: the studio and the admin never load on the storefront. */
const Home = page(() => import('./pages/Home'))
const Shop = page(() => import('./pages/Shop'))
const ProductDetail = page(() => import('./pages/ProductDetail'))
const Collections = page(() => import('./pages/Collections'))
const Story = page(() => import('./pages/Story'))
const Studio = page(() => import('./pages/Studio'))
const Cart = page(() => import('./pages/Cart'))
const Checkout = page(() => import('./pages/Checkout'))
const OrderComplete = page(() => import('./pages/OrderComplete'))
const Track = page(() => import('./pages/Track'))
const Login = page(() => import('./pages/Login'))
const Register = page(() => import('./pages/Register'))
const NotFound = page(() => import('./pages/NotFound'))

const AccountLayout = page(() => import('./pages/account/AccountLayout'))
const AccountOverview = page(() => import('./pages/account/Overview'))
const AccountOrders = page(() => import('./pages/account/Orders'))
const AccountOrderDetail = page(() => import('./pages/account/OrderDetail'))
const AccountDesigns = page(() => import('./pages/account/Designs'))
const AccountProfile = page(() => import('./pages/account/Profile'))

const AdminLogin = page(() => import('./pages/admin/AdminLogin'))
const AdminLayout = page(() => import('./pages/admin/AdminLayout'))
const AdminOverview = page(() => import('./pages/admin/Overview'))
const AdminOrders = page(() => import('./pages/admin/Orders'))
const AdminOrderDetail = page(() => import('./pages/admin/OrderDetail'))
const AdminProducts = page(() => import('./pages/admin/Products'))
const AdminProductEdit = page(() => import('./pages/admin/ProductEdit'))
const AdminCategories = page(() => import('./pages/admin/Categories'))
const AdminInventory = page(() => import('./pages/admin/Inventory'))
const AdminProduction = page(() => import('./pages/admin/Production'))
const AdminProductionDetail = page(() => import('./pages/admin/ProductionDetail'))
const AdminDesigns = page(() => import('./pages/admin/Designs'))
const AdminCustomers = page(() => import('./pages/admin/Customers'))
const AdminAnalytics = page(() => import('./pages/admin/Analytics'))
const ContentPage = page(() => import('./pages/ContentPage'))
const AdminSettings = page(() => import('./pages/admin/Settings'))
const AdminContent = page(() => import('./pages/admin/Content'))
const AdminUsers = page(() => import('./pages/admin/Users'))

/**
 * Sends the viewport to the top on navigation.
 *
 * A hash is honoured instead, so in-page anchors keep working; the element is resolved
 * after paint because a lazily loaded route may not have rendered it yet.
 */
function ScrollReset() {
  const { pathname, hash } = useLocation()

  useEffect(() => {
    if (hash) {
      const target = document.querySelector(hash)
      if (target) {
        target.scrollIntoView({ behavior: 'instant' as ScrollBehavior, block: 'start' })
        return
      }
      // The section may belong to a chunk that has not mounted yet.
      const timer = window.setTimeout(() => {
        document.querySelector(hash)?.scrollIntoView({ behavior: 'instant' as ScrollBehavior, block: 'start' })
      }, 120)
      return () => window.clearTimeout(timer)
    }
    window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior })
  }, [pathname, hash])

  return null
}

function RequireAuth({ children }: { children: React.ReactNode }) {
  const { user, loading } = useAuthStore()
  const location = useLocation()

  if (loading) return <LoadingState />
  if (!user) return <Navigate to="/login" state={{ from: location.pathname }} replace />
  return <>{children}</>
}

/**
 * Staff gate for the admin area.
 *
 * This is user experience, not security: every admin API route independently checks
 * authentication, role and permission on the server. Reaching /admin without rights shows
 * nothing useful because the data never arrives.
 */
function RequireStaff({ children }: { children: React.ReactNode }) {
  const { user, loading } = useAuthStore()

  if (loading) return <LoadingState />
  if (!user) return <Navigate to="/admin/login" replace />
  if (user.role !== 'ADMIN' && user.role !== 'MANAGER') return <Navigate to="/" replace />
  return <>{children}</>
}

/** The storefront chrome. The studio and admin deliberately render without it. */
function Storefront({ children }: { children: React.ReactNode }) {
  return (
    <>
      <Header />
      <main id="main">{children}</main>
      <Footer />
      <BottomNav />
    </>
  )
}

export default function App() {
  const { isHy } = useI18n()

  return (
    <>
      <a className="skip-link" href="#main">
        {isHy ? 'Անցնել բովանդակությանը' : 'Skip to content'}
      </a>
      <ScrollReset />

      <PageGuard>
      <Suspense fallback={<LoadingState />}>
        <Routes>
          {/* Storefront */}
          <Route path="/" element={<Storefront><Home /></Storefront>} />
          <Route path="/shop" element={<Storefront><Shop /></Storefront>} />
          <Route path="/shop/:category" element={<Storefront><Shop /></Storefront>} />
          <Route path="/product/:slug" element={<Storefront><ProductDetail /></Storefront>} />
          <Route path="/collections" element={<Storefront><Collections /></Storefront>} />
          <Route path="/p/:slug" element={<Storefront><ContentPage /></Storefront>} />
          <Route path="/story" element={<Storefront><Story /></Storefront>} />
          <Route path="/cart" element={<Storefront><Cart /></Storefront>} />
          <Route path="/checkout" element={<Storefront><Checkout /></Storefront>} />
          <Route path="/checkout/complete" element={<Storefront><OrderComplete /></Storefront>} />
          <Route path="/track" element={<Storefront><Track /></Storefront>} />
          <Route path="/track/:token" element={<Storefront><Track /></Storefront>} />
          <Route path="/login" element={<Storefront><Login /></Storefront>} />
          <Route path="/register" element={<Storefront><Register /></Storefront>} />

          {/* Studio: full-viewport, no storefront chrome */}
          <Route path="/studio" element={<Studio />} />
          <Route path="/studio/:productSlug" element={<Studio />} />
          <Route path="/studio/design/:designId" element={<Studio />} />

          {/* Account */}
          <Route
            path="/account"
            element={
              <RequireAuth>
                <Storefront>
                  <AccountLayout />
                </Storefront>
              </RequireAuth>
            }
          >
            <Route index element={<AccountOverview />} />
            <Route path="orders" element={<AccountOrders />} />
            <Route path="orders/:id" element={<AccountOrderDetail />} />
            <Route path="designs" element={<AccountDesigns />} />
            <Route path="profile" element={<AccountProfile />} />
          </Route>

          {/* Admin */}
          <Route path="/admin/login" element={<AdminLogin />} />
          <Route
            path="/admin"
            element={
              <RequireStaff>
                <AdminLayout />
              </RequireStaff>
            }
          >
            <Route index element={<AdminOverview />} />
            <Route path="orders" element={<AdminOrders />} />
            <Route path="orders/:id" element={<AdminOrderDetail />} />
            <Route path="products" element={<AdminProducts />} />
            <Route path="products/new" element={<AdminProductEdit />} />
            <Route path="products/:id" element={<AdminProductEdit />} />
            <Route path="categories" element={<AdminCategories />} />
            <Route path="inventory" element={<AdminInventory />} />
            <Route path="production" element={<AdminProduction />} />
            <Route path="production/:id" element={<AdminProductionDetail />} />
            <Route path="designs" element={<AdminDesigns />} />
            <Route path="customers" element={<AdminCustomers />} />
            <Route path="analytics" element={<AdminAnalytics />} />
            <Route path="settings" element={<AdminSettings />} />
            <Route path="content" element={<AdminContent />} />
            <Route path="users" element={<AdminUsers />} />
          </Route>

          <Route path="*" element={<Storefront><NotFound /></Storefront>} />
        </Routes>
      </Suspense>
      </PageGuard>

      <Toaster />
      <ConfirmHost />
    </>
  )
}
