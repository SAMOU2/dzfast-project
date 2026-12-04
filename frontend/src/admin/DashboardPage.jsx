import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowUpRight, BarChart3, Boxes, CalendarDays,
  CircleAlert, Clock3, Eye, Flame, MessageSquareText, Package, ShoppingCart, Wallet
} from 'lucide-react';
import { api, apiError, imageSrc, money } from '../api';
import { buildSalesDays, formatCompactDzd, niceAxisScale } from '../utils/salesChart';
import useRefetchOnVisible from '../hooks/useRefetchOnVisible';

const orderStatus = {
  nouvelle: 'En attente',
  confirmee: 'Confirmée',
  expediee: 'Expédiée',
  livree: 'Livrée',
  annulee: 'Annulée'
};
const requestStatus = { nouvelle: 'En cours', traitee: 'Traitée' };
const stockStateOf = (qty, threshold) => (Number(qty) === 0 ? 'out' : Number(qty) <= Number(threshold) ? 'low' : 'healthy');
const number = value => new Intl.NumberFormat('fr-DZ').format(Number(value || 0));
const dateLabel = value => value ? new Date(value).toLocaleDateString('fr-FR', { day: '2-digit', month: '2-digit' }) : '—';
const dateTimeLabel = value => value ? new Date(value).toLocaleString('fr-FR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }) : '—';

function SalesChart({ rows }) {
  const maxValue = Math.max(0, ...rows.map(row => row.value));
  const { axisMax, ticks } = niceAxisScale(maxValue);
  const points = rows.map((row, index) => {
    const x = 42 + index * 99;
    const y = axisMax > 0 ? 178 - (row.value / axisMax) * 132 : 178;
    return { ...row, x, y };
  });
  const polyline = points.map(point => `${point.x},${point.y}`).join(' ');
  const area = points.length ? `M ${points[0].x},178 L ${points.map(point => `${point.x},${point.y}`).join(' L ')} L ${points[points.length - 1].x},178 Z` : '';
  const gridY = [46, 79, 112, 145, 178];

  return (
    <div className="dashboard-chart-wrap">
      <div className="dashboard-chart-axis" aria-hidden="true">
        {ticks.map((tick, index) => (
          <span key={gridY[index]} title={money(tick)}>
            {index === 4 ? '0' : axisMax > 0 ? formatCompactDzd(tick) : ''}
          </span>
        ))}
      </div>
      <svg className="dashboard-sales-chart" viewBox="0 0 680 218" role="img" aria-label="Montants commandés en DZD sur les sept derniers jours">
        <defs>
          <linearGradient id="salesAreaFill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#1688ff" stopOpacity=".34" />
            <stop offset="100%" stopColor="#1688ff" stopOpacity=".015" />
          </linearGradient>
        </defs>
        {gridY.map(y => <line key={y} x1="42" x2="636" y1={y} y2={y} className="dashboard-chart-gridline" />)}
        {points.length > 1 && maxValue > 0 && <path d={area} fill="url(#salesAreaFill)" />}
        {points.length > 1 && maxValue > 0 && <polyline points={polyline} className="dashboard-chart-line" />}
        {points.map(point => (
          <g key={point.key} className="dashboard-chart-day">
            <title>{`${point.fullLabel} : ${money(point.value)} · ${number(point.ordersCount)} commande(s)`}</title>
            <circle cx={point.x} cy={point.y} r="16" fill="transparent" />
            <circle cx={point.x} cy={point.y} r={point.value > 0 ? 5.5 : 4.5} className={`dashboard-chart-point${point.value > 0 ? ' has-value' : ''}`} />
            {point.value > 0 && (
              <text x={point.x} y={Math.max(16, point.y - 13)} textAnchor="middle" className="dashboard-chart-value">{money(point.value)}</text>
            )}
            <text x={point.x} y="205" textAnchor="middle" className={`dashboard-chart-label${point.isToday ? ' is-today' : ''}`}>{point.label}</text>
          </g>
        ))}
        {maxValue === 0 && <text x="340" y="110" textAnchor="middle" className="dashboard-chart-empty">Aucune vente enregistrée sur ces 7 jours</text>}
      </svg>
    </div>
  );
}

function MetricCard({ label, value, detail, Icon, tone }) {
  return (
    <article className={`dashboard-metric dashboard-metric-${tone}`}>
      <div className="dashboard-metric-icon"><Icon size={21} strokeWidth={2.1} /></div>
      <div className="dashboard-metric-copy">
        <span>{label}</span>
        <strong>{value}</strong>
        <small>{detail}</small>
      </div>
    </article>
  );
}

export default function DashboardPage() {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [retry, setRetry] = useState(0);
  useRefetchOnVisible(() => setRetry(value => value + 1));

  useEffect(() => {
    let active = true;
    api.get('/admin/dashboard')
      .then(response => { if (active) { setData(response.data); setError(''); } })
      .catch(requestError => { if (active) setError(apiError(requestError)); });
    return () => { active = false; };
  }, [retry]);

  const salesDays = useMemo(() => buildSalesDays(data?.sales_last_7_days || []), [data?.sales_last_7_days]);
  const totalSales7d = salesDays.reduce((sum, day) => sum + day.value, 0);
  const totalOrders7d = salesDays.reduce((sum, day) => sum + day.ordersCount, 0);
  const stock = data?.stock_overview || {
    threshold: data?.low_stock_threshold ?? 5,
    total_parts: data?.parts_total ?? 0,
    total_units: 0,
    healthy: 0,
    low: 0,
    out_of_stock: 0
  };
  const stockParts = data?.stock_parts || data?.low_stock || [];

  if (error) {
    return (
      <div className="dashboard-error-state">
        <CircleAlert size={24} />
        <div><b>Impossible de charger le tableau de bord</b><p>{error}</p></div>
        <button type="button" className="dashboard-retry" onClick={() => setRetry(value => value + 1)}>Réessayer</button>
      </div>
    );
  }

  // Le squelette initial est géré une seule fois par AdminContentSkeleton (évite tout double chargement).
  if (!data) return null;

  return (
    <div className="dashboard-v2">
      <div className="dashboard-heading">
        <div>
          <span className="dashboard-eyebrow">Vue d'ensemble</span>
          <h1>Tableau de bord</h1>
          <p>Suivez l'activité de votre boutique DZFAST.</p>
        </div>
        <div className="dashboard-date-chip"><CalendarDays size={15} /> 7 derniers jours</div>
      </div>

      <section className="dashboard-metric-grid" aria-label="Indicateurs principaux">
        <MetricCard label="Commandes" value={number(data.orders_total)} detail={`${number(data.orders_today)} aujourd'hui`} Icon={ShoppingCart} tone="blue" />
        <MetricCard label="Montant commandé" value={money(data.revenue_total)} detail={`${money(data.revenue_today)} aujourd'hui · hors annulations`} Icon={Wallet} tone="green" />
        <MetricCard label="Pièces en catalogue" value={number(data.parts_total)} detail="Références enregistrées" Icon={Package} tone="purple" />
        <MetricCard label="Commandes en attente" value={number(data.new_orders)} detail="À confirmer" Icon={Clock3} tone="orange" />
      </section>

      <section className="dashboard-main-grid">
        <article className="dashboard-card dashboard-sales-card">
          <div className="dashboard-card-heading">
            <div className="dashboard-card-title"><BarChart3 size={19} /><div><h2>Montants commandés</h2><p>Commandes hors annulations · 7 derniers jours</p></div></div>
            <span className="dashboard-period-chip">7 jours</span>
          </div>
          <SalesChart rows={salesDays} />
          <div className="dashboard-chart-footer"><span>Total sur 7 jours · {number(totalOrders7d)} commande(s)</span><strong>{money(totalSales7d)}</strong></div>
        </article>

        <div className="dashboard-right-stack">
          <article className="dashboard-card">
            <div className="dashboard-card-heading"><div className="dashboard-card-title"><Flame size={19} className="dashboard-fire" /><h2>Produits populaires</h2></div><Link to="/admin/pieces?bestSeller=1">Voir tout <ArrowUpRight size={14} /></Link></div>
            {(data.best_sellers || []).length ? <div className="dashboard-products-list">{data.best_sellers.map((product, index) => (
              <Link to={`/admin/pieces?search=${encodeURIComponent(product.name)}`} className="dashboard-product-row" key={`${product.id}-${product.name}`}>
                <div className="dashboard-product-image">{product.image_url ? <img src={imageSrc(product.image_url)} alt="" loading="lazy" /> : <Boxes size={21} />}</div>
                <div className="dashboard-product-copy"><b>{product.name}</b><small>{number(product.units_sold)} unité(s) commandée(s)</small></div>
                <span className="dashboard-rank">#{index + 1}</span>
              </Link>
            ))}</div> : <p className="dashboard-empty">Les produits les plus vendus apparaîtront après les premières commandes.</p>}
          </article>

          <article className="dashboard-card dashboard-stock-card">
            <div className="dashboard-card-heading"><div className="dashboard-card-title"><Boxes size={18} className="dashboard-warning" /><div><h2>État du stock</h2><p>{number(stock.total_parts)} référence(s) · {number(stock.total_units)} unité(s) au total</p></div></div><Link to="/admin/pieces">Voir tout <ArrowUpRight size={14} /></Link></div>
            <div className="dashboard-stock-summary">
              <Link to="/admin/pieces?stock=healthy" className="dashboard-stock-pill is-healthy"><b>{number(stock.healthy)}</b> En stock (&gt; {number(stock.threshold)})</Link>
              <Link to="/admin/pieces?stock=low" className="dashboard-stock-pill is-low"><b>{number(stock.low)}</b> Faible (1–{number(stock.threshold)})</Link>
              <Link to="/admin/pieces?stock=out" className="dashboard-stock-pill is-out"><b>{number(stock.out_of_stock)}</b> Rupture (0)</Link>
            </div>
            {stockParts.length ? <div className="dashboard-low-stock-list">{stockParts.slice(0, 5).map(product => {
              const state = stockStateOf(product.stock, stock.threshold);
              return <Link to={`/admin/pieces?search=${encodeURIComponent(product.name)}`} className="dashboard-low-stock-row" key={product.id}>
                <span className={`dashboard-stock-dot is-${state}`} />
                <span>{product.name}</span>
                <small className={`dashboard-stock-state is-${state}`}>{state === 'out' ? 'Rupture' : state === 'low' ? 'Faible' : 'En stock'}</small>
                <b className={`is-${state}`}>{number(product.stock)}</b>
              </Link>;
            })}</div> : <p className="dashboard-empty">Aucune pièce au catalogue pour le moment.</p>}
          </article>
        </div>
      </section>

      <section className="dashboard-bottom-grid">
        <article className="dashboard-card dashboard-table-card">
          <div className="dashboard-card-heading"><div className="dashboard-card-title"><ShoppingCart size={19} /><h2>Commandes récentes</h2></div><Link to="/admin/commandes">Voir tout <ArrowUpRight size={14} /></Link></div>
          <div className="dashboard-table-wrap"><table className="dashboard-table"><thead><tr><th>N° commande</th><th>Client</th><th>Montant</th><th>Statut</th><th>Date</th><th /></tr></thead><tbody>
            {(data.latest_orders || []).map(order => <tr key={order.id}>
              <td><b>#{order.id}</b></td><td>{order.first_name} {order.last_name}</td><td>{money(order.total)}</td>
              <td><span className={`dashboard-status dashboard-status-${order.status}`}>{orderStatus[order.status] || order.status}</span></td>
              <td>{dateTimeLabel(order.created_at)}</td><td><Link className="dashboard-view-link" to={`/admin/commandes/${order.id}`} aria-label={`Voir la commande ${order.id}`}><Eye size={15} /></Link></td>
            </tr>)}
          </tbody></table></div>
          {!data.latest_orders?.length && <p className="dashboard-empty">Aucune commande pour le moment.</p>}
        </article>

        <article className="dashboard-card dashboard-table-card">
          <div className="dashboard-card-heading"><div className="dashboard-card-title"><MessageSquareText size={19} /><h2>Demandes de produits</h2></div><Link to="/admin/demandes">Voir tout <ArrowUpRight size={14} /></Link></div>
          <div className="dashboard-requests-list">
            {(data.latest_requests || []).map(request => <div className="dashboard-request-row-v2" key={request.id}>
              <div className="dashboard-request-avatar">{String(request.full_name || '?').trim().charAt(0).toUpperCase()}</div>
              <div className="dashboard-request-copy"><b>{request.part_name}</b><small>{request.full_name} · {dateLabel(request.created_at)}</small></div>
              <span className={`dashboard-status dashboard-status-${request.status === 'nouvelle' ? 'nouvelle' : 'livree'}`}>{requestStatus[request.status] || request.status}</span>
            </div>)}
          </div>
          {!data.latest_requests?.length && <p className="dashboard-empty">Aucune demande récente.</p>}
        </article>
      </section>

      <div className="dashboard-quick-links">
        <Link to="/admin/pieces?nouvelle=1"><Package size={16} /> Ajouter une pièce <ArrowUpRight size={14} /></Link>
        <Link to="/admin/commandes"><ShoppingCart size={16} /> Gérer les commandes <ArrowUpRight size={14} /></Link>
        <Link to="/admin/demandes"><MessageSquareText size={16} /> Voir les demandes <ArrowUpRight size={14} /></Link>
      </div>
    </div>
  );
}
