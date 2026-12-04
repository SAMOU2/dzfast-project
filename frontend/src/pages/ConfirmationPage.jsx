import { Link,useLocation,useNavigate } from 'react-router-dom';
import { Check } from 'lucide-react';
import { money } from '../api';
import { useLanguage } from '../context/LanguageContext';
import { useEffect, useMemo } from 'react';
const TRACK_KEY = 'dzfast_last_tracking_code';
export default function ConfirmationPage(){
 const {state}=useLocation(); const navigate=useNavigate(); const {t}=useLanguage();
 const order=state?.order;
 const savedCode=useMemo(()=>{try{return sessionStorage.getItem(TRACK_KEY)||'';}catch{return ''; }},[]);
 useEffect(()=>{if(order?.code_suivi){try{sessionStorage.setItem(TRACK_KEY,String(order.code_suivi).toUpperCase());}catch{}}},[order?.code_suivi]);
 const code=order?.code_suivi || savedCode;
 if(!code)return <main className="container page-shell empty-state"><h2>{t('noOrder')}</h2><button className="btn btn-primary" onClick={()=>navigate('/')}>{t('backHome')}</button></main>;
 return <main className="container page-shell confirmation-page"><div className="success-icon"><Check size={38}/></div><span className="eyebrow">DZFAST · {t('tracking')}</span><h1>{t('orderSent')}</h1><p className="muted">{t('weCall')}</p><div className="tracking-code"><span>{t('yourTracking')}</span><b>{code}</b></div>
 {order&&<div className="summary-card"><h3>{t('orderSummary')}</h3>{order.items?.map((item,i)=><div className="summary-row" key={i}><span>{item.quantity} × {item.part_name}</span><b>{money(item.line_total)}</b></div>)}<div className="summary-row"><span>{t('subtotal')}</span><b>{money(order.items_total)}</b></div><div className="summary-row"><span>{t('delivery')}</span><b>{money(order.delivery_fee)}</b></div><div className="summary-row total-line"><span>Total</span><b>{money(order.total)}</b></div></div>}
 <Link className="btn btn-primary btn-block" to={`/suivi?code=${encodeURIComponent(code)}`}>{t('trackMyOrder')}</Link><Link className="btn btn-outline btn-block" to="/">{t('backHome')}</Link></main>;
}
