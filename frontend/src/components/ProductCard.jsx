import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ShoppingCart, Check } from 'lucide-react';
import { imageSrc, money } from '../api';
import { useCart } from '../context/CartContext';
import { useLanguage } from '../context/LanguageContext';
export default function ProductCard({ part, showBestBadge = false }) {
  const { add } = useCart();
  const { t, isArabic } = useLanguage();
  const [added, setAdded] = useState(false);
  const isNewProduct = part.is_new === 1 || part.is_new === true || part.is_recent === 1 || part.is_recent === true;
  const handleAdd = () => { if (add(part)) { setAdded(true); window.setTimeout(() => setAdded(false), 1600); } };
  return <article className="product-card"><Link to={`/piece/${part.id}`} className="product-image">{part.image_url?<img src={imageSrc(part.image_url)} alt={part.name} loading="lazy" decoding="async"/>:<span className="image-placeholder">DZFAST</span>}{isNewProduct?<em>{t('newOnly')}</em>:null}{showBestBadge?<em className="product-badge-best" title={Number(part.units_sold)>0?`${part.units_sold} unité(s) vendue(s)`:undefined}>{isArabic?'الأكثر مبيعاً':'Top vente'}</em>:null}</Link>
    <div className="product-card-body"><div className="eyebrow">{part.brand_name || ''} {part.model_name ? `· ${part.model_name}` : ''}</div><Link className="product-name" to={`/piece/${part.id}`}>{part.name}</Link><strong className="price">{money(part.price)}</strong><div className="product-actions"><Link to={`/piece/${part.id}`} className="btn btn-outline btn-small">{t('view')}</Link><button className={`btn btn-primary btn-small ${added?'is-added':''}`} onClick={handleAdd} disabled={Number(part.stock)===0}><span className="button-icon-state">{added?<Check size={15}/>:<ShoppingCart size={15}/>}</span>{added?t('added'):t('add')}</button></div></div>
  </article>;
}
