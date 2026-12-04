import { Hand, RotateCw } from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';

/** Petite démonstration animée qui explique le geste de rotation. */
export default function RotationDemo() {
  const { isArabic } = useLanguage();

  return (
    <aside className="rotation-demo-card" aria-label={isArabic ? 'شرح تدوير المنتج' : 'Démonstration de rotation du produit'}>
      <div className="rotation-demo-copy">
        <span className="rotation-demo-icon"><RotateCw size={17} /></span>
        <div>
          <h2>{isArabic ? 'كيف تدوّر القطعة؟' : 'Comment faire tourner la pièce ?'}</h2>
          <p>{isArabic ? 'اسحب بإصبعك على الصورة لاستكشاف المنتج.' : 'Faites glisser votre doigt ou la souris sur l’image du produit.'}</p>
          <small>{isArabic ? 'لرؤية 360° حقيقية، يلزم تسلسل صور أو نموذج ثلاثي الأبعاد.' : 'La rotation 360° réelle nécessite une série de vues ou un modèle 3D.'}</small>
        </div>
      </div>
      <div className="rotation-demo-visual">
        <img
          src="/media/rotation-gesture-demo.gif"
          alt={isArabic ? 'مثال توضيحي لحركة تدوير الهاتف' : 'Animation montrant le geste de glissement pour faire tourner un téléphone'}
          width="358"
          height="358"
          loading="lazy"
          decoding="async"
        />
        <span><Hand size={14} /> {isArabic ? 'اسحب للتدوير' : 'Geste de rotation'}</span>
      </div>
    </aside>
  );
}
