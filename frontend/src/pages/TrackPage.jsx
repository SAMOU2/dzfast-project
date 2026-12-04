import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { PackageCheck, Truck, CheckCircle2, XCircle } from 'lucide-react';
import { api, apiError, money } from '../api';
import { useLanguage } from '../context/LanguageContext';

const TRACK_KEY = 'dzfast_last_tracking_code';
const steps = ['nouvelle', 'confirmee', 'expediee', 'livree'];

function TrackResultSkeleton({ label }) {
  return (
    <section className="track-result dzfast-skeleton-scope sk-track-result" role="status" aria-busy="true" aria-label={label}>
      <div aria-hidden="true">
        <div className="sk-track-head">
          <div className="sk-heading-copy">
            <span className="cs-bar sk-eyebrow" />
            <span className="cs-bar sk-h2" />
          </div>
          <span className="cs-bar sk-status-pill" />
        </div>
        <div className="sk-track-steps">
          {Array.from({ length: 4 }, (_, i) => (
            <div className="sk-track-step" key={`ts-${i}`}>
              <span className="cs-bar sk-track-dot" />
              <span className="cs-bar sk-track-step-label" />
            </div>
          ))}
        </div>
        <div className="sk-track-summary">
          <span className="cs-bar sk-summary-title" />
          {[0, 1, 2, 3].map(i => (
            <div className="sk-summary-row" key={`tr-${i}`}>
              <span className="cs-bar" style={{ width: `${48 - (i % 2) * 10}%` }} />
              <span className="cs-bar" style={{ width: 90 }} />
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

export default function TrackPage() {
  const [params] = useSearchParams();
  const { t, isArabic } = useLanguage();
  const [code, setCode] = useState(() => params.get('code') || sessionStorage.getItem(TRACK_KEY) || '');
  const [phone, setPhone] = useState('');
  const [order, setOrder] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const fromUrl = params.get('code');
    if (fromUrl) { setCode(fromUrl.toUpperCase()); sessionStorage.setItem(TRACK_KEY, fromUrl.toUpperCase()); }
  }, [params]);

  const labels = { nouvelle: t('received'), confirmee: t('confirmed'), expediee: t('shipped'), livree: t('delivered'), annulee: t('cancelled') };

  const submit = async e => {
    e.preventDefault(); setBusy(true); setError(''); setOrder(null);
    try {
      const normalized = code.trim().toUpperCase();
      sessionStorage.setItem(TRACK_KEY, normalized);
      const r = await api.get(`/public/orders/track?code=${encodeURIComponent(normalized)}&telephone=${encodeURIComponent(phone)}`);
      setOrder(r.data);
    } catch (err) { setError(apiError(err)); } finally { setBusy(false); }
  };

  return (
    <main className="container page-shell track-page">
      <div className="page-title-row centered">
        <div><span className="eyebrow">{t('tracking')}</span><h1>{t('trackTitle')}</h1><p className="muted">{t('trackIntro')}</p></div>
      </div>
      <form className="track-form" onSubmit={submit} aria-busy={busy || undefined}>
        <label>
          {t('trackingCode')}
          <input required value={code} onChange={e => { const v = e.target.value.toUpperCase(); setCode(v); try { sessionStorage.setItem(TRACK_KEY, v); } catch {} }} placeholder="Ex. A3F9C21B" />
        </label>
        <label>
          {t('phone')}
          <input required type="tel" value={phone} onChange={e => setPhone(e.target.value)} placeholder="05 xx xx xx xx" autoComplete="tel" />
        </label>
        <button className="btn btn-primary btn-block" disabled={busy}>{busy ? t('searching') : t('consult')}</button>
        {error && <div className="alert error" role="alert">{error}</div>}
      </form>

      {busy && <TrackResultSkeleton label={t('searching')} />}

      {order && (
        <section className="track-result">
          <div className="track-result-head">
            <div><span className="eyebrow">{isArabic ? 'طلب' : 'Commande'} {order.code_suivi}</span><h2>{labels[order.status] || order.status}</h2></div>
            <span className={`status-pill status-${order.status}`}>{labels[order.status] || order.status}</span>
          </div>
          {order.status === 'annulee' ? (
            <div className="cancelled-note"><XCircle /> {t('orderCancelled')}</div>
          ) : (
            <div className="timeline">
              {steps.map((step, i) => (
                <div key={step} className={`timeline-step ${steps.indexOf(order.status) >= i ? 'done' : ''}`}>
                  <span>{i === 0 ? <PackageCheck size={17} /> : i === 2 ? <Truck size={17} /> : <CheckCircle2 size={17} />}</span>
                  <b>{labels[step]}</b>
                </div>
              ))}
            </div>
          )}
          <div className="summary-card">
            <h3>{t('orderSummary')}</h3>
            {order.items.map((item, i) => <div className="summary-row" key={i}><span>{item.part_name} × {item.quantity}</span><b>{money(item.line_total)}</b></div>)}
            <div className="summary-row"><span>{t('delivery')} ({order.delivery_type === 'domicile' ? t('homeDelivery') : t('stopdesk')} · {order.wilaya_name})</span><b>{money(order.delivery_fee)}</b></div>
            <div className="summary-row total-line"><span>Total</span><b>{money(order.total)}</b></div>
          </div>
        </section>
      )}
    </main>
  );
}
