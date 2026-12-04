import { Link, NavLink, useNavigate } from 'react-router-dom';
import { Search, ShoppingBag, PackageSearch, Languages } from 'lucide-react';
import { useCart } from '../context/CartContext';
import { useLanguage } from '../context/LanguageContext';
import { useState } from 'react';
export default function SiteHeader() {
  const { count, notice } = useCart();
  const { t, toggleLanguage, direction } = useLanguage();
  const [term, setTerm] = useState('');
  const navigate = useNavigate();
  const search = (e) => { e.preventDefault(); navigate(`/catalog?search=${encodeURIComponent(term)}`); };
  return <>
    <header className="site-header"><div className="container header-inner">
      <Link to="/" className="brand-logo">DZFAST</Link>
      <form className="header-search" onSubmit={search}><Search size={18}/><input value={term} onChange={e=>setTerm(e.target.value)} placeholder={t('search')} aria-label={t('search')}/><button aria-label={t('search')}><Search size={18}/></button></form>
      <nav className="site-nav" aria-label="Navigation principale"><NavLink to="/catalog">{t('catalog')}</NavLink><NavLink to="/suivi"><PackageSearch size={17}/> {t('tracking')}</NavLink><NavLink to="/panier" className="cart-link"><ShoppingBag size={18}/> {t('cart')} <span>{count}</span></NavLink><button type="button" className="language-switch header-language" onClick={toggleLanguage} aria-label="Changer de langue"><Languages size={16}/> {t('language')}</button></nav>
    </div></header>
    <div className="cart-live-region" role="status" aria-live="polite" aria-atomic="true">{notice}</div>
  </>;
}
