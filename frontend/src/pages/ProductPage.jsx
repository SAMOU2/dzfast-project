import { useEffect,useState } from 'react';
import { Link,useNavigate,useParams } from 'react-router-dom';
import { ShoppingCart,Minus,Plus,Share2,Check } from 'lucide-react';
import { api,apiError,money,imageSrc } from '../api';
import { useCart } from '../context/CartContext';
import { useLanguage } from '../context/LanguageContext';
import CheckoutForm from '../components/CheckoutForm';
import ProductMediaViewer from '../components/ProductMediaViewer';
import RotationDemo from '../components/RotationDemo';

function setMeta(name, content, property=false) {
  const selector = property ? `meta[property="${name}"]` : `meta[name="${name}"]`;
  let element = document.head.querySelector(selector);
  if (!element) { element=document.createElement('meta'); if(property) element.setAttribute('property',name); else element.setAttribute('name',name); document.head.appendChild(element); }
  element.setAttribute('content',content || '');
}

export default function ProductPage(){
 const {id}=useParams();const [part,setPart]=useState(null);const [qty,setQty]=useState(1);const [error,setError]=useState('');const [showCheckout,setShowCheckout]=useState(false);const [added,setAdded]=useState(false);const [shareMessage,setShareMessage]=useState('');
 const {add}=useCart();const navigate=useNavigate();const {t,isArabic}=useLanguage();
 useEffect(()=>{let active=true;setPart(null);setError('');api.get(`/public/parts/${id}`).then(r=>{if(active)setPart(r.data);}).catch(e=>{if(active)setError(apiError(e));});return()=>{active=false;};},[id]);
 useEffect(()=>{
   if(!part)return;
   const title=`${part.name} | DZFAST`;
   const description=(part.description || `${part.name} compatible ${part.model_name || ''} — ${money(part.price)}.`).slice(0,300);
   const image=part.images?.[0]?.image_url || part.image_url || '';
   document.title=title;
   setMeta('description',description);setMeta('og:type','product',true);setMeta('og:title',title,true);setMeta('og:description',description,true);setMeta('og:url',window.location.href,true);setMeta('og:image',image ? imageSrc(image) : '',true);setMeta('twitter:card','summary_large_image');setMeta('twitter:title',title);setMeta('twitter:description',description);setMeta('twitter:image',image ? imageSrc(image) : '');
   let canonical=document.querySelector('link[rel="canonical"]');if(!canonical){canonical=document.createElement('link');canonical.rel='canonical';document.head.appendChild(canonical);}canonical.href=window.location.href;
   return()=>{document.title='DZFAST - Pièces détachées pour téléphones';setMeta('og:type','website',true);};
 },[part]);
 if(error)return <main className="container page-shell"><div className="alert error">{error}</div></main>;
 if(!part)return <main className="container page-shell"><div className="product-detail-skeleton"><div className="skeleton-block skeleton-media"/><div className="skeleton-copy"><span/><span/><span/><span/></div></div></main>;
 const checkoutItem={id:part.id,name:part.name,price:Number(part.price),stock:Number(part.stock),quantity:qty};
 const handleAdd=()=>{if(add(part,qty)){setAdded(true);window.setTimeout(()=>setAdded(false),1800);}};
 const share=async()=>{
   const url=`${(import.meta.env.VITE_API_URL || 'http://localhost:5000/api').replace(/\/$/,'')}/public/share/parts/${part.id}`;
   try{if(navigator.share)await navigator.share({title:part.name,text:part.description||part.name,url});else{await navigator.clipboard.writeText(url);setShareMessage(isArabic?'تم نسخ رابط المشاركة':'Lien de partage copié.');}}
   catch(error){if(error?.name!=='AbortError')setShareMessage(isArabic?'تعذر المشاركة':'Impossible de partager ce lien.');}
 };
 return <main className="container page-shell"><div className="breadcrumbs"><Link to="/">{isArabic?'الرئيسية':'Accueil'}</Link> / <Link to={`/marque/${part.brand_id}`}>{part.brand_name}</Link> / {part.model_name} / {part.name}</div>
  <div className="product-detail"><div className="product-media-column"><ProductMediaViewer part={part}/><RotationDemo/></div><div className="detail-info"><span className="eyebrow">{part.brand_name} · {part.model_name} · {part.category_name}</span><h1>{part.name}</h1><div className="detail-price">{money(part.price)}</div><p>{part.description||(isArabic?'قطعة غيار متوفرة للطلب.':'Pièce détachée disponible à la commande.')}</p><div className="stock-line"><span className={part.stock>0?'stock-dot':'stock-dot out'}/>{part.stock>0?`${part.stock} ${t('inStock')}`:t('outOfStock')}</div><div className="quantity-row"><b>{t('quantity')}</b><button disabled={qty<=1} onClick={()=>setQty(q=>q-1)} aria-label="Diminuer"><Minus size={16}/></button><strong>{qty}</strong><button disabled={qty>=Number(part.stock)||qty>=50} onClick={()=>setQty(q=>q+1)} aria-label="Augmenter"><Plus size={16}/></button></div><div className="detail-actions"><button disabled={!part.stock} className={`btn btn-outline ${added?'is-added':''}`} onClick={handleAdd}>{added?<Check size={17}/>:<ShoppingCart size={17}/>} {added?t('added'):t('addToCart')}</button><button disabled={!part.stock} className="btn btn-primary" onClick={()=>setShowCheckout(true)}>{t('buyNow')}</button><button className="btn btn-outline share-product-btn" onClick={share} aria-label={t('share')}><Share2 size={17}/> {t('share')}</button></div>{shareMessage&&<p className="share-message" role="status">{shareMessage}</p>}</div></div>
  {showCheckout&&<div className="modal-backdrop" role="presentation" onMouseDown={event=>{if(event.target===event.currentTarget)setShowCheckout(false);}}><div className="modal-card checkout-modal" role="dialog" aria-modal="true" aria-label={t('checkoutTitle')}><button className="modal-close" type="button" onClick={()=>setShowCheckout(false)} aria-label={t('cancel')}>×</button><CheckoutForm items={[checkoutItem]} onSuccess={order=>navigate('/confirmation',{state:{order}})} onCancel={()=>setShowCheckout(false)}/></div></div>}
 </main>;
}
