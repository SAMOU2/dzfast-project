import { useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Edit3, Images, Plus, Search, Trash2, UploadCloud, X, Box } from 'lucide-react';
import { api, apiError, imageSrc, money } from '../api';
import { optimizeImages } from '../utils/optimizeImage';
import useRefetchOnVisible from '../hooks/useRefetchOnVisible';

// Une pièce nouvellement ajoutée apparaît par défaut dans « Nouveaux produits » (décochable si besoin).
const initial = { brand_id: '', model_id: '', category_id: '', name: '', description: '', price: '', stock: '0', is_new: true, is_best_seller: false };
const imageLimit = 5 * 1024 * 1024;

export default function PartsPage() {
  const [params, setParams] = useSearchParams();
  const [data, setData] = useState({ items: [], total: 0, page: 1, limit: 15 });
  const [brands, setBrands] = useState([]);
  const [models, setModels] = useState([]);
  const [categories, setCategories] = useState([]);
  const urlSearch = params.get('search') || '';
  const urlStock = params.get('stock') || '';
  const urlHighlight = params.get('bestSeller') === '1' ? 'bestSeller' : params.get('new') === '1' ? 'new' : '';
  const urlFilterKey = [urlSearch, urlStock, urlHighlight].join('|');
  const [filters, setFilters] = useState({ search: urlSearch, brand_id: '', category_id: '', stock: urlStock, highlight: urlHighlight });
  const [page, setPage] = useState(1);
  const [syncedUrlKey, setSyncedUrlKey] = useState(urlFilterKey);

  // La page reste montée sous AdminContentSkeleton quand seule la query change (?stock=low -> /admin/pieces).
  // On resynchronise donc les filtres avec l'URL à CHAQUE changement de query (pendant le render, sans requête parasite).
  if (syncedUrlKey !== urlFilterKey) {
    setSyncedUrlKey(urlFilterKey);
    setPage(1);
    setFilters(old => ({ ...old, search: urlSearch, stock: urlStock, highlight: urlHighlight }));
  }
  const [form, setForm] = useState(initial);
  const [editing, setEditing] = useState(null);
  const [photoFile, setPhotoFile] = useState(null);
  const [photoPreview, setPhotoPreview] = useState('');
  const [currentImages, setCurrentImages] = useState([]);
  const [removeIds, setRemoveIds] = useState([]);
  const [modal, setModal] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const load = () => api.get('/admin/parts', { params: { search: filters.search, brand_id: filters.brand_id, category_id: filters.category_id, stock: filters.stock, bestSeller: filters.highlight === 'bestSeller' ? '1' : '', new: filters.highlight === 'new' ? '1' : '', page, limit: 15 } })
    .then(response => setData(response.data)).catch(error => setError(apiError(error)));
  useRefetchOnVisible(load, { enabled: !modal && !busy });

  const initialListLoaded = useRef(false);
  useEffect(() => {
    api.get('/admin/brands').then(response => setBrands(response.data)).catch(() => {});
    api.get('/admin/categories').then(response => setCategories(response.data)).catch(() => {});
    api.get('/admin/models').then(response => setModels(response.data)).catch(() => {});
  }, []);
  useEffect(() => {
    // Premier affichage : chargement immédiat unique (pas de second rechargement 250 ms plus tard).
    if (!initialListLoaded.current) {
      initialListLoaded.current = true;
      load();
      return undefined;
    }
    const timer = setTimeout(load, 250);
    return () => clearTimeout(timer);
  }, [filters, page]);
  useEffect(() => {
    if (params.get('nouvelle') === '1') openNew();
  }, [params]);
  useEffect(() => {
    if (!photoFile) { setPhotoPreview(''); return undefined; }
    const url = URL.createObjectURL(photoFile);
    setPhotoPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [photoFile]);

  const resetMedia = () => {
    setPhotoFile(null);
    setCurrentImages([]);
    setRemoveIds([]);
  };

  const openNew = () => {
    setEditing(null);
    setForm({ ...initial });
    resetMedia();
    setError('');
    setModal(true);
  };

  const openEdit = async id => {
    try {
      const { data: part } = await api.get(`/admin/parts/${id}`);
      setEditing(id);
      setForm({ brand_id: String(part.brand_id), model_id: String(part.model_id), category_id: String(part.category_id), name: part.name || '', description: part.description || '', price: String(part.price), stock: String(part.stock), is_new: !!part.is_new, is_best_seller: !!part.is_best_seller });
      setCurrentImages(part.images || []);
      setPhotoFile(null);
      setRemoveIds([]);
      setError('');
      setModal(true);
    } catch (error) {
      setError(apiError(error));
    }
  };

  const save = async event => {
    event.preventDefault();
    setBusy(true);
    setError('');
    try {
      if (!editing && !photoFile) throw new Error('Ajoutez une photo du produit.');
      if (photoFile && photoFile.size > imageLimit) throw new Error('La photo doit faire 5 Mo maximum.');
      // alpha: true conserve la transparence d'un PNG détouré lors de la conversion WebP (meilleur volume 3D côté client).
      const optimized = photoFile ? await optimizeImages([photoFile], { maxDimension: 1440, quality: 0.86, alpha: true }) : [];
      const formData = new FormData();
      Object.entries(form).forEach(([key, value]) => {
        formData.append(key, typeof value === 'boolean' ? String(value) : value ?? '');
      });
      if (optimized[0]) formData.append('images', optimized[0]);
      const imageIdsToRemove = photoFile ? currentImages.map(image => image.id) : removeIds;
      if (imageIdsToRemove.length) formData.append('remove_image_ids', imageIdsToRemove.join(','));

      if (editing) await api.put(`/admin/parts/${editing}`, formData);
      else await api.post('/admin/parts', formData);
      setModal(false);
      await load();
    } catch (error) {
      setError(apiError(error));
    } finally {
      setBusy(false);
    }
  };

  const remove = async id => {
    if (!confirm('Supprimer définitivement cette pièce et ses médias ?')) return;
    try {
      await api.delete(`/admin/parts/${id}`);
      await load();
    } catch (error) {
      setError(apiError(error));
    }
  };

  const resetFilters = () => {
    setFilters({ search: '', brand_id: '', category_id: '', stock: '', highlight: '' });
    setPage(1);
    if (params.toString()) setParams({}, { replace: true });
  };

  const visibleModels = models.filter(model => !form.brand_id || String(model.brand_id) === String(form.brand_id));
  const activeCurrentImages = currentImages.filter(image => !removeIds.includes(image.id));
  const lowStockThreshold = Number(data.low_stock_threshold ?? 5);
  const newProductDays = Number(data.new_product_days ?? 30);
  const catalogTotal = Number(data.catalog_total ?? data.total);
  const hasActiveFilters = Boolean(filters.search || filters.brand_id || filters.category_id || filters.stock || filters.highlight);
  const stockFilterLabel = filters.stock === 'healthy'
    ? `En stock (> ${lowStockThreshold})`
    : filters.stock === 'low' ? `Stock faible (1 à ${lowStockThreshold})`
      : filters.stock === 'out' ? 'Rupture (0)' : filters.stock === 'available' ? 'Disponible (> 0)' : '';

  return <>
    <div className="admin-page-heading">
      <div><span className="eyebrow">Catalogue</span><h1>Pièces</h1><p>{hasActiveFilters ? `${data.total} pièce(s) affichée(s) sur ${catalogTotal} au catalogue` : `${data.total} pièce(s) dans le catalogue`}</p></div>
      <button className="btn btn-primary" onClick={openNew}><Plus size={17}/> Ajouter une pièce</button>
    </div>
    {error && !modal && <div className="alert error">{error}</div>}

    <section className="admin-panel">
      <div className="admin-filterbar">
        <label className="admin-search"><Search size={17}/><input placeholder="Rechercher une pièce..." value={filters.search} onChange={event => { setFilters(old => ({ ...old, search: event.target.value })); setPage(1); }}/></label>
        <select aria-label="Filtrer par marque" value={filters.brand_id} onChange={event => { setFilters(old => ({ ...old, brand_id: event.target.value })); setPage(1); }}><option value="">Toutes les marques</option>{brands.map(brand => <option key={brand.id} value={brand.id}>{brand.name}</option>)}</select>
        <select aria-label="Filtrer par catégorie" value={filters.category_id} onChange={event => { setFilters(old => ({ ...old, category_id: event.target.value })); setPage(1); }}><option value="">Toutes les catégories</option>{categories.map(category => <option key={category.id} value={category.id}>{category.name}</option>)}</select>
        <select aria-label="Filtrer par stock" value={filters.stock} onChange={event => { setFilters(old => ({ ...old, stock: event.target.value })); setPage(1); }}><option value="">Tout le stock</option><option value="healthy">En stock (&gt; {lowStockThreshold})</option><option value="low">Stock faible (1 à {lowStockThreshold})</option><option value="out">Rupture (0)</option></select>
        <select aria-label="Filtrer par mise en avant" value={filters.highlight} onChange={event => { setFilters(old => ({ ...old, highlight: event.target.value })); setPage(1); }}><option value="">Toutes les mises en avant</option><option value="new">Nouveaux produits</option><option value="bestSeller">Meilleures ventes</option></select>
      </div>
      {hasActiveFilters && <div className="parts-active-filters">
        <div>
          <span>Filtres actifs :</span>
          {filters.search && <span className="parts-filter-chip">Recherche « {filters.search} »</span>}
          {filters.brand_id && <span className="parts-filter-chip">{brands.find(b => String(b.id) === String(filters.brand_id))?.name || 'Marque'}</span>}
          {filters.category_id && <span className="parts-filter-chip">{categories.find(c => String(c.id) === String(filters.category_id))?.name || 'Catégorie'}</span>}
          {stockFilterLabel && <span className="parts-filter-chip">{stockFilterLabel}</span>}
          {filters.highlight && <span className="parts-filter-chip">{filters.highlight === 'bestSeller' ? 'Meilleures ventes (ventes réelles + sélection)' : 'Nouveaux produits'}</span>}
        </div>
        <button type="button" className="btn btn-outline btn-small" onClick={resetFilters}><X size={14}/> Réinitialiser les filtres</button>
      </div>}
      <div className="table-wrap"><table><thead><tr><th>Photo</th><th>Pièce</th><th>Modèle</th><th>Catégorie</th><th>Prix</th><th>Stock</th><th>Aperçu</th><th>Actions</th></tr></thead>
        <tbody>{data.items.map(part => <tr key={part.id}>
          <td><div className="table-thumb">{part.image_url ? <img src={imageSrc(part.image_url)} alt=""/> : <span>DZ</span>}</div></td>
          <td><b>{part.name}</b><small>{part.brand_name}</small>{(!!part.is_new || !!part.is_recent || !!part.is_best_seller || Number(part.units_sold) > 0) && <div className="part-media-flags part-row-flags">{(!!part.is_new || !!part.is_recent) && <span className="is-new-flag" title={part.is_recent ? `Ajoutée depuis moins de ${newProductDays} jours (automatique)${part.is_new ? ' + épinglée' : ''}` : 'Épinglée manuellement comme nouveauté'}>Nouveau</span>}{(!!part.is_best_seller || Number(part.units_sold) > 0) && <span className="is-best-flag" title={Number(part.units_sold) > 0 ? `${part.units_sold} unité(s) vendue(s) hors annulations` : 'Mis en avant manuellement'}>Meilleure vente{Number(part.units_sold) > 0 ? ` · ${part.units_sold} vendue(s)` : ''}</span>}</div>}</td><td>{part.model_name}</td><td>{part.category_name}</td><td>{money(part.price)}</td>
          <td><span className={part.stock <= lowStockThreshold ? 'stock-warning' : ''}>{part.stock}{part.stock <= lowStockThreshold ? ' · Faible' : ''}</span></td>
          <td>{part.image_url ? <span className="part-media-flags"><span><Box size={14}/> Vue interactive</span></span> : <small>Sans photo</small>}</td>
          <td><div className="table-actions"><button onClick={() => openEdit(part.id)} aria-label="Modifier"><Edit3 size={16}/></button><button onClick={() => remove(part.id)} aria-label="Supprimer"><Trash2 size={16}/></button></div></td>
        </tr>)}</tbody></table></div>
      {!data.items.length && (hasActiveFilters && catalogTotal > 0 ? <div className="empty-state parts-empty-filtered">
        <b>Aucune pièce ne correspond {stockFilterLabel ? `au filtre « ${stockFilterLabel} »` : 'à ces filtres'}.</b>
        <p>Votre catalogue contient bien <strong>{catalogTotal} pièce(s)</strong>{filters.stock === 'low' ? `, mais aucune n’a un stock entre 1 et ${lowStockThreshold}.` : filters.stock === 'healthy' ? `, mais aucune n’a un stock supérieur à ${lowStockThreshold}.` : filters.stock === 'out' ? ' et aucune n’est en rupture de stock.' : '.'}</p>
        <button type="button" className="btn btn-primary btn-small" onClick={resetFilters}>Voir toutes les pièces ({catalogTotal})</button>
      </div> : <p className="empty-state">Aucune pièce trouvée.</p>)}
      {data.total > data.limit && <div className="admin-pagination"><span>{data.total} pièce(s) · Page {data.page}</span><div><button className="btn btn-outline btn-small" disabled={page <= 1} onClick={() => setPage(value => value - 1)}>Précédent</button><button className="btn btn-outline btn-small" disabled={page * data.limit >= data.total} onClick={() => setPage(value => value + 1)}>Suivant</button></div></div>}
    </section>

    {modal && <div className="modal-backdrop"><div className="modal-card modal-wide">
      <button className="modal-close" type="button" onClick={() => setModal(false)} aria-label="Fermer"><X/></button>
      <div className="modal-title"><span className="eyebrow">Catalogue · Photo interactive</span><h2>{editing ? 'Modifier la pièce' : 'Ajouter une pièce'}</h2></div>
      <form onSubmit={save} className="admin-form">
        <div className="admin-form-grid three">
          <label>Marque<select required value={form.brand_id} onChange={event => setForm(old => ({ ...old, brand_id: event.target.value, model_id: '' }))}><option value="">Choisir</option>{brands.map(brand => <option key={brand.id} value={brand.id}>{brand.name}</option>)}</select></label>
          <label>Modèle<select required value={form.model_id} onChange={event => setForm(old => ({ ...old, model_id: event.target.value }))}><option value="">Choisir</option>{visibleModels.map(model => <option key={model.id} value={model.id}>{model.name}</option>)}</select></label>
          <label>Catégorie<select required value={form.category_id} onChange={event => setForm(old => ({ ...old, category_id: event.target.value }))}><option value="">Choisir</option>{categories.map(category => <option key={category.id} value={category.id}>{category.name}</option>)}</select></label>
        </div>
        <label>Nom de la pièce<input required value={form.name} onChange={event => setForm(old => ({ ...old, name: event.target.value }))}/></label>
        <label>Description<textarea rows="3" value={form.description || ''} onChange={event => setForm(old => ({ ...old, description: event.target.value }))}/></label>
        <div className="admin-form-grid two">
          <label>Prix (DZD)<input type="number" required min="0" step="1" value={form.price} onChange={event => setForm(old => ({ ...old, price: event.target.value }))}/></label>
          <label>Stock<input type="number" required min="0" step="1" value={form.stock} onChange={event => setForm(old => ({ ...old, stock: event.target.value }))}/></label>
        </div>

        <fieldset className="part-visibility-box">
          <legend>Mise en avant sur la page d’accueil</legend>
          <label className={`part-visibility-option${form.is_new ? ' is-checked' : ''}`}>
            <input type="checkbox" checked={!!form.is_new} onChange={event => setForm(old => ({ ...old, is_new: event.target.checked }))}/>
            <span><b>Nouveau produit</b><small>Automatique pendant {newProductDays} jours après l’ajout ; coché = conservé au-delà</small></span>
          </label>
          <label className={`part-visibility-option${form.is_best_seller ? ' is-checked' : ''}`}>
            <input type="checkbox" checked={!!form.is_best_seller} onChange={event => setForm(old => ({ ...old, is_best_seller: event.target.checked }))}/>
            <span><b>Meilleure vente</b><small>Affiché dans « Les plus vendus » sur l’accueil</small></span>
          </label>
        </fieldset>

        <section className="media-admin-section">
          <div className="media-admin-heading"><Images size={18}/><div><b>Photo principale du produit</b><small>Une seule image JPG, PNG ou WebP · 5 Mo maximum · Fond uni conseillé</small></div></div>
          <label className="upload-zone"><UploadCloud size={22}/><span>{photoFile ? photoFile.name : 'Choisir une photo du produit'}</span><small>Une seule photo · L’affichage interactif sera appliqué automatiquement dans la boutique.</small><input type="file" accept="image/jpeg,image/png,image/webp" onChange={event => setPhotoFile(event.target.files?.[0] || null)}/></label>
          {(photoPreview || activeCurrentImages[0]) && <div className="image-preview-grid">{photoPreview ? <div><img src={photoPreview} alt="Aperçu de la photo sélectionnée"/></div> : <div><img src={imageSrc(activeCurrentImages[0].image_url)} alt="Photo actuelle"/></div>}</div>}
          {photoFile && <p className="muted small">{(photoFile.size / (1024 * 1024)).toFixed(2)} Mo · Cette image sera affichée dans la fiche produit.</p>}
          {currentImages.length > 0 && photoFile && <p className="muted small">La photo actuelle sera remplacée lorsque tu enregistreras la pièce.</p>}
        </section>

        <section className="media-admin-section photo-interaction-note">
          <div className="media-admin-heading"><Box size={18}/><div><b>Affichage interactif gratuit</b><small>Aucun service externe, aucune clé API et aucun fichier 3D à fournir.</small></div></div>
          <p className="muted small">La boutique affiche directement cette photo en rotation 3D à 360° manipulable à la main (glisser pour tourner, molette ou pincement pour zoomer), sans onglets ni boutons. Les anciens modèles GLB ou séquences 360° déjà enregistrés restent prioritaires.</p>
        </section>

        {error && <div className="alert error">{error}</div>}
        <div className="form-actions"><button type="button" className="btn btn-outline" onClick={() => setModal(false)}>Annuler</button><button className="btn btn-primary" disabled={busy}>{busy ? 'Enregistrement...' : editing ? 'Enregistrer les modifications' : 'Enregistrer la pièce'}</button></div>
      </form>
    </div></div>}
  </>;
}
