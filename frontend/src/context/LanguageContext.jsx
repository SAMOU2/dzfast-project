import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';

const LanguageContext = createContext(null);
const messages = {
  fr: {
    search: 'Rechercher une pièce, une marque...', catalog: 'Catalogue', tracking: 'Suivi', cart: 'Panier', language: 'العربية',
    footerAbout: 'Pièces détachées de qualité pour téléphones.', followOrder: 'Suivre ma commande',
    footerShop: 'Boutique', footerHelp: 'Service client', footerDelivery: 'Livraison & paiement', footerCod: 'Paiement à la livraison', footerWilayas: '58 wilayas desservies', footerHomeStopdesk: 'À domicile ou Stopdesk', footerByWilaya: 'Tarif selon votre wilaya', footerNoOnlinePay: 'En espèces à la réception', footerPhoneConfirm: 'Confirmation par téléphone', footerPhoneConfirmSub: 'Nous vous appelons après la commande', footerRights: 'Tous droits réservés',
    heroEyebrow: 'DZFAST · PIÈCES TÉLÉPHONES', heroTitle: 'Pièces de qualité pour tous les téléphones', heroText: 'Trouvez la bonne pièce pour votre téléphone et commandez en quelques étapes.', discover: 'Découvrir les produits', categories: 'Acheter par catégorie', brands: 'Acheter par marque', newProducts: 'Nouveaux produits', bestSellers: 'Les plus vendus', viewAll: 'Tout voir', noProducts: 'Aucun produit publié pour le moment. Revenez bientôt.',
    productSearch: 'Rechercher une pièce...', allBrands: 'Toutes les marques', allCategories: 'Toutes les catégories', allProducts: 'Tous les produits', newOnly: 'Nouveautés', results: 'produit(s) disponible(s)', previous: 'Précédent', next: 'Suivant',
    add: 'Ajouter', added: 'Ajouté au panier', view: 'Voir', quantity: 'Quantité', inStock: 'en stock', outOfStock: 'Rupture de stock', addToCart: 'Ajouter au panier', buyNow: 'Commander maintenant', share: 'Partager',
    basketTitle: 'Mon panier', emptyCart: 'Votre panier est vide', seeCatalog: 'Voir le catalogue', checkout: 'Commander sans compte', emptySelection: 'Votre sélection', orderSummary: 'Résumé de la commande', subtotal: 'Sous-total', delivery: 'Livraison', estimatedTotal: 'Total estimé', clearCart: 'Vider le panier',
    trackTitle: 'Suivre ma commande', trackIntro: 'Saisissez le code reçu après votre commande et le numéro de téléphone utilisé.', trackingCode: 'Code de suivi', phone: 'Numéro de téléphone', consult: 'Consulter ma commande', searching: 'Recherche...',
    received: 'Nouvelle', confirmed: 'Confirmée', shipped: 'Expédiée', delivered: 'Livrée', cancelled: 'Annulée',
    noOrder: 'Aucune commande récente à afficher.', orderSent: 'Commande envoyée', weCall: 'Nous vous appellerons pour confirmer votre commande.', yourTracking: 'Votre numéro de suivi', trackMyOrder: 'Suivre ma commande', backHome: "Retour à l'accueil", requestMissing: 'Produit n’existe pas ?', requestText: 'Dites-nous quelle pièce vous cherchez, nous vous répondrons.', sendRequest: 'Envoyer une demande',
    checkoutTitle: 'Vos coordonnées', lastName: 'Nom', firstName: 'Prénom', deliveryType: 'Type de livraison', homeDelivery: 'À domicile', stopdesk: 'Stopdesk', wilaya: 'Wilaya', chooseWilaya: 'Choisir la wilaya', address: 'Adresse de livraison', confirmOrder: 'Confirmer la commande', sending: 'Envoi...', cancel: 'Annuler',
    statusReceived: 'Commande reçue', statusConfirmed: 'Commande confirmée', statusShipped: 'Commande expédiée', statusDelivered: 'Commande livrée', orderCancelled: 'Cette commande a été annulée.'
  },
  ar: {
    search: 'ابحث عن قطعة أو علامة تجارية...', catalog: 'المنتجات', tracking: 'تتبع الطلب', cart: 'السلة', language: 'Français',
    footerAbout: 'قطع غيار عالية الجودة للهواتف.', followOrder: 'تتبع طلبي',
    footerShop: 'المتجر', footerHelp: 'خدمة العملاء', footerDelivery: 'التوصيل والدفع', footerCod: 'الدفع عند الاستلام', footerWilayas: 'التوصيل إلى 58 ولاية', footerHomeStopdesk: 'إلى المنزل أو مكتب التوصيل', footerByWilaya: 'السعر حسب ولايتك', footerNoOnlinePay: 'نقداً عند الاستلام', footerPhoneConfirm: 'تأكيد الطلب عبر الهاتف', footerPhoneConfirmSub: 'نتصل بكم بعد إرسال الطلب', footerRights: 'جميع الحقوق محفوظة',
    heroEyebrow: 'DZFAST · قطع غيار الهواتف', heroTitle: 'قطع غيار عالية الجودة لجميع الهواتف', heroText: 'اعثر على القطعة المناسبة لهاتفك واطلبها في خطوات بسيطة.', discover: 'اكتشف المنتجات', categories: 'تسوق حسب الفئة', brands: 'تسوق حسب العلامة التجارية', newProducts: 'منتجات جديدة', bestSellers: 'الأكثر مبيعاً', viewAll: 'عرض الكل', noProducts: 'لا توجد منتجات متاحة حالياً. يرجى العودة لاحقاً.',
    productSearch: 'ابحث عن قطعة...', allBrands: 'كل العلامات التجارية', allCategories: 'كل الفئات', allProducts: 'كل المنتجات', newOnly: 'منتجات جديدة', results: 'منتج متاح', previous: 'السابق', next: 'التالي',
    add: 'أضف', added: 'تمت الإضافة إلى السلة', view: 'عرض', quantity: 'الكمية', inStock: 'متوفر في المخزون', outOfStock: 'نفدت الكمية', addToCart: 'أضف إلى السلة', buyNow: 'اطلب الآن', share: 'مشاركة',
    basketTitle: 'سلة التسوق', emptyCart: 'سلتك فارغة', seeCatalog: 'تصفح المنتجات', checkout: 'اطلب بدون حساب', emptySelection: 'اختياراتك', orderSummary: 'ملخص الطلب', subtotal: 'المجموع الفرعي', delivery: 'التوصيل', estimatedTotal: 'المجموع التقديري', clearCart: 'إفراغ السلة',
    trackTitle: 'تتبع طلبي', trackIntro: 'أدخل رمز التتبع ورقم الهاتف المستخدم عند الطلب.', trackingCode: 'رمز التتبع', phone: 'رقم الهاتف', consult: 'عرض حالة الطلب', searching: 'جارٍ البحث...',
    received: 'جديد', confirmed: 'مؤكد', shipped: 'تم الشحن', delivered: 'تم التسليم', cancelled: 'ملغى',
    noOrder: 'لا يوجد طلب حديث لعرضه.', orderSent: 'تم إرسال الطلب', weCall: 'سنتصل بك لتأكيد طلبك.', yourTracking: 'رقم التتبع الخاص بك', trackMyOrder: 'تتبع طلبي', backHome: 'العودة للرئيسية', requestMissing: 'المنتج غير موجود؟', requestText: 'أخبرنا عن القطعة التي تبحث عنها وسنرد عليك.', sendRequest: 'إرسال طلب',
    checkoutTitle: 'معلوماتك الشخصية', lastName: 'اللقب', firstName: 'الاسم', deliveryType: 'نوع التوصيل', homeDelivery: 'إلى المنزل', stopdesk: 'ستوب ديسك', wilaya: 'الولاية', chooseWilaya: 'اختر الولاية', address: 'عنوان التوصيل', confirmOrder: 'تأكيد الطلب', sending: 'جارٍ الإرسال...', cancel: 'إلغاء',
    statusReceived: 'تم استلام الطلب', statusConfirmed: 'تم تأكيد الطلب', statusShipped: 'تم شحن الطلب', statusDelivered: 'تم تسليم الطلب', orderCancelled: 'تم إلغاء هذا الطلب.'
  }
};

export function LanguageProvider({ children }) {
  const location = useLocation();
  const navigate = useNavigate();
  const [language, setLanguage] = useState(() => {
    const urlLang = new URLSearchParams(location.search).get('lang');
    return urlLang === 'ar' ? 'ar' : localStorage.getItem('dzfast_language') || 'fr';
  });

  useEffect(() => {
    const urlLang = new URLSearchParams(location.search).get('lang');
    if (urlLang === 'ar' || urlLang === 'fr') setLanguage(urlLang);
  }, [location.search]);

  useEffect(() => {
    localStorage.setItem('dzfast_language', language);
    document.documentElement.lang = language;
    document.documentElement.dir = language === 'ar' ? 'rtl' : 'ltr';
    document.documentElement.dataset.language = language;
  }, [language]);

  const toggleLanguage = useCallback(() => {
    const next = language === 'ar' ? 'fr' : 'ar';
    const params = new URLSearchParams(location.search);
    if (next === 'ar') params.set('lang', 'ar');
    else params.delete('lang');
    navigate({ pathname: location.pathname, search: params.toString() ? `?${params}` : '', hash: location.hash });
    setLanguage(next);
  }, [language, location, navigate]);

  const t = useCallback((key) => messages[language]?.[key] ?? messages.fr[key] ?? key, [language]);
  const value = useMemo(() => ({ language, isArabic: language === 'ar', direction: language === 'ar' ? 'rtl' : 'ltr', toggleLanguage, t }), [language, toggleLanguage, t]);
  return <LanguageContext.Provider value={value}>{children}</LanguageContext.Provider>;
}
export function useLanguage() { return useContext(LanguageContext); }
