import { Link } from 'react-router-dom';
import { Banknote, MapPin, PhoneCall, ShieldCheck, Truck } from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';

export default function SiteFooter() {
  const { t, isArabic } = useLanguage();
  const year = new Date().getFullYear();

  const shopLinks = [
    { to: '/catalog', label: t('catalog') },
    { to: '/catalog?new=1', label: t('newProducts') },
    { to: '/catalog?bestSeller=1', label: t('bestSellers') },
    { to: '/panier', label: t('cart') }
  ];
  const helpLinks = [
    { to: '/suivi', label: t('followOrder') },
    { to: '/demande', label: t('sendRequest') },
    { to: '/catalog', label: t('checkout') }
  ];

  return (
    <footer className="site-footer">
      <div className="container footer-inner">
        <div className="footer-brand-col">
          <Link to="/" className="footer-logo" aria-label="DZFAST">
            DZFAST<span aria-hidden="true">.</span>
          </Link>
          <p className="footer-about">{t('footerAbout')}</p>
          <div className="footer-trust-badges">
            <span><Banknote size={14} /> {t('footerCod')}</span>
            <span><ShieldCheck size={14} /> {t('footerWilayas')}</span>
          </div>
        </div>

        <nav className="footer-col" aria-label={t('footerShop')}>
          <h3>{t('footerShop')}</h3>
          <div className="footer-links">
            {shopLinks.map(link => <Link key={`${link.to}-${link.label}`} to={link.to}>{link.label}</Link>)}
          </div>
        </nav>

        <nav className="footer-col" aria-label={t('footerHelp')}>
          <h3>{t('footerHelp')}</h3>
          <div className="footer-links">
            {helpLinks.map(link => <Link key={`${link.to}-${link.label}`} to={link.to}>{link.label}</Link>)}
          </div>
        </nav>

        <div className="footer-col footer-delivery-col">
          <h3>{t('footerDelivery')}</h3>
          <ul className="footer-info-list">
            <li>
              <span className="footer-info-icon"><Truck size={16} /></span>
              <div><b>{t('footerHomeStopdesk')}</b><small>{t('footerByWilaya')}</small></div>
            </li>
            <li>
              <span className="footer-info-icon"><Banknote size={16} /></span>
              <div><b>{t('footerCod')}</b><small>{t('footerNoOnlinePay')}</small></div>
            </li>
            <li>
              <span className="footer-info-icon"><PhoneCall size={16} /></span>
              <div><b>{t('footerPhoneConfirm')}</b><small>{t('footerPhoneConfirmSub')}</small></div>
            </li>
          </ul>
        </div>
      </div>

      <div className="footer-bottom-bar">
        <div className="container footer-bottom">
          <p>© {year} DZFAST · {t('footerRights')}</p>
          <span><MapPin size={13} /> {isArabic ? 'الجزائر · التوصيل إلى 58 ولاية' : 'Algérie · Livraison dans les 58 wilayas'}</span>
        </div>
      </div>
    </footer>
  );
}
