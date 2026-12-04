import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, SearchCheck, ShieldCheck, Truck } from 'lucide-react';
import { api, apiError, imageSrc } from '../api';
import ProductCard from '../components/ProductCard';
import CategoryIcon from '../components/CategoryIcon';
import BrandMarquee from '../components/BrandMarquee';
import { useLanguage } from '../context/LanguageContext';
import useRefetchOnVisible from '../hooks/useRefetchOnVisible';

const categoryArabic = { Afficheur: 'الشاشة', Batterie: 'البطارية', Caméra: 'الكاميرا', 'Tiroir SIM': 'درج الشريحة' };

function PromoBanner({ banner }) {
  const raw = String(banner.link_url || '').trim();
  const content = <>{banner.image_url && <img src={imageSrc(banner.image_url)} alt={banner.title} loading="lazy" />}<span>{banner.title}</span></>;
  if (/^https:\/\/[^\s<>"']+$/i.test(raw)) {
    return <a href={raw} target="_blank" rel="noopener noreferrer" className="promo-banner">{content}</a>;
  }
  const to = raw.startsWith('/') && !raw.startsWith('//') && !raw.startsWith('/\\') ? raw : '/catalog';
  return <Link to={to} className="promo-banner">{content}</Link>;
}

export default function HomePage(){
 const [brands,setBrands]=useState([]);const [categories,setCategories]=useState([]);const [parts,setParts]=useState([]);const [bestSellers,setBestSellers]=useState([]);const [banners,setBanners]=useState([]);const [error,setError]=useState('');
 const { t, isArabic, direction } = useLanguage();
 const loadHome = useCallback(()=>{
   return Promise.all([
     api.get('/public/brands'), api.get('/public/categories'),
     api.get('/public/parts?new=1&limit=4'), api.get('/public/parts?bestSeller=1&limit=4'), api.get('/public/banners')
   ]).then(([b,c,p,bs,ba])=>{setBrands(b.data);setCategories(c.data);setParts(p.data.items);setBestSellers(bs.data.items);setBanners(ba.data);setError('');}).catch(e=>setError(apiError(e)));
 },[]);
 useEffect(()=>{loadHome();},[loadHome]);
 // Retour sur l'onglet boutique après un ajout/modif dans l'admin : resynchronisation sans F5.
 useRefetchOnVisible(loadHome);
 return <main dir={direction}>
  <section className="hero-section"><div className="container hero-grid"><div className="hero-copy"><span className="eyebrow">{t('heroEyebrow')}</span><h1>{t('heroTitle')}</h1><p>{t('heroText')}</p><div className="hero-actions"><Link className="btn btn-primary" to="/catalog">{t('discover')} <ArrowRight size={17}/></Link></div></div><div className="hero-art"><div className="hero-orbit orbit-one"/><div className="hero-orbit orbit-two"/><div className="phone-visual"><span/><i/><b>DZ</b></div><div className="hero-tag"><ShieldCheck size={17}/> {isArabic?'قطع مختارة بعناية':'Pièces sélectionnées'}</div></div></div></section>
  <section className="trust-strip"><div className="container trust-grid"><div><Truck/><span>{isArabic?'التوصيل حسب الولاية':'Livraison selon votre wilaya'}</span></div><div><ShieldCheck/><span>{isArabic?'الطلب بدون حساب':'Commande sans compte'}</span></div><div><SearchCheck/><span>{t('tracking')}</span></div></div></section>
  <section className="section container"><div className="section-heading"><div><span className="eyebrow">{isArabic?'استكشف':'Explorer'}</span><h2>{t('categories')}</h2></div><Link className="text-link" to="/catalog">{t('viewAll')} <ArrowRight size={16}/></Link></div><div className="category-grid">{categories.map(c=><Link className="category-tile" key={c.id} to={`/catalog?categoryId=${c.id}`}><span className="category-symbol"><CategoryIcon category={c} size={22} /></span><b>{isArabic?(categoryArabic[c.name]||c.name):c.name}</b><ArrowRight size={16}/></Link>)}</div></section>
  <section className="section section-soft brand-marquee-section"><div className="container"><div className="section-heading"><div><span className="eyebrow">{isArabic?'علاماتنا التجارية':'Nos marques'}</span><h2>{t('brands')}</h2></div></div></div><BrandMarquee brands={brands}/></section>
  {banners.length>0&&<section className="container banner-row" aria-label={isArabic?'العروض':'Promotions'}>{banners.map(b=><PromoBanner key={b.id} banner={b}/>)}</section>}
  <section className="section container"><div className="section-heading"><div><span className="eyebrow">DZFAST</span><h2>{t('newProducts')}</h2></div><Link className="text-link" to="/catalog?new=1">{t('viewAll')} <ArrowRight size={16}/></Link></div>{error&&<div className="alert error">{error}</div>}<div className="product-grid">{parts.map(p=><ProductCard key={p.id} part={p}/>)}</div>{!parts.length&&!error&&<p className="empty-state">{t('noProducts')}</p>}</section>
  <section className="section section-soft"><div className="container"><div className="section-heading"><div><span className="eyebrow">{isArabic?'اختيارات الزبائن':'Sélection des clients'}</span><h2>{t('bestSellers')}</h2></div><Link className="text-link" to="/catalog?bestSeller=1">{t('viewAll')} <ArrowRight size={16}/></Link></div>{bestSellers.length?<div className="product-grid">{bestSellers.map(p=><ProductCard key={p.id} part={p} showBestBadge/>)}</div>:<p className="empty-state">{isArabic?'ستظهر هنا تلقائيًا القطع المباعة (باستثناء الطلبات الملغاة) أو المحددة كأفضل مبيعات بمجرد تسجيل أول طلب.':'Les pièces vendues (hors commandes annulées) ou marquées « Meilleure vente » apparaîtront ici automatiquement dès la première commande.'}</p>}</div></section>
  <section className="section container request-cta"><div><span className="eyebrow">{isArabic?'خدمة العملاء':'Service client'}</span><h2>{t('requestMissing')}</h2><p>{t('requestText')}</p></div><Link className="btn btn-primary" to="/demande">{t('sendRequest')} <ArrowRight size={17}/></Link></section>
 </main>;
}
