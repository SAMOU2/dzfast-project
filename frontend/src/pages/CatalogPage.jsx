import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { SlidersHorizontal, ChevronLeft, ChevronRight } from 'lucide-react';
import { api, apiError } from '../api';
import ProductCard from '../components/ProductCard';
import { useLanguage } from '../context/LanguageContext';
import useRefetchOnVisible from '../hooks/useRefetchOnVisible';

export default function CatalogPage() {
  const [params, setParams] = useSearchParams();
  const { t, isArabic } = useLanguage();
  const [data, setData] = useState({ items: [], total: 0, page: 1, limit: 12 });
  const [brands, setBrands] = useState([]);
  const [categories, setCategories] = useState([]);
  const [term, setTerm] = useState(params.get('search') || '');
  const [error, setError] = useState('');
  const [reloadTick, setReloadTick] = useState(0);
  const page = Number(params.get('page') || 1);
  const searchTerm = params.get('search') || '';
  // Synchronisé avec les liens « Tout voir » de l'accueil (/catalog?new=1 et /catalog?bestSeller=1).
  const activeHighlight = params.get('bestSeller') === '1' ? 'bestSeller' : params.get('new') === '1' ? 'new' : '';

  useEffect(() => { setTerm(searchTerm); }, [searchTerm]);
  useEffect(() => { api.get('/public/brands').then(r => setBrands(r.data)); api.get('/public/categories').then(r => setCategories(r.data)); }, []);
  useEffect(() => {
    const query = new URLSearchParams(params);
    query.set('limit', '12');
    api.get(`/public/parts?${query.toString()}`).then(r => { setData(r.data); setError(''); }).catch(e => setError(apiError(e)));
  }, [params, reloadTick]);
  useRefetchOnVisible(() => setReloadTick(tick => tick + 1));

  const setFilter = (key, value) => {
    const next = new URLSearchParams(params);
    if (value) next.set(key, value); else next.delete(key);
    next.delete('page');
    setParams(next);
  };
  const setHighlight = value => {
    const next = new URLSearchParams(params);
    next.delete('new');
    next.delete('bestSeller');
    next.delete('page');
    if (value) next.set(value, '1');
    setParams(next);
  };
  const search = e => { e.preventDefault(); setFilter('search', term.trim()); };
  const title = searchTerm
    ? `${isArabic ? 'نتائج البحث عن' : 'Résultats pour'} « ${searchTerm} »`
    : activeHighlight === 'bestSeller' ? t('bestSellers')
      : activeHighlight === 'new' ? t('newProducts') : t('catalog');

  return <main className="container page-shell">
    <div className="breadcrumbs">{isArabic ? 'الرئيسية / المنتجات' : 'Accueil / Catalogue'}</div>
    <div className="page-title-row"><div><span className="eyebrow">DZFAST</span><h1>{title}</h1><p className="muted">{data.total} {t('results')}</p></div></div>
    <div className="catalog-toolbar">
      <form className="catalog-search" onSubmit={search}><input value={term} onChange={e => setTerm(e.target.value)} placeholder={t('productSearch')} aria-label={t('productSearch')}/><button className="btn btn-primary">{isArabic ? 'بحث' : 'Rechercher'}</button></form>
      <div className="filter-control">
        <SlidersHorizontal size={17}/>
        <select aria-label={t('allBrands')} value={params.get('brandId') || ''} onChange={e => setFilter('brandId', e.target.value)}><option value="">{t('allBrands')}</option>{brands.map(b => <option key={b.id} value={b.id}>{b.name}</option>)}</select>
        <select aria-label={t('allCategories')} value={params.get('categoryId') || ''} onChange={e => setFilter('categoryId', e.target.value)}><option value="">{t('allCategories')}</option>{categories.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}</select>
        <select aria-label={t('allProducts')} value={activeHighlight} onChange={e => setHighlight(e.target.value)}>
          <option value="">{t('allProducts')}</option>
          <option value="new">{t('newOnly')}</option>
          <option value="bestSeller">{t('bestSellers')}</option>
        </select>
      </div>
    </div>
    {error && <div className="alert error">{error}</div>}
    <div className="product-grid">{data.items.map(p => <ProductCard key={p.id} part={p} showBestBadge={activeHighlight === 'bestSeller'}/>)}</div>
    {!data.items.length && !error && <div className="empty-state">{isArabic ? 'لا توجد منتجات تطابق بحثك.' : 'Aucun produit ne correspond à votre recherche.'}</div>}
    {data.pages > 1 && <div className="pagination">
      <button className="btn btn-outline" disabled={page <= 1} onClick={() => setFilter('page', String(page - 1))}><ChevronLeft size={17}/> {t('previous')}</button>
      <span>{isArabic ? 'صفحة' : 'Page'} {data.page} / {data.pages}</span>
      <button className="btn btn-outline" disabled={page >= data.pages} onClick={() => setFilter('page', String(page + 1))}>{t('next')} <ChevronRight size={17}/></button>
    </div>}
  </main>;
}
