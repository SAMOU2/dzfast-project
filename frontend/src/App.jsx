import { Navigate, Route, Routes, Outlet } from 'react-router-dom';
import { useAuth } from './context/AuthContext';
import SiteHeader from './components/SiteHeader';
import SiteFooter from './components/SiteFooter';
import SiteContentSkeleton from './components/SiteContentSkeleton';
import HomePage from './pages/HomePage';
import CatalogPage from './pages/CatalogPage';
import BrandPage from './pages/BrandPage';
import ModelPage from './pages/ModelPage';
import ProductPage from './pages/ProductPage';
import CartPage from './pages/CartPage';
import ConfirmationPage from './pages/ConfirmationPage';
import TrackPage from './pages/TrackPage';
import RequestPage from './pages/RequestPage';
import AdminLayout from './admin/AdminLayout';
import AdminLogin from './admin/AdminLogin';
import DashboardPage from './admin/DashboardPage';
import PartsPage from './admin/PartsPage';
import OrdersPage from './admin/OrdersPage';
import OrderDetailPage from './admin/OrderDetailPage';
import ManagementPage from './admin/ManagementPage';
import ModelsPage from './admin/ModelsPage';
import RequestsPage from './admin/RequestsPage';
import SettingsPage from './admin/SettingsPage';
import { useLanguage } from './context/LanguageContext';
import { hasAdminSession } from './api';

function ClientLayout() {
  const { direction } = useLanguage();
  return (
    <div dir={direction} className="site-layout">
      <SiteHeader />
      <div className="site-content-stage">
        <SiteContentSkeleton>
          <Outlet />
        </SiteContentSkeleton>
      </div>
      <SiteFooter />
    </div>
  );
}

function RequireAdmin({ children }) {
  const { admin, ready } = useAuth();
  // Avec une session en cours de vérification/rafraîchissement (access 8h + refresh 7j), on affiche déjà le vrai cadre admin.
  if (!ready) return hasAdminSession() ? children : null;
  return admin ? children : <Navigate to="/admin/login" replace />;
}

function NotFound() {
  return <main className="container page-shell empty-state"><h1>Page introuvable</h1><p>Cette page n’existe pas.</p><a className="btn btn-primary" href="/">Retour à l’accueil</a></main>;
}

export default function App() {
  return (
    <Routes>
      <Route element={<ClientLayout />}>
        <Route path="/" element={<HomePage />} />
        <Route path="/catalog" element={<CatalogPage />} />
        <Route path="/marque/:id" element={<BrandPage />} />
        <Route path="/modele/:id" element={<ModelPage />} />
        <Route path="/piece/:id" element={<ProductPage />} />
        <Route path="/panier" element={<CartPage />} />
        <Route path="/confirmation" element={<ConfirmationPage />} />
        <Route path="/suivi" element={<TrackPage />} />
        <Route path="/demande" element={<RequestPage />} />
      </Route>
      <Route path="/admin/login" element={<AdminLogin />} />
      <Route path="/admin" element={<RequireAdmin><AdminLayout /></RequireAdmin>}>
        <Route index element={<DashboardPage />} />
        <Route path="pieces" element={<PartsPage />} />
        <Route path="commandes" element={<OrdersPage />} />
        <Route path="commandes/:id" element={<OrderDetailPage />} />
        <Route path="catalogue" element={<ManagementPage />} />
        <Route path="modeles" element={<ModelsPage />} />
        <Route path="demandes" element={<RequestsPage />} />
        <Route path="reglages" element={<SettingsPage />} />
      </Route>
      <Route path="*" element={<NotFound />} />
    </Routes>
  );
}
