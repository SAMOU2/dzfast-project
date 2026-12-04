import { useEffect, useRef, useState } from 'react';
import { Pencil, Plus, Save, Trash2, UploadCloud, X } from 'lucide-react';
import { api, apiError, imageSrc } from '../api';
import { useAuth } from '../context/AuthContext';

const BANNER_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
const MAX_BANNER_BYTES = 5 * 1024 * 1024;
const EMPTY_BANNER = { title: '', link_url: '', is_active: true };

function validateBannerFile(file) {
  if (!file) return '';
  if (!BANNER_TYPES.includes(file.type)) {
    return "Format non supporté : choisissez une image JPG, PNG ou WebP.";
  }
  if (file.size > MAX_BANNER_BYTES) {
    return `Image trop lourde (${(file.size / (1024 * 1024)).toFixed(1)} Mo) : 5 Mo maximum.`;
  }
  return '';
}

export default function SettingsPage() {
  const { admin, applySession } = useAuth();
  const [rates, setRates] = useState([]);
  const [banners, setBanners] = useState([]);
  const [admins, setAdmins] = useState([]);
  const [bannerForm, setBannerForm] = useState(EMPTY_BANNER);
  const [bannerFile, setBannerFile] = useState(null);
  const [bannerPreview, setBannerPreview] = useState('');
  const [editingBannerId, setEditingBannerId] = useState(null);
  const [bannerBusy, setBannerBusy] = useState(false);
  const [bannerError, setBannerError] = useState('');
  const [bannerMessage, setBannerMessage] = useState('');
  const [newAdmin, setNewAdmin] = useState({ name: '', email: '', password: '' });
  const [passwordForm, setPasswordForm] = useState({ current_password: '', new_password: '' });
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const bannerFileInputRef = useRef(null);
  const bannerFeedbackRef = useRef(null);
  const bannerPanelRef = useRef(null);

  const load = async () => {
    try {
      const [r, b] = await Promise.all([
        api.get('/admin/settings/delivery-rates'),
        api.get('/admin/settings/banners')
      ]);
      setRates(r.data);
      setBanners(b.data);
      if (admin?.role === 'superadmin') {
        const a = await api.get('/admin/admins');
        setAdmins(a.data);
      }
      setError('');
    } catch (e) {
      setError(apiError(e));
    }
  };

  useEffect(() => { load(); }, []);

  useEffect(() => {
    if (!bannerFile) { setBannerPreview(''); return undefined; }
    const url = URL.createObjectURL(bannerFile);
    setBannerPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [bannerFile]);

  useEffect(() => {
    if (bannerError || bannerMessage) {
      bannerFeedbackRef.current?.scrollIntoView?.({ block: 'nearest', behavior: 'smooth' });
    }
  }, [bannerError, bannerMessage]);

  const updateRate = (id, key, value) => setRates(rates.map(r => (r.id === id ? { ...r, [key]: value } : r)));

  const saveRates = async () => {
    setBusy(true); setError(''); setMessage('');
    try {
      await api.put('/admin/settings/delivery-rates', {
        rates: rates.map(r => ({ id: r.id, home_fee: Number(r.home_fee), stopdesk_fee: Number(r.stopdesk_fee) }))
      });
      setMessage('Tarifs de livraison enregistrés.');
    } catch (e) { setError(apiError(e)); } finally { setBusy(false); }
  };

  const resetBannerForm = () => {
    setBannerForm(EMPTY_BANNER);
    setBannerFile(null);
    setEditingBannerId(null);
    if (bannerFileInputRef.current) bannerFileInputRef.current.value = '';
  };

  const pickBannerFile = (event) => {
    const file = event.target.files?.[0] || null;
    setBannerMessage('');
    const problem = validateBannerFile(file);
    if (problem) {
      setBannerError(problem);
      setBannerFile(null);
      event.target.value = '';
      return;
    }
    setBannerError('');
    setBannerFile(file);
  };

  const startEditBanner = (banner) => {
    setEditingBannerId(banner.id);
    setBannerForm({ title: banner.title || '', link_url: banner.link_url || '', is_active: Boolean(banner.is_active) });
    setBannerFile(null);
    if (bannerFileInputRef.current) bannerFileInputRef.current.value = '';
    setBannerError('');
    setBannerMessage(`Modification de « ${banner.title} » : sans nouvelle image, l'image actuelle est conservée.`);
    bannerPanelRef.current?.scrollIntoView?.({ block: 'nearest', behavior: 'smooth' });
  };

  const saveBanner = async (event) => {
    event.preventDefault();
    const problem = validateBannerFile(bannerFile);
    setBannerError(problem);
    setBannerMessage('');
    if (problem) return;
    if (!bannerForm.title.trim()) {
      setBannerError('Titre de bannière obligatoire.');
      return;
    }
    setBannerBusy(true);
    try {
      const fd = new FormData();
      Object.entries(bannerForm).forEach(([k, v]) => fd.append(k, String(v)));
      if (bannerFile) fd.append('image', bannerFile);
      if (editingBannerId) {
        await api.put(`/admin/settings/banners/${editingBannerId}`, fd);
      } else {
        await api.post('/admin/settings/banners', fd);
      }
      const wasEditing = Boolean(editingBannerId);
      resetBannerForm();
      setBannerMessage(wasEditing ? 'Bannière modifiée et visible selon son statut.' : 'Bannière ajoutée sur la page d’accueil.');
      await load();
    } catch (e) {
      // Le formulaire et l'image choisie sont conservés pour permettre de corriger sans tout ressaisir.
      setBannerError(apiError(e));
    } finally {
      setBannerBusy(false);
    }
  };

  const toggleBanner = async (banner) => {
    setBannerError(''); setBannerMessage('');
    try {
      const fd = new FormData();
      fd.append('title', banner.title);
      fd.append('link_url', banner.link_url || '');
      fd.append('is_active', String(!banner.is_active));
      fd.append('sort_order', String(banner.sort_order || 0));
      await api.put(`/admin/settings/banners/${banner.id}`, fd);
      await load();
      setBannerMessage(banner.is_active ? 'Bannière masquée de l’accueil.' : 'Bannière activée sur l’accueil.');
    } catch (e) { setBannerError(apiError(e)); }
  };

  const deleteBanner = async (id) => {
    if (!confirm('Supprimer cette bannière ?')) return;
    setBannerError(''); setBannerMessage('');
    try {
      await api.delete(`/admin/settings/banners/${id}`);
      if (editingBannerId === id) resetBannerForm();
      await load();
      setBannerMessage('Bannière supprimée.');
    } catch (e) { setBannerError(apiError(e)); }
  };

  const createAdmin = async (e) => {
    e.preventDefault(); setBusy(true); setError(''); setMessage('');
    try {
      await api.post('/admin/admins', newAdmin);
      setNewAdmin({ name: '', email: '', password: '' });
      await load();
      setMessage('Compte administrateur créé.');
    } catch (e) { setError(apiError(e)); } finally { setBusy(false); }
  };

  const deleteAdmin = async (id) => {
    if (!confirm('Supprimer ce compte administrateur ?')) return;
    try {
      await api.delete(`/admin/admins/${id}`);
      await load();
    } catch (e) { setError(apiError(e)); }
  };

  const changePassword = async (e) => {
    e.preventDefault(); setError(''); setMessage('');
    try {
      const r = await api.patch('/admin/auth/password', passwordForm);
      if (r.data.token) applySession(r.data);
      setMessage(r.data.message);
      setPasswordForm({ current_password: '', new_password: '' });
    } catch (e) { setError(apiError(e)); } finally { setBusy(false); }
  };

  const editingBanner = banners.find(b => b.id === editingBannerId);
  const currentBannerImage = editingBanner?.image_url ? imageSrc(editingBanner.image_url) : '';

  return (
    <>
      <div className="admin-page-heading">
        <div>
          <span className="eyebrow">Configuration</span>
          <h1>Réglages</h1>
          <p>Tarifs par wilaya, bannières et accès administrateurs.</p>
        </div>
        <button type="button" className="btn btn-primary" onClick={saveRates} disabled={busy}>
          <Save size={16} /> Enregistrer les tarifs
        </button>
      </div>
      {error && <div className="alert error" role="alert">{error}</div>}
      {message && <div className="alert success" role="status">{message}</div>}

      <section className="admin-panel rates-panel">
        <div className="panel-heading">
          <div>
            <h2>Frais de livraison par wilaya (DZD)</h2>
            <p className="muted">Les frais sont appliqués selon le mode choisi par le client.</p>
          </div>
          <span className="count-chip">{rates.length} wilayas</span>
        </div>
        <div className="rates-table">
          <div className="rates-header"><span>Wilaya</span><span>À domicile</span><span>Stopdesk</span></div>
          {rates.map(r => (
            <div className="rate-row" key={r.id}>
              <b><small>{r.code}</small> {r.wilaya_name}</b>
              <input aria-label={`Frais domicile ${r.wilaya_name}`} type="number" min="0" value={r.home_fee} onChange={e => updateRate(r.id, 'home_fee', e.target.value)} />
              <input aria-label={`Frais Stopdesk ${r.wilaya_name}`} type="number" min="0" value={r.stopdesk_fee} onChange={e => updateRate(r.id, 'stopdesk_fee', e.target.value)} />
            </div>
          ))}
        </div>
      </section>

      <div className="settings-grid">
        <section className="admin-panel" ref={bannerPanelRef}>
          <div className="panel-heading">
            <h2>Bannières de l’accueil</h2>
            <span className="count-chip">{banners.length}</span>
          </div>
          <div ref={bannerFeedbackRef}>
            {bannerError && <div className="alert error banner-feedback" role="alert">{bannerError}</div>}
            {bannerMessage && <div className="alert success banner-feedback" role="status">{bannerMessage}</div>}
          </div>
          <form onSubmit={saveBanner} className="admin-form banner-form">
            <label>
              Titre
              <input
                required
                maxLength={180}
                value={bannerForm.title}
                onChange={e => setBannerForm(p => ({ ...p, title: e.target.value }))}
                placeholder="Titre de la bannière"
              />
            </label>
            <label>
              Lien (facultatif)
              <input
                maxLength={500}
                value={bannerForm.link_url}
                onChange={e => setBannerForm(p => ({ ...p, link_url: e.target.value }))}
                placeholder="/catalog?new=1"
              />
              <small className="banner-link-hint">Ex. : /catalog?new=1 · /catalog?search=batterie · /demande (vide = /catalog).</small>
            </label>
            {(bannerPreview || currentBannerImage) && (
              <div className="banner-form-preview">
                <img src={bannerPreview || currentBannerImage} alt="Aperçu de la bannière" />
                <span>{bannerPreview ? bannerForm.title || 'Aperçu du titre' : 'Image actuelle'}</span>
              </div>
            )}
            <label className="upload-zone compact-upload">
              <UploadCloud size={20} />
              <span>{bannerFile ? `${bannerFile.name} (${(bannerFile.size / (1024 * 1024)).toFixed(2)} Mo)` : 'Ajouter une image'}</span>
              <input
                ref={bannerFileInputRef}
                type="file"
                aria-label="Image de la bannière"
                accept="image/png,image/jpeg,image/webp"
                onChange={pickBannerFile}
              />
            </label>
            <small className="banner-upload-hint">JPG, PNG ou WebP · 5 Mo max · format large conseillé (~1160 × 180 px).</small>
            <label className="checkbox-label">
              <input
                type="checkbox"
                checked={bannerForm.is_active}
                onChange={e => setBannerForm(p => ({ ...p, is_active: e.target.checked }))}
              />
              Bannière active
            </label>
            <div className="banner-form-actions">
              <button type="submit" className="btn btn-primary btn-small" disabled={bannerBusy}>
                {editingBannerId ? <Save size={15} /> : <Plus size={15} />}
                {bannerBusy ? 'Enregistrement…' : editingBannerId ? 'Enregistrer les modifications' : 'Ajouter une bannière'}
              </button>
              {editingBannerId && (
                <button type="button" className="btn btn-outline btn-small" disabled={bannerBusy} onClick={() => { resetBannerForm(); setBannerError(''); setBannerMessage(''); }}>
                  <X size={15} /> Annuler
                </button>
              )}
            </div>
          </form>
          <div className="banner-list">
            {banners.map(b => (
              <div key={b.id} className="banner-item">
                {b.image_url ? <img src={imageSrc(b.image_url)} alt="" /> : <div className="banner-thumb">DZ</div>}
                <div>
                  <b>{b.title}</b>
                  <small>{b.is_active ? 'Active' : 'Désactivée'}{b.link_url ? ` · ${b.link_url}` : ''}</small>
                </div>
                <button type="button" className="btn btn-outline btn-small" onClick={() => toggleBanner(b)}>
                  {b.is_active ? 'Désactiver' : 'Activer'}
                </button>
                <button type="button" className="btn btn-outline btn-small" aria-label={`Modifier ${b.title}`} onClick={() => startEditBanner(b)}>
                  <Pencil size={13} /> Modifier
                </button>
                <button type="button" className="icon-danger" aria-label={`Supprimer ${b.title}`} onClick={() => deleteBanner(b.id)}>
                  <Trash2 size={16} />
                </button>
              </div>
            ))}
          </div>
        </section>

        <div className="settings-stack">
          <section className="admin-panel">
            <h2>Changer mon mot de passe</h2>
            <form onSubmit={changePassword} className="admin-form">
              <label>
                Mot de passe actuel
                <input type="password" required value={passwordForm.current_password} onChange={e => setPasswordForm(p => ({ ...p, current_password: e.target.value }))} />
              </label>
              <label>
                Nouveau mot de passe
                <input type="password" required minLength="10" value={passwordForm.new_password} onChange={e => setPasswordForm(p => ({ ...p, new_password: e.target.value }))} />
                <small>10 caractères minimum.</small>
              </label>
              <button type="submit" className="btn btn-outline btn-small" disabled={busy}>Modifier le mot de passe</button>
            </form>
          </section>

          {admin?.role === 'superadmin' && (
            <section className="admin-panel">
              <div className="panel-heading">
                <h2>Comptes admin</h2>
                <span className="count-chip">{admins.length}</span>
              </div>
              <form className="admin-form" onSubmit={createAdmin}>
                <label>Nom<input required value={newAdmin.name} onChange={e => setNewAdmin(p => ({ ...p, name: e.target.value }))} /></label>
                <label>E-mail<input required type="email" value={newAdmin.email} onChange={e => setNewAdmin(p => ({ ...p, email: e.target.value }))} /></label>
                <label>Mot de passe<input required minLength="10" type="password" value={newAdmin.password} onChange={e => setNewAdmin(p => ({ ...p, password: e.target.value }))} /><small>10 caractères minimum.</small></label>
                <button type="submit" className="btn btn-primary btn-small" disabled={busy}><Plus size={15} /> Ajouter un admin</button>
              </form>
              <div className="admin-account-list">
                {admins.map(a => (
                  <div key={a.id}>
                    <div><b>{a.name}</b><small>{a.email} · {a.role === 'superadmin' ? 'Superadmin' : 'Admin'}</small></div>
                    {a.role !== 'superadmin' && (
                      <button type="button" className="icon-danger" aria-label={`Supprimer ${a.name}`} onClick={() => deleteAdmin(a.id)}>
                        <Trash2 size={16} />
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </section>
          )}
        </div>
      </div>
    </>
  );
}
