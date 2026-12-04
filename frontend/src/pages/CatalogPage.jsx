import { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { SlidersHorizontal, ChevronLeft, ChevronRight, X } from 'lucide-react';
import { api, apiError } from '../api';
import ProductCard from '../components/ProductCard';
import { useLanguage } from '../context/LanguageContext';
import useRefetchOnVisible from '../hooks/useRefetchOnVisible';

const FILTER_KEYS = ['search', 'brandId', 'modelId', 'categoryId', 'new', 'bestSeller', 'page'];

export default function CatalogPage() {
  const [params, setParams] = useSearchParams();
  const { t, isArabic } = useLanguage();
  const [data, setData] = useState({ items: [], total: 0, page: 1, limit: 12 });
  const [brands, setBrands] = useState([]);
  const [categories, setCategories] = useState([]);
  const [models, setModels] = useState([]);
  const [term, setTerm] = useState(params.get('search') || '');
  const [error, setError] = useState('');
  const [reloadTick, setReloadTick] = useState(0);

  const page = Math.max(1, Number.parseInt(params.get('page'), 10) || 1);
  const searchTerm = params.get('search') || '';
  const brandId = params.get('brandId') || '';
  const modelId = params.get('modelId') || '';
  const categoryId = params.get('categoryId') || '';
  // Synchronisé avec les liens « Tout voir » de l'accueil (/catalog?new=1 et /catalog?bestSeller=1).
  const activeHighlight = params.get('bestSeller') === '1' ? 'bestSeller' : params.get('new') === '1' ? 'new' : '';
  const hasFilters = Boolean(searchTerm || brandId || modelId || categoryId || activeHighlight);
  const catalogHomeHref = params.get('lang') ? `/catalog?lang=${encodeURIComponent(params.get('lang'))}` : '/catalog';

  const loadTaxonomies = () => Promise.all([
    api.get('/public/brands'),
    api.get('/public/categories'),
    api.get('/public/models')
  ]).then(([b, c, m]) => {
    setBrands(b.data);
    setCategories(c.data);
    setModels(m.data);
  }).catch(() => {});

  useEffect(() => { setTerm(searchTerm); }, [searchTerm]);
  useEffect(() => { loadTaxonomies(); }, []);

  useEffect(() => {
    const query = new URLSearchParams();
    for (const key of FILTER_KEYS) {
      const value = params.get(key);
      if (value) query.set(key, value);
    }
    query.set('limit', '12');
    api.get(`/public/parts?${query.toString()}`)
      .then(r => {
      setData(r.data);
      setError('');
      if (r.data.pages > 0 && page > r.data.pages) {
        const next = new URLSearchParams(params);
        if (r.data.pages > 1) next.set('page', String(r.data.pages)); else next.delete('page');
        setParams(next, { replace: true });
      }
    })
      .catch(e => setError(apiError(e)));
  }, [params, reloadTick]);

  useRefetchOnVisible(() => {
    loadTaxonomies();
    setReloadTick(tick => tick + 1);
  });

  const availableModels = useMemo(
    () => brandId ? models.filter(m => String(m.brand_id) === String(brandId)) : models,
    [models, brandId]
  );
  const selectedBrand = brands.find(b => String(b.id) === String(brandId));
  const selectedModel = models.find(m => String(m.id) === String(modelId));
  const selectedCategory = categories.find(c => String(c.id) === String(categoryId));

  // Empêche une combinaison incohérente (ex. marque changée alors qu'un ancien modelId traîne dans l'URL).
  useEffect(() => {
    if (!brandId || !modelId || !models.length) return;
    const model = models.find(m => String(m.id) === String(modelId));
    if (model && String(model.brand_id) !== String(brandId)) {
      const next = new URLSearchParams(params);
      next.delete('modelId');
      next.delete('page');
      setParams(next, { replace: true });
    }
  }, [brandId, modelId, models, params, setParams]);

  const setFilter = (key, value) => {
    const next = new URLSearchParams(params);
    if (value) next.set(key, value); else next.delete(key);
    if (key !== 'page') next.delete('page');
    setParams(next);
  };
  const changeBrand = value => {
    const next = new URLSearchParams(params);
    if (value) next.set('brandId', value); else next.delete('brandId');
    next.delete('modelId');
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
  const resetFilters = () => {
    setParams(params.get('lang') ? { lang: params.get('lang') } : {});
  };
  const goToPage = nextPage => {
    setFilter('page', String(nextPage));
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };
  const search = e => { e.preventDefault(); setFilter('search', term.trim()); };

  const activeChips = [
    searchTerm && { key: 'search', label: `« ${searchTerm} »`, clear: () => setFilter('search', '') },
    selectedBrand && { key: 'brand', label: selectedBrand.name, clear: () => changeBrand('') },
    selectedModel && { key: 'model', label: selectedModel.name, clear: () => setFilter('modelId', '') },
    selectedCategory && { key: 'category', label: selectedCategory.name, clear: () => setFilter('categoryId', '') },
    activeHighlight && {
      key: 'highlight',
      label: activeHighlight === 'bestSeller' ? t('bestSellers') : t('newOnly'),
      clear: () => setHighlight('')
    }
  ].filter(Boolean);

  const title = searchTerm
    ? `${isArabic ? 'نتائج البحث عن' : 'Résultats pour'} « ${searchTerm} »`
    : activeHighlight === 'bestSeller' ? t('bestSellers')
      : activeHighlight === 'new' ? t('newProducts')
        : selectedModel ? `${selectedModel.brand_name} ${selectedModel.name}`
          : selectedBrand ? selectedBrand.name
            : selectedCategory ? selectedCategory.name : t('catalog');

  return <main className="container page-shell">
    <nav className="breadcrumbs" aria-label={isArabic ? 'مسار التنقل' : 'Fil d’Ariane'}>
      <Link to="/">{isArabic ? 'الرئيسية' : 'Accueil'}</Link>
      <span className="breadcrumb-sep"> / </span>
      <Link to={catalogHomeHref}>{t('catalog')}</Link>
      {hasFilters && title !== t('catalog') && <><span className="breadcrumb-sep"> / </span><span>{title}</span></>}
    </nav>

    <div className="page-title-row">
      <div><span className="eyebrow">DZFAST</span><h1>{title}</h1><p className="muted">{data.total} {t('results')}</p></div>
    </div>

    <div className="catalog-toolbar">
      <form className="catalog-search" onSubmit={search}>
        <input value={term} onChange={e => setTerm(e.target.value)} placeholder={t('productSearch')} aria-label={t('productSearch')}/>
        <button className="btn btn-primary" type="submit">{isArabic ? 'بحث' : 'Rechercher'}</button>
      </form>
      <div className="filter-control">
        <SlidersHorizontal size={17}/>
        <select aria-label={t('allBrands')} value={brandId} onChange={e => changeBrand(e.target.value)}>
          <option value="">{t('allBrands')}</option>
          {brands.map(b => <option key={b.id} value={b.id}>{b.name}</option>)}
        </select>
        <select aria-label={isArabic ? 'كل الطرازات' : 'Tous les modèles'} value={modelId} onChange={e => setFilter('modelId', e.target.value)}>
          <option value="">{isArabic ? 'كل الطرازات' : 'Tous les modèles'}</option>
          {availableModels.map(m => <option key={m.id} value={m.id}>{brandId ? m.name : `${m.brand_name} ${m.name}`}</option>)}
        </select>
        <select aria-label={t('allCategories')} value={categoryId} onChange={e => setFilter('categoryId', e.target.value)}>
          <option value="">{t('allCategories')}</option>
          {categories.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
        </select>
        <select aria-label={t('allProducts')} value={activeHighlight} onChange={e => setHighlight(e.target.value)}>
          <option value="">{t('allProducts')}</option>
          <option value="new">{t('newOnly')}</option>
          <option value="bestSeller">{t('bestSellers')}</option>
        </select>
        {hasFilters && (
          <button type="button" className="catalog-reset-btn" onClick={resetFilters}>
            <X size={14}/> {isArabic ? 'إعادة ضبط' : 'Réinitialiser'}
          </button>
        )}
      </div>
    </div>

    {activeChips.length > 0 && (
      <div className="catalog-active-filters" aria-live="polite">
        <span>{isArabic ? 'التصفية :' : 'Filtres actifs :'}</span>
        {activeChips.map(chip => (
          <button type="button" key={chip.key} className="catalog-filter-chip" onClick={chip.clear} title={isArabic ? 'إزالة هذا الفلتر' : 'Retirer ce filtre'}>
            {chip.label} <X size={12}/>
          </button>
        ))}
      </div>
    )}

    {error && <div className="alert error">{error}</div>}
    <div className="product-grid">{data.items.map(p => <ProductCard key={p.id} part={p} showBestBadge={activeHighlight === 'bestSeller'}/>)}</div>

    {!data.items.length && !error && (
      <div className="empty-state">
        <h3>{isArabic ? 'لا توجد منتجات تطابق بحثك.' : 'Aucun produit ne correspond à votre recherche.'}</h3>
        {hasFilters && (
          <button type="button" className="btn btn-primary" onClick={resetFilters}>
            {isArabic ? 'عرض كل المنتجات' : 'Voir tout le catalogue'}
          </button>
        )}
      </div>
    )}

    {data.pages > 1 && <div className="pagination">
      <button type="button" className="btn btn-outline" disabled={page <= 1} onClick={() => goToPage(page - 1)}><ChevronLeft size={17}/> {t('previous')}</button>
      <span>{isArabic ? 'صفحة' : 'Page'} {data.page} / {data.pages}</span>
      <button type="button" className="btn btn-outline" disabled={page >= data.pages} onClick={() => goToPage(page + 1)}>{t('next')} <ChevronRight size={17}/></button>
    </div>}
  </main>;
}
