import { useLayoutEffect, useRef } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  LayoutDashboard, Boxes, ClipboardList, Tags, Smartphone,
  MessageSquare, Settings, LogOut, Store
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import AdminContentSkeleton from '../components/AdminContentSkeleton';

const groups = [
  {
    label: 'Principal',
    links: [['/admin', 'Tableau de bord', LayoutDashboard]]
  },
  {
    label: 'Catalogue',
    links: [
      ['/admin/pieces', 'Pièces', Boxes],
      ['/admin/catalogue', 'Marques & catégories', Tags],
      ['/admin/modeles', 'Téléphones', Smartphone]
    ]
  },
  {
    label: 'Activité',
    links: [
      ['/admin/commandes', 'Commandes', ClipboardList],
      ['/admin/demandes', 'Demandes clients', MessageSquare]
    ]
  },
  {
    label: 'Système',
    links: [['/admin/reglages', 'Réglages', Settings]]
  }
];

export default function AdminLayout() {
  const { admin, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const isDashboard = location.pathname === '/admin' || location.pathname === '/admin/';
  const mainRef = useRef(null);

  // Sur desktop, .admin-main possède son propre scroll indépendant de la sidebar : chaque onglet repart en haut.
  useLayoutEffect(() => {
    if (mainRef.current) mainRef.current.scrollTop = 0;
  }, [location.pathname]);

  return (
    <div className="admin-shell admin-shell-sidebar-style">
      <aside className="admin-sidebar admin-sidebar-youtube">
        <div className="admin-logo admin-logo-youtube">
          <span>DZFAST</span>
          <small>ADMINISTRATION</small>
        </div>
        <nav className="admin-nav-groups" aria-label="Navigation administration">
          {groups.map((group) => (
            <section className="admin-nav-group" key={group.label}>
              <div className="admin-nav-group-label">{group.label}</div>
              {group.links.map(([to, label, Icon]) => (
                <NavLink key={to} end={to === '/admin'} to={to}>
                  <Icon size={18} strokeWidth={1.9} />
                  <span>{label}</span>
                </NavLink>
              ))}
            </section>
          ))}
        </nav>
        <div className="admin-sidebar-bottom admin-sidebar-bottom-youtube">
          <div className="admin-user">
            <span>{admin?.name?.slice(0, 1) || 'A'}</span>
            <div>
              <b>{admin?.name}</b>
              <small>{admin?.role === 'superadmin' ? 'Superadmin' : 'Administrateur'}</small>
            </div>
          </div>
          <button onClick={() => { logout(); navigate('/admin/login'); }}>
            <LogOut size={17} /> Déconnexion
          </button>
          <a href="/" target="_blank" rel="noreferrer">
            <Store size={17} /> Voir le site
          </a>
        </div>
      </aside>
      <div ref={mainRef} className={`admin-main${isDashboard ? ' admin-dashboard-mode' : ''}`}>
        <header className="admin-topbar">
          <div><b>{isDashboard ? 'Tableau de bord' : 'Espace administration'}</b><span>{isDashboard ? 'Vue d’ensemble de votre boutique' : 'Gestion de DZFAST'}</span></div>
          <span className="admin-top-user">{admin?.email}</span>
        </header>
        <main className="admin-content admin-content-stage">
          <AdminContentSkeleton>
            <Outlet />
          </AdminContentSkeleton>
        </main>
      </div>
    </div>
  );
}
