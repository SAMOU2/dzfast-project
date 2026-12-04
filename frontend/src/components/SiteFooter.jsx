import { Link } from 'react-router-dom';
import { useLanguage } from '../context/LanguageContext';
export default function SiteFooter(){
  const { t, isArabic } = useLanguage();
  return <footer className="site-footer"><div className="container footer-inner"><div><b className="brand-logo">DZFAST</b><p>{t('footerAbout')}</p></div><div className="footer-links"><Link to="/catalog">{t('catalog')}</Link><Link to="/suivi">{t('followOrder')}</Link><Link to="/panier">{t('cart')}</Link></div></div><div className="container footer-bottom">© {new Date().getFullYear()} DZFAST · {isArabic?'الجزائر':'Algérie'}</div></footer>
}
