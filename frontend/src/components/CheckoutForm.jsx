import { useEffect, useMemo, useState } from 'react';
import { api, apiError, money } from '../api';
import { useLanguage } from '../context/LanguageContext';

export default function CheckoutForm({ items, onSuccess, onCancel }) {
 const { t, isArabic } = useLanguage();
 const [wilayas,setWilayas]=useState([]);
 const [form,setForm]=useState({last_name:'',first_name:'',phone:'',delivery_type:'domicile',wilaya_id:'',address:''});
 const [busy,setBusy]=useState(false); const [error,setError]=useState(''); const [priceNotice,setPriceNotice]=useState('');
 const [verifiedItems,setVerifiedItems]=useState(null); const [pricesAcknowledged,setPricesAcknowledged]=useState(false);
 const displayItems=verifiedItems || items;
 useEffect(()=>{api.get('/public/wilayas').then(r=>setWilayas(r.data)).catch(e=>setError(apiError(e)));},[]);
 const subtotal=useMemo(()=>displayItems.reduce((s,i)=>s+Number(i.price)*Number(i.quantity),0),[displayItems]);
 const selected=wilayas.find(w=>String(w.id)===String(form.wilaya_id));
 const shipping=selected?Number(form.delivery_type==='domicile'?selected.home_fee:selected.stopdesk_fee):0;
 const update=(key,value)=>setForm(p=>({...p,[key]:value}));
 const submit=async(e)=>{
   e.preventDefault();setError('');setPriceNotice('');setBusy(true);
   try{
     const payload=items.map(i=>({part_id:i.id,quantity:i.quantity}));
     const validation=await api.post('/public/cart/validate',{items:payload});
     const rows=validation.data.items || [];
     if(!validation.data.valid){
       setVerifiedItems(rows.filter(x=>x.available).map(x=>({id:Number(x.part_id),name:x.name,price:Number(x.price),stock:Number(x.stock),quantity:Math.min(Number(x.requested_quantity),Number(x.stock)),image_url:x.image_url})));
       throw new Error((validation.data.errors || ['Le stock a changé. Vérifiez votre panier.']).join(' '));
     }
     const changed=rows.some(row=>{
       const old=items.find(item=>Number(item.id)===Number(row.part_id));
       return old && (Number(old.price)!==Number(row.price) || Number(old.stock)!==Number(row.stock));
     });
     if(changed && !pricesAcknowledged){
       setVerifiedItems(rows.map(x=>({id:Number(x.part_id),name:x.name,price:Number(x.price),stock:Number(x.stock),quantity:Number(x.requested_quantity),image_url:x.image_url})));
       setPricesAcknowledged(true);
       setPriceNotice(isArabic ? 'تم تحديث الأسعار أو المخزون. راجع المبالغ الجديدة ثم أكد الطلب مرة أخرى.' : 'Les prix ou stocks ont été actualisés depuis le catalogue. Vérifiez les nouveaux montants puis confirmez à nouveau.');
       setBusy(false);
       return;
     }
     const {data}=await api.post('/public/orders',{...form,wilaya_id:Number(form.wilaya_id),items:payload});
     onSuccess(data.order);
   }catch(err){setError(apiError(err));}
   finally{setBusy(false);}
 };
 return <form className="checkout-form" onSubmit={submit}>
  <div className="section-heading compact"><div><span className="eyebrow">{isArabic?'إتمام الطلب':'Finaliser'}</span><h3>{t('checkoutTitle')}</h3></div></div>
  <div className="form-grid two"><label>{t('lastName')}<input required value={form.last_name} onChange={e=>update('last_name',e.target.value)} placeholder={t('lastName')}/></label><label>{t('firstName')}<input required value={form.first_name} onChange={e=>update('first_name',e.target.value)} placeholder={t('firstName')}/></label></div>
  <label>{t('phone')}<input required type="tel" value={form.phone} onChange={e=>update('phone',e.target.value)} placeholder="05 xx xx xx xx" autoComplete="tel"/></label>
  <label>{t('deliveryType')}</label><div className="choice-grid"><button type="button" className={form.delivery_type==='domicile'?'choice active':'choice'} onClick={()=>update('delivery_type','domicile')}>{t('homeDelivery')}</button><button type="button" className={form.delivery_type==='stopdesk'?'choice active':'choice'} onClick={()=>update('delivery_type','stopdesk')}>{t('stopdesk')}</button></div>
  <label>{t('wilaya')}<select required value={form.wilaya_id} onChange={e=>update('wilaya_id',e.target.value)}><option value="">{t('chooseWilaya')}</option>{wilayas.map(w=><option key={w.id} value={w.id}>{w.code} - {w.name}</option>)}</select></label>
  {form.delivery_type==='domicile'?<label>{t('address')}<input required value={form.address} onChange={e=>update('address',e.target.value)} placeholder="Commune, rue, numéro..."/></label>:<div className="soft-note">{isArabic?'استلام الطرد من وكالة التوصيل (Stopdesk).':'Retrait dans une agence de livraison (Stopdesk).'}</div>}
  <div className="checkout-totals"><div><span>{t('subtotal')}</span><b>{money(subtotal)}</b></div><div><span>{t('delivery')}</span><b>{selected?money(shipping):'À calculer'}</b></div><div className="total-line"><span>Total</span><b>{money(subtotal+shipping)}</b></div></div>
  <p className="muted small">{isArabic?'يمكنك الطلب دون إنشاء حساب. سيتم تأكيد الدفع معك عبر الهاتف.':'Vous commandez sans créer de compte. Le paiement sera confirmé avec vous par téléphone.'}</p>
  {priceNotice&&<div className="alert success" role="status">{priceNotice}</div>}
  {error&&<div className="alert error" role="alert">{error}</div>}
  <div className="form-actions">{onCancel&&<button className="btn btn-outline" type="button" onClick={onCancel}>{t('cancel')}</button>}<button className="btn btn-primary" disabled={busy||!items.length}>{busy?t('sending'):t('confirmOrder')}</button></div>
 </form>;
}
