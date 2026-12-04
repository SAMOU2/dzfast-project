import { useEffect, useMemo, useState } from 'react';
import { Check, Edit3, ImagePlus, Plus, RotateCcw, Trash2, X } from 'lucide-react';
import { api, apiError } from '../api';
import BrandLogo from '../components/BrandLogo';
import CategoryIcon from '../components/CategoryIcon';
import { optimizeImage } from '../utils/optimizeImage';
import {
  BRAND_PRESETS, PRESET_PREFIX, getPresetBySlug, isCustomUploadedLogo,
  matchBrandPreset, presetLogoSrc, resolveBrandLogo
} from '../utils/brandLogos';
import {
  CATEGORY_ICON_PRESETS, CATEGORY_PRESET_PREFIX,
  matchCategoryIconPreset, resolveCategoryIcon
} from '../utils/categoryIcons';

const MAX_LOGO_SIZE = 2 * 1024 * 1024;

export default function ManagementPage() {
  const [brands, setBrands] = useState([]);
  const [categories, setCategories] = useState([]);
  const [brandName, setBrandName] = useState('');
  const [brandLogoChoice, setBrandLogoChoice] = useState(''); // '' = auto, 'preset:<slug>', ou '/uploads/...'
  const [brandLogoFile, setBrandLogoFile] = useState(null);
  const [logoTouched, setLogoTouched] = useState(false);
  const [categoryName, setCategoryName] = useState('');
  const [categoryIconChoice, setCategoryIconChoice] = useState(''); // '' = automatique, 'preset:<slug>' ou image existante
  const [categoryIconTouched, setCategoryIconTouched] = useState(false);
  const [editBrand, setEditBrand] = useState(null);
  const [editCategory, setEditCategory] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const load = () => Promise.all([api.get('/admin/brands'), api.get('/admin/categories')])
    .then(([b, c]) => { setBrands(b.data); setCategories(c.data); })
    .catch(e => setError(apiError(e)));

  useEffect(() => { load(); }, []);

  const detectedPreset = useMemo(() => matchBrandPreset(brandName), [brandName]);

  // Saisie d'un nom connu : propose automatiquement son logo prédéfini tant que l'admin n'a pas choisi autre chose.
  useEffect(() => {
    if (logoTouched || brandLogoFile) return;
    if (detectedPreset) {
      if (!brandLogoChoice.startsWith('/uploads/')) setBrandLogoChoice(`${PRESET_PREFIX}${detectedPreset.slug}`);
    } else if (brandLogoChoice.startsWith(PRESET_PREFIX)) {
      setBrandLogoChoice('');
    }
  }, [detectedPreset, logoTouched, brandLogoFile, brandLogoChoice]);

  const detectedCategoryPreset = useMemo(() => matchCategoryIconPreset(categoryName), [categoryName]);

  // Tant que l'admin n'a pas choisi manuellement une icône, elle suit automatiquement le nom saisi.
  useEffect(() => {
    if (categoryIconTouched) return;
    setCategoryIconChoice(detectedCategoryPreset ? `${CATEGORY_PRESET_PREFIX}${detectedCategoryPreset.slug}` : '');
  }, [detectedCategoryPreset, categoryIconTouched]);

  const resetCategoryForm = () => {
    setEditCategory(null);
    setCategoryName('');
    setCategoryIconChoice('');
    setCategoryIconTouched(false);
  };

  const startEditCategory = category => {
    setEditCategory(category.id);
    setCategoryName(category.name || '');
    const current = String(category.icon_url || '').trim();
    if (current) {
      setCategoryIconChoice(current);
      setCategoryIconTouched(true);
    } else {
      const auto = matchCategoryIconPreset(category.name || category.slug);
      setCategoryIconChoice(auto ? `${CATEGORY_PRESET_PREFIX}${auto.slug}` : '');
      setCategoryIconTouched(false);
    }
  };

  const pickCategoryPreset = preset => {
    setCategoryIconTouched(true);
    setCategoryIconChoice(`${CATEGORY_PRESET_PREFIX}${preset.slug}`);
    const currentName = categoryName.trim().toLowerCase();
    const isAnotherPresetName = CATEGORY_ICON_PRESETS.some(p => p.name.toLowerCase() === currentName);
    if (!currentName || isAnotherPresetName) {
      setCategoryName(preset.slug === 'other' ? '' : preset.name);
    }
  };

  const resolvedCategoryPreview = resolveCategoryIcon({
    name: categoryName,
    icon_url: categoryIconTouched ? categoryIconChoice : ''
  });
  const categoryPreviewPreset = resolvedCategoryPreview.kind === 'preset' ? resolvedCategoryPreview.preset : null;
  const categoryPreviewLabel = resolvedCategoryPreview.kind === 'image'
    ? 'Image d’icône personnalisée actuelle'
    : categoryPreviewPreset.slug === 'other'
      ? categoryIconTouched && categoryIconChoice === `${CATEGORY_PRESET_PREFIX}other`
        ? 'Icône prédéfinie choisie : Autre pièce'
        : 'Aucune correspondance : icône générique « Autre pièce » (automatique)'
      : `Icône prédéfinie : ${categoryPreviewPreset.name}${categoryIconTouched ? ' (choisie manuellement)' : ' (détectée automatiquement)'}`;

  const [uploadPreview, setUploadPreview] = useState('');
  useEffect(() => {
    if (!brandLogoFile) { setUploadPreview(''); return undefined; }
    const url = URL.createObjectURL(brandLogoFile);
    setUploadPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [brandLogoFile]);

  const resetBrandForm = () => {
    setEditBrand(null);
    setBrandName('');
    setBrandLogoChoice('');
    setBrandLogoFile(null);
    setLogoTouched(false);
  };

  const startEditBrand = brand => {
    setEditBrand(brand.id);
    setBrandName(brand.name || '');
    setBrandLogoFile(null);
    const current = String(brand.logo_url || '');
    if (current.startsWith(PRESET_PREFIX) && getPresetBySlug(current.slice(PRESET_PREFIX.length))) {
      setBrandLogoChoice(current);
      setLogoTouched(true);
    } else if (current) {
      setBrandLogoChoice(current);
      setLogoTouched(true);
    } else {
      const auto = matchBrandPreset(brand.name);
      setBrandLogoChoice(auto ? `${PRESET_PREFIX}${auto.slug}` : '');
      setLogoTouched(false);
    }
  };

  const pickPreset = preset => {
    setLogoTouched(true);
    setBrandLogoFile(null);
    setBrandLogoChoice(`${PRESET_PREFIX}${preset.slug}`);
    // Si le champ est vide ou contient déjà le nom d'une marque connue, on le remplit ; sinon on conserve le nom libre saisi.
    if (!brandName.trim() || matchBrandPreset(brandName)) setBrandName(preset.name);
  };

  const handleLogoFile = async file => {
    if (!file) return;
    setError('');
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      setError('Le logo doit être au format JPG, PNG ou WebP.');
      return;
    }
    if (file.size > MAX_LOGO_SIZE) {
      setError('Le logo doit faire 2 Mo maximum.');
      return;
    }
    try {
      const optimized = await optimizeImage(file, { maxDimension: 512, quality: 0.9, alpha: true });
      setBrandLogoFile(optimized);
      setLogoTouched(true);
    } catch {
      setBrandLogoFile(file);
      setLogoTouched(true);
    }
  };

  const saveBrand = async e => {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      const name = brandName.trim();
      if (!name) throw new Error('Nom de marque obligatoire.');
      let payload;
      if (brandLogoFile) {
        payload = new FormData();
        payload.append('name', name);
        payload.append('logo', brandLogoFile);
      } else {
        payload = { name, logo_url: brandLogoChoice || '' };
      }
      if (editBrand) await api.put(`/admin/brands/${editBrand}`, payload);
      else await api.post('/admin/brands', payload);
      resetBrandForm();
      await load();
    } catch (err) {
      setError(apiError(err));
    } finally {
      setBusy(false);
    }
  };

  const save = async (kind, e) => {
    if (kind === 'brand') return saveBrand(e);
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      const name = categoryName.trim();
      if (!name) throw new Error('Nom de catégorie obligatoire.');
      // En mode automatique on enregistre '' (null) : si la catégorie est renommée plus tard, l'icône se réadapte.
      const payload = { name, icon_url: categoryIconTouched ? categoryIconChoice : '' };
      if (editCategory) await api.put(`/admin/categories/${editCategory}`, payload);
      else await api.post('/admin/categories', payload);
      resetCategoryForm();
      await load();
    } catch (err) {
      setError(apiError(err));
    } finally {
      setBusy(false);
    }
  };

  const remove = async (kind, id) => {
    if (!confirm('Confirmer la suppression ?')) return;
    try {
      await api.delete(`/admin/${kind === 'brand' ? 'brands' : 'categories'}/${id}`);
      if (kind === 'brand' && editBrand === id) resetBrandForm();
      if (kind === 'category' && editCategory === id) resetCategoryForm();
      await load();
    } catch (err) {
      setError(apiError(err));
    }
  };

  const selectedPresetSlug = brandLogoChoice.startsWith(PRESET_PREFIX) ? brandLogoChoice.slice(PRESET_PREFIX.length) : '';
  const previewSrc = uploadPreview || resolveBrandLogo({ name: brandName, logo_url: brandLogoChoice });
  const previewLabel = brandLogoFile
    ? 'Logo personnalisé prêt à être enregistré'
    : selectedPresetSlug && getPresetBySlug(selectedPresetSlug)
      ? `Logo prédéfini : ${getPresetBySlug(selectedPresetSlug).name}${!logoTouched ? ' (détecté automatiquement)' : ''}`
      : brandLogoChoice
        ? 'Logo personnalisé actuel'
        : detectedPreset
          ? `Mode automatique : logo ${detectedPreset.name} détecté d'après le nom`
          : 'Marque personnalisée : importez un logo ou une initiale sera affichée';

  return (
    <>
      <div className="admin-page-heading">
        <div><span className="eyebrow">Organisation du catalogue</span><h1>Marques et catégories</h1><p>Gérez les marques avec leurs logos et les types de pièces visibles dans la boutique.</p></div>
      </div>
      {error && <div className="alert error">{error}</div>}

      <div className="management-grid management-grid-brands">
        <section className="admin-panel">
          <div className="panel-heading"><h2>Marques</h2><span className="count-chip">{brands.length}</span></div>

          <form className="brand-editor" onSubmit={e => save('brand', e)}>
            <div className="brand-name-row">
              <label className="brand-name-field">
                                Nom de la marque
                <input
                  required
                  list="dzfast-brand-presets"
                  placeholder="Ex. Apple, Samsung, Infinix ou une nouvelle marque..."
                  value={brandName}
                  onChange={e => { setBrandName(e.target.value); if (isCustomUploadedLogo(brandLogoChoice)) setLogoTouched(true); }}
                />
                <datalist id="dzfast-brand-presets">
                  {BRAND_PRESETS.map(preset => <option key={preset.slug} value={preset.name} />)}
                </datalist>
              </label>
              <div className="brand-preview-box" title={previewLabel}>
                {previewSrc
                  ? <img src={previewSrc} alt="Aperçu du logo" />
                  : <span>{(brandName.trim()[0] || '?').toUpperCase()}</span>}
              </div>
            </div>
            <p className="muted small brand-preview-caption">{previewLabel}</p>

            <div className="brand-logo-tools">
              <label className="btn btn-outline btn-small brand-upload-btn">
                <ImagePlus size={15} /> {brandLogoFile ? 'Changer le logo importé' : 'Importer un logo'}
                <input type="file" accept="image/jpeg,image/png,image/webp" onChange={e => { handleLogoFile(e.target.files?.[0]); e.target.value = ''; }} />
              </label>
              {(brandLogoChoice || brandLogoFile) && (
                <button type="button" className="btn btn-outline btn-small" onClick={() => { setBrandLogoFile(null); setBrandLogoChoice(''); setLogoTouched(true); }}>
                  <RotateCcw size={14} /> Automatique
                </button>
              )}
              {brandLogoFile && (
                <button type="button" className="btn btn-outline btn-small" onClick={() => setBrandLogoFile(null)}>
                  <X size={14} /> Annuler l’import
                </button>
              )}
            </div>

            <div className="brand-presets-block">
              <div className="brand-presets-title"><b>Logos prédéfinis</b><small>Cliquez sur une marque pour utiliser son nom et son logo officiel.</small></div>
              <div className="brand-presets-grid">
                {BRAND_PRESETS.map(preset => {
                  const active = !brandLogoFile && selectedPresetSlug === preset.slug;
                  return (
                    <button
                      type="button"
                      key={preset.slug}
                      className={`brand-preset-chip${active ? ' active' : ''}`}
                      onClick={() => pickPreset(preset)}
                      aria-pressed={active}
                      title={`Utiliser le logo ${preset.name}`}
                    >
                      <img src={presetLogoSrc(preset.slug)} alt="" loading="lazy" />
                      <span>{preset.name}</span>
                      {active && <Check size={12} className="brand-preset-check" />}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="form-actions brand-form-actions">
              {editBrand && <button type="button" className="btn btn-outline btn-small" onClick={resetBrandForm}>Annuler</button>}
              <button className="btn btn-primary btn-small" disabled={busy}>
                <Plus size={16} /> {busy ? 'Enregistrement...' : editBrand ? 'Enregistrer la marque' : 'Ajouter la marque'}
              </button>
            </div>
          </form>

          <div className="manage-list brand-manage-list">
            {brands.map(b => (
              <div key={b.id}>
                <span className="manage-brand-logo-wrap">
                  <BrandLogo brand={b} className="manage-brand-logo" fallbackClassName="manage-icon" />
                </span>
                <b>{b.name}</b>
                <small>{b.models_count} modèle(s)</small>
                <button onClick={() => startEditBrand(b)} aria-label={`Modifier ${b.name}`}><Edit3 size={15} /></button>
                <button onClick={() => remove('brand', b.id)} aria-label={`Supprimer ${b.name}`}><Trash2 size={15} /></button>
              </div>
            ))}
            {!brands.length && <p className="muted small">Aucune marque enregistrée.</p>}
          </div>
        </section>

        <section className="admin-panel">
          <div className="panel-heading"><h2>Catégories de pièces</h2><span className="count-chip">{categories.length}</span></div>

          <form className="brand-editor category-editor" onSubmit={e => save('category', e)}>
            <div className="brand-name-row category-name-row">
              <label className="brand-name-field">
                Nom de la catégorie
                <input
                  required
                  list="dzfast-category-presets"
                  placeholder="Ex. Afficheur, Batterie, Connecteur de charge..."
                  value={categoryName}
                  onChange={e => setCategoryName(e.target.value)}
                />
                <datalist id="dzfast-category-presets">
                  {CATEGORY_ICON_PRESETS.filter(p => p.slug !== 'other').map(preset => <option key={preset.slug} value={preset.name} />)}
                </datalist>
              </label>
              <div className="brand-preview-box category-preview-box" title={categoryPreviewLabel}>
                <CategoryIcon
                  category={{ name: categoryName, icon_url: categoryIconTouched ? categoryIconChoice : '' }}
                  size={26}
                />
              </div>
            </div>
            <div className="category-preview-caption-row">
              <p className="muted small brand-preview-caption">{categoryPreviewLabel}</p>
              {categoryIconTouched && (
                <button type="button" className="category-auto-btn" onClick={() => setCategoryIconTouched(false)}>
                  <RotateCcw size={12} /> Automatique
                </button>
              )}
            </div>

            <div className="brand-presets-block">
              <div className="brand-presets-title"><b>Icônes prédéfinies</b><small>Détectées automatiquement d’après le nom, ou cliquez pour choisir une icône précise.</small></div>
              <div className="category-presets-grid">
                {CATEGORY_ICON_PRESETS.map(preset => {
                  const active = categoryIconTouched
                    ? categoryIconChoice === `${CATEGORY_PRESET_PREFIX}${preset.slug}`
                    : categoryPreviewPreset?.slug === preset.slug;
                  return (
                    <button
                      type="button"
                      key={preset.slug}
                      className={`category-preset-chip${active ? ' active' : ''}${!categoryIconTouched && active ? ' is-auto' : ''}`}
                      onClick={() => pickCategoryPreset(preset)}
                      aria-pressed={active}
                      title={`Utiliser l’icône ${preset.name}`}
                    >
                      <span className="category-preset-icon"><CategoryIcon presetSlug={preset.slug} size={19} /></span>
                      <span>{preset.name}</span>
                      {active && <Check size={12} className="brand-preset-check" />}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="form-actions brand-form-actions">
              {editCategory && <button type="button" className="btn btn-outline btn-small" onClick={resetCategoryForm}>Annuler</button>}
              <button className="btn btn-primary btn-small" disabled={busy}>
                <Plus size={16} /> {busy ? 'Enregistrement...' : editCategory ? 'Enregistrer la catégorie' : 'Ajouter la catégorie'}
              </button>
            </div>
          </form>

          <div className="manage-list">
            {categories.map(c => (
              <div key={c.id}>
                <span className="manage-icon category-manage-icon"><CategoryIcon category={c} size={18} /></span>
                <b>{c.name}</b>
                <small>{c.parts_count} pièce(s)</small>
                <button onClick={() => startEditCategory(c)} aria-label={`Modifier ${c.name}`}><Edit3 size={15} /></button>
                <button onClick={() => remove('category', c.id)} aria-label={`Supprimer ${c.name}`}><Trash2 size={15} /></button>
              </div>
            ))}
            {!categories.length && <p className="muted small">Aucune catégorie enregistrée.</p>}
          </div>
          <p className="muted small">Une catégorie utilisée par des pièces ne peut pas être supprimée.</p>
        </section>
      </div>
    </>
  );
}
