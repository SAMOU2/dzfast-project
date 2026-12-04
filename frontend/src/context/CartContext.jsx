import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { api, apiError } from '../api';
import { useLanguage } from './LanguageContext';
const CartContext = createContext(null);
const KEY = 'dzfast_cart_v1';
const MAX_PER_PRODUCT = 50;

function readCart() {
  try {
    const stored = JSON.parse(localStorage.getItem(KEY) || '[]');
    return Array.isArray(stored) ? stored.filter(item => Number(item.id) > 0 && Number(item.quantity) > 0).map(item => ({
      id: Number(item.id), name: String(item.name || ''), price: Number(item.price || 0),
      image_url: item.image_url || '', stock: Number.isFinite(Number(item.stock)) ? Number(item.stock) : null,
      quantity: Math.min(MAX_PER_PRODUCT, Math.max(1, Number(item.quantity) || 1))
    })) : [];
  } catch { return []; }
}

export function CartProvider({ children }) {
  const { isArabic } = useLanguage();
  const [items, setItems] = useState(readCart);
  const [notice, setNotice] = useState('');
  const [validationError, setValidationError] = useState('');
  useEffect(() => { localStorage.setItem(KEY, JSON.stringify(items)); }, [items]);
  useEffect(() => { if (!notice) return undefined; const timer = window.setTimeout(() => setNotice(''), 2600); return () => window.clearTimeout(timer); }, [notice]);

  const add = useCallback((part, quantity = 1) => {
    const stock = Math.max(0, Number(part.stock || 0));
    if (stock < 1) { setNotice(isArabic ? 'هذا المنتج غير متوفر حالياً.' : 'Cette pièce est en rupture de stock.'); return false; }
    const requested = Math.max(1, Math.floor(Number(quantity) || 1));
    const found = items.find(item => Number(item.id) === Number(part.id));
    const nextQty = Math.min(stock, MAX_PER_PRODUCT, (found?.quantity || 0) + requested);
    if (found && nextQty === found.quantity) { setNotice(isArabic ? `الكمية المتاحة: ${stock} فقط.` : `Stock disponible : ${stock} unité(s) maximum.`); return false; }
    setItems(current => {
      const existing = current.find(item => Number(item.id) === Number(part.id));
      if (existing) return current.map(item => Number(item.id) === Number(part.id) ? { ...item, name: part.name, price: Number(part.price), stock, quantity: nextQty, image_url: part.image_url || part.images?.[0]?.image_url || item.image_url } : item);
      return [...current, { id: Number(part.id), name: part.name, price: Number(part.price), stock, image_url: part.image_url || part.images?.[0]?.image_url || '', quantity: Math.min(stock, MAX_PER_PRODUCT, requested) }];
    });
    setNotice(isArabic ? `تمت إضافة ${part.name} إلى السلة.` : `${part.name} ajouté au panier.`);
    return true;
  }, [items, isArabic]);

  const setQuantity = useCallback((id, quantity) => {
    const item = items.find(row => Number(row.id) === Number(id));
    if (!item) return;
    if (quantity < 1) { setItems(current => current.filter(row => Number(row.id) !== Number(id))); return; }
    const max = Math.min(MAX_PER_PRODUCT, item.stock == null ? MAX_PER_PRODUCT : Math.max(0, item.stock));
    if (max < 1) { setItems(current => current.filter(row => Number(row.id) !== Number(id))); return; }
    const next = Math.min(max, Math.floor(Number(quantity) || 1));
    if (Number(quantity) > max) setNotice(isArabic ? `الكمية القصوى المتاحة: ${max}.` : `Stock disponible : ${max} unité(s) maximum.`);
    setItems(current => current.map(row => Number(row.id) === Number(id) ? { ...row, quantity: next } : row));
  }, [items, isArabic]);

  const refresh = useCallback(async () => {
    if (!items.length) return { valid: true, items: [] };
    setValidationError('');
    try {
      const { data } = await api.post('/public/cart/validate', { items: items.map(item => ({ part_id: item.id, quantity: item.quantity })) });
      const normalized = (data.items || []).filter(row => row.available).map(row => ({
        id: Number(row.part_id), name: row.name, price: Number(row.price), stock: Number(row.stock),
        image_url: row.image_url || '', quantity: Math.min(Number(row.requested_quantity), Number(row.stock), MAX_PER_PRODUCT)
      })).filter(row => row.quantity > 0);
      setItems(normalized);
      if (!data.valid) {
        const message = data.errors?.join(' ') || 'Le panier a été actualisé selon le stock disponible.';
        setValidationError(message); setNotice(message);
      }
      return { ...data, items: normalized };
    } catch (error) {
      const message = apiError(error);
      setValidationError(message);
      return { valid: false, items, errors: [message] };
    }
  }, [items]);

  const remove = useCallback(id => setItems(current => current.filter(item => Number(item.id) !== Number(id))), []);
  const clear = useCallback(() => { setItems([]); setValidationError(''); }, []);
  const count = items.reduce((sum, item) => sum + item.quantity, 0);
  const subtotal = items.reduce((sum, item) => sum + item.price * item.quantity, 0);
  const value = useMemo(() => ({ items, add, setQuantity, remove, clear, refresh, count, subtotal, notice, validationError, setNotice }), [items, add, setQuantity, remove, clear, refresh, count, subtotal, notice, validationError]);
  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
}
export function useCart() { return useContext(CartContext); }
