import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { supabase } from '../../lib/supabase';
import { getDeadlineMeta } from '../../lib/dateUtils';

function toLocalMonthKey(dateInput) {
  const d = new Date(dateInput);
  if (Number.isNaN(d.getTime())) return '';
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

function getRecentMonths(count) {
  const now = new Date();
  const months = [];
  for (let i = count - 1; i >= 0; i -= 1) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
    const label = d.toLocaleString('en-US', { month: 'short', year: '2-digit' });
    months.push({ key, label });
  }
  return months;
}

function formatCompactPhp(val) {
  const num = Number(val) || 0;
  if (num >= 1000) {
    const k = num / 1000;
    return `₱${Number.isInteger(k) ? k : k.toFixed(1)}k`;
  }
  return `₱${num.toLocaleString()}`;
}

export default function AdminDashboard() {
  const [loading, setLoading] = useState(true);
  const [monthRange, setMonthRange] = useState(6);
  const [hoveredRevIdx, setHoveredRevIdx] = useState(null);
  const [hoveredCountIdx, setHoveredCountIdx] = useState(null);

  const [rawOrders, setRawOrders] = useState([]);
  const [rawCosts, setRawCosts] = useState([]);

  const [stats, setStats] = useState({
    totalVisits: 0,
    uniqueVisitors: 0,
    visitsToday: 0,
    topPages: [],
    totalSales: 0,
    totalCosts: 0,
    netMoney: 0,
    thisMonthCosts: 0,
    thisMonthCount: 0,
    thisMonthPaidCount: 0,
    thisMonthUnpaidCount: 0,
    thisMonthPaidValue: 0,
    unpaidValue: 0,
    paidCount: 0,
    unpaidCount: 0,
    costsCount: 0,
    overdueCount: 0,
    dueTodayCount: 0,
    dueSoonCount: 0,
    activeDeadlineCount: 0,
    upcomingDeadlines: [],
    bestSellers: [],
    recentOrders: [],
  });

  useEffect(() => {
    const loadAnalytics = async () => {
      setLoading(true);

      const [
        { count: totalVisits, data: visitRows },
        { data: commissions },
        { data: costs },
      ] = await Promise.all([
        supabase
          .from('page_visits')
          .select('page_path, visitor_id, visited_at', { count: 'exact' })
          .order('visited_at', { ascending: false })
          .limit(5000),
        supabase
          .from('commissions')
          .select('*')
          .order('created_at', { ascending: false }),
        supabase
          .from('costs')
          .select('*')
          .order('cost_date', { ascending: false }),
      ]);

      const visits = visitRows || [];
      const orders = commissions || [];
      const expenses = costs || [];

      setRawOrders(orders);
      setRawCosts(expenses);

      const todayStr = new Date().toISOString().slice(0, 10);
      const currentMonthKey = toLocalMonthKey(new Date());

      const uniqueSet = new Set();
      const pageCounts = {};
      let visitsToday = 0;

      visits.forEach((v) => {
        uniqueSet.add(v.visitor_id);
        pageCounts[v.page_path] = (pageCounts[v.page_path] || 0) + 1;
        if (v.visited_at?.slice(0, 10) === todayStr) {
          visitsToday += 1;
        }
      });

      const topPages = Object.entries(pageCounts)
        .map(([path, count]) => ({ path, count }))
        .sort((a, b) => b.count - a.count)
        .slice(0, 6);

      let totalSales = 0;
      let unpaidValue = 0;
      let paidCount = 0;
      let unpaidCount = 0;
      let thisMonthCount = 0;
      let thisMonthPaidCount = 0;
      let thisMonthUnpaidCount = 0;
      let thisMonthPaidValue = 0;
      let overdueCount = 0;
      let dueTodayCount = 0;
      let dueSoonCount = 0;
      const upcomingDeadlinesList = [];
      const sellerMap = {};

      orders.forEach((order) => {
        const amt = Number(order.total_amount) || 0;
        const orderMonth = toLocalMonthKey(order.created_at);

        if (order.deadline) {
          const dl = getDeadlineMeta(order.deadline, order.work_status);
          if (dl && !dl.isDone) {
            upcomingDeadlinesList.push({ ...order, dl });
            if (dl.urgency === 'overdue') overdueCount += 1;
            else if (dl.urgency === 'today') dueTodayCount += 1;
            else if (dl.urgency === 'soon') dueSoonCount += 1;
          }
        }

        if (orderMonth === currentMonthKey) {
          thisMonthCount += 1;
          if (order.payment_status === 'paid') {
            thisMonthPaidCount += 1;
            thisMonthPaidValue += amt;
          } else if (order.payment_status === 'unpaid') {
            thisMonthUnpaidCount += 1;
          }
        }

        if (order.payment_status === 'paid') {
          totalSales += amt;
          paidCount += 1;

          if (Array.isArray(order.items) && order.items.length > 0) {
            order.items.forEach((item) => {
              const key = item.title || 'Unknown';
              if (!sellerMap[key]) sellerMap[key] = { name: key, qty: 0, revenue: 0 };
              const q = Number(item.quantity) || 1;
              sellerMap[key].qty += q;
              sellerMap[key].revenue += (Number(item.price) || 0) * q;
            });
          } else {
            const key = order.tag || 'Custom';
            if (!sellerMap[key]) sellerMap[key] = { name: key, qty: 0, revenue: 0 };
            sellerMap[key].qty += 1;
            sellerMap[key].revenue += amt;
          }
        } else if (order.payment_status === 'unpaid') {
          unpaidValue += amt;
          unpaidCount += 1;
        }
      });

      upcomingDeadlinesList.sort((a, b) => a.deadline.localeCompare(b.deadline));

      let totalCosts = 0;
      let thisMonthCosts = 0;
      expenses.forEach((exp) => {
        const amt = Number(exp.amount) || 0;
        totalCosts += amt;
        if (exp.cost_date?.slice(0, 7) === currentMonthKey) {
          thisMonthCosts += amt;
        }
      });

      const bestSellers = Object.values(sellerMap)
        .sort((a, b) => b.qty - a.qty || b.revenue - a.revenue)
        .slice(0, 8);

      setStats({
        totalVisits: totalVisits || visits.length,
        uniqueVisitors: uniqueSet.size,
        visitsToday,
        topPages,
        totalSales,
        totalCosts,
        netMoney: totalSales - totalCosts,
        thisMonthCosts,
        thisMonthCount,
        thisMonthPaidCount,
        thisMonthUnpaidCount,
        thisMonthPaidValue,
        unpaidValue,
        paidCount,
        unpaidCount,
        costsCount: expenses.length,
        overdueCount,
        dueTodayCount,
        dueSoonCount,
        activeDeadlineCount: upcomingDeadlinesList.length,
        upcomingDeadlines: upcomingDeadlinesList.slice(0, 6),
        bestSellers,
        recentOrders: orders.slice(0, 6),
      });

      setLoading(false);
    };

    loadAnalytics();
  }, []);

  if (loading) {
    return (
      <div className="card">
        <p>Loading analytics...</p>
      </div>
    );
  }

  const months = getRecentMonths(monthRange);
  const monthlyData = months.map((m) => {
    let paidRevenue = 0;
    let unpaidRevenue = 0;
    let totalOrders = 0;
    let paidOrders = 0;
    let unpaidOrders = 0;
    let costTotal = 0;

    rawOrders.forEach((o) => {
      if (toLocalMonthKey(o.created_at) === m.key) {
        const amt = Number(o.total_amount) || 0;
        totalOrders += 1;
        if (o.payment_status === 'paid') {
          paidRevenue += amt;
          paidOrders += 1;
        } else if (o.payment_status === 'unpaid') {
          unpaidRevenue += amt;
          unpaidOrders += 1;
        }
      }
    });

    rawCosts.forEach((c) => {
      if (c.cost_date?.slice(0, 7) === m.key) {
        costTotal += Number(c.amount) || 0;
      }
    });

    return {
      ...m,
      paidRevenue,
      unpaidRevenue,
      costTotal,
      net: paidRevenue - costTotal,
      totalOrders,
      paidOrders,
      unpaidOrders,
    };
  });

  const W = 720;
  const H = 275;
  const PAD = { top: 28, right: 28, bottom: 54, left: 62 };
  const plotW = W - PAD.left - PAD.right;
  const plotH = H - PAD.top - PAD.bottom;

  const maxMoney = Math.max(
    100,
    ...monthlyData.map((d) => Math.max(d.paidRevenue, d.costTotal))
  );
  const getX = (idx) =>
    monthlyData.length === 1
      ? PAD.left + plotW / 2
      : PAD.left + (idx / (monthlyData.length - 1)) * plotW;
  const getYMoney = (val) => PAD.top + plotH - (val / maxMoney) * plotH;

  const paidLinePoints = monthlyData
    .map((d, i) => `${getX(i)},${getYMoney(d.paidRevenue)}`)
    .join(' ');
  const costLinePoints = monthlyData
    .map((d, i) => `${getX(i)},${getYMoney(d.costTotal)}`)
    .join(' ');

  const maxCount = Math.max(1, ...monthlyData.map((d) => d.totalOrders));
  const barSlotW = plotW / monthlyData.length;
  const barW = Math.min(36, barSlotW * 0.56);
  const getYCount = (val) => PAD.top + plotH - (val / maxCount) * plotH;

  const maxSellerQty = stats.bestSellers[0]?.qty || 1;
  const thisMonthNet = stats.thisMonthPaidValue - stats.thisMonthCosts;
  const urgentDeadlineCount = stats.overdueCount + stats.dueTodayCount + stats.dueSoonCount;
  const deadlineColor =
    stats.overdueCount > 0
      ? '#dc2626'
      : stats.dueTodayCount > 0 || stats.dueSoonCount > 0
      ? '#d97706'
      : '#16a34a';

  return (
    <div style={{ display: 'grid', gap: '24px' }}>
      {/* KPI Cards */}
      <div className="kpi-grid">
        <div className="kpi-card kpi-card-net">
          <div className="kpi-card-label">TOTAL MONEY (NET)</div>
          <div className="kpi-card-value">
            {stats.netMoney < 0 ? '-' : ''}₱{Math.abs(stats.netMoney).toLocaleString()}
          </div>
          <div className="kpi-card-sub">
            ₱{stats.totalSales.toLocaleString()} paid − ₱{stats.totalCosts.toLocaleString()} costs
          </div>
        </div>

        <div className="kpi-card" style={{ borderTop: `4px solid ${deadlineColor}` }}>
          <div className="kpi-card-label">DEADLINES (≤3D)</div>
          <div className="kpi-card-value" style={{ color: deadlineColor }}>
            {urgentDeadlineCount}
          </div>
          <div className="kpi-card-sub">
            {stats.overdueCount} overdue • {stats.dueTodayCount} today • {stats.dueSoonCount} in 3d ({stats.activeDeadlineCount} active)
          </div>
        </div>

        <div className="kpi-card" style={{ borderTop: '4px solid #16a34a' }}>
          <div className="kpi-card-label">PAID THIS MONTH</div>
          <div className="kpi-card-value" style={{ color: '#16a34a' }}>
            ₱{stats.thisMonthPaidValue.toLocaleString()}
          </div>
          <div className="kpi-card-sub">
            {stats.thisMonthPaidCount} paid • Net: {thisMonthNet < 0 ? '-' : ''}₱
            {Math.abs(thisMonthNet).toLocaleString()}
          </div>
        </div>

        <div className="kpi-card" style={{ borderTop: '4px solid #2b2b2b' }}>
          <div className="kpi-card-label">MONTH ORDERS</div>
          <div className="kpi-card-value" style={{ color: 'var(--dark-text)' }}>
            {stats.thisMonthCount}
          </div>
          <div className="kpi-card-sub">
            {stats.thisMonthPaidCount} paid • {stats.thisMonthUnpaidCount} unpaid
          </div>
        </div>

        <div className="kpi-card" style={{ borderTop: '4px solid #16a34a' }}>
          <div className="kpi-card-label">ALL-TIME SALES</div>
          <div className="kpi-card-value" style={{ color: '#16a34a' }}>
            ₱{stats.totalSales.toLocaleString()}
          </div>
          <div className="kpi-card-sub">{stats.paidCount} paid commission(s)</div>
        </div>

        <div className="kpi-card" style={{ borderTop: '4px solid #dc2626' }}>
          <div className="kpi-card-label">TOTAL COSTS</div>
          <div className="kpi-card-value" style={{ color: '#dc2626' }}>
            ₱{stats.totalCosts.toLocaleString()}
          </div>
          <div className="kpi-card-sub">
            {stats.costsCount} expense(s) • ₱{stats.thisMonthCosts.toLocaleString()} mo
          </div>
        </div>

        <div className="kpi-card" style={{ borderTop: '4px solid #d97706' }}>
          <div className="kpi-card-label">UNPAID / PENDING</div>
          <div className="kpi-card-value" style={{ color: '#d97706' }}>
            ₱{stats.unpaidValue.toLocaleString()}
          </div>
          <div className="kpi-card-sub">{stats.unpaidCount} awaiting GCash</div>
        </div>

        <div className="kpi-card" style={{ borderTop: '4px solid var(--accent-color)' }}>
          <div className="kpi-card-label">PAGE VISITS</div>
          <div className="kpi-card-value" style={{ color: 'var(--accent-color)' }}>
            {stats.totalVisits.toLocaleString()}
          </div>
          <div className="kpi-card-sub">
            {stats.visitsToday} today • {stats.uniqueVisitors.toLocaleString()} unique
          </div>
        </div>
      </div>

      {/* Upcoming & Overdue Deadlines */}
      <div className="card">
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: '10px',
            flexWrap: 'wrap',
            marginBottom: '15px',
          }}
        >
          <h2 style={{ fontSize: '2rem', margin: 0 }}>Upcoming & Overdue Deadlines</h2>
          <Link to="/admin/commissions" className="btn-small">
            Manage Deadlines
          </Link>
        </div>

        {stats.upcomingDeadlines.length === 0 ? (
          <p style={{ color: '#666' }}>No active commissions with deadlines.</p>
        ) : (
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left' }}>
              <thead>
                <tr style={{ borderBottom: '2px solid #eee' }}>
                  <th style={{ padding: '10px' }}>Deadline</th>
                  <th style={{ padding: '10px' }}>Urgency</th>
                  <th style={{ padding: '10px' }}>Client</th>
                  <th style={{ padding: '10px' }}>Tag</th>
                  <th style={{ padding: '10px' }}>Work</th>
                </tr>
              </thead>
              <tbody>
                {stats.upcomingDeadlines.map((o) => (
                  <tr key={o.id} style={{ borderBottom: '1px solid #f0f0f0' }}>
                    <td style={{ padding: '10px', fontWeight: 600, whiteSpace: 'nowrap' }}>
                      {o.dl.formatted}
                    </td>
                    <td style={{ padding: '10px', whiteSpace: 'nowrap' }}>
                      <span className="status-pill" style={o.dl.badgeStyle}>
                        {o.dl.label}
                      </span>
                    </td>
                    <td style={{ padding: '10px' }}>{o.client_name}</td>
                    <td style={{ padding: '10px' }}>{o.tag}</td>
                    <td style={{ padding: '10px' }}>
                      <span className={`status-pill status-${o.work_status}`}>
                        {o.work_status.replace('_', ' ')}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: '10px',
        }}
      >
        <h2 style={{ fontSize: '2rem', margin: 0 }}>Monthly Performance & Cashflow</h2>
        <div style={{ display: 'flex', gap: '8px' }}>
          <button
            type="button"
            className="btn-small"
            style={{
              background:
                monthRange === 6 ? 'var(--accent-color)' : 'var(--secondary-accent-color)',
            }}
            onClick={() => setMonthRange(6)}
          >
            Last 6 Months
          </button>
          <button
            type="button"
            className="btn-small"
            style={{
              background:
                monthRange === 12 ? 'var(--accent-color)' : 'var(--secondary-accent-color)',
            }}
            onClick={() => setMonthRange(12)}
          >
            Last 12 Months
          </button>
        </div>
      </div>

      <div className="admin-two-col-grid">
        <div className="card">
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'flex-start',
              flexWrap: 'wrap',
              gap: '10px',
              marginBottom: '10px',
            }}
          >
            <div>
              <h2 style={{ fontSize: '1.9rem', margin: 0 }}>
                Paid Commissions vs. Costs
              </h2>
              <p style={{ fontSize: '0.82rem', color: '#666', margin: 0 }}>
                Paid money & expenses per month (hover points for net breakdown)
              </p>
            </div>
            <div style={{ display: 'flex', gap: '14px', fontSize: '0.82rem', fontWeight: 600 }}>
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                <span
                  style={{
                    width: '10px',
                    height: '10px',
                    borderRadius: '50%',
                    background: '#1a1a1a',
                    display: 'inline-block',
                  }}
                />
                Paid Money
              </span>
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                <span
                  style={{
                    width: '10px',
                    height: '10px',
                    borderRadius: '50%',
                    background: '#ee3154',
                    display: 'inline-block',
                  }}
                />
                Costs
              </span>
            </div>
          </div>

          <div className="chart-wrapper">
            <svg viewBox={`0 0 ${W} ${H}`} className="chart-svg">
              {[0, 0.25, 0.5, 0.75, 1].map((t) => {
                const y = PAD.top + plotH * (1 - t);
                const val = Math.round(maxMoney * t);
                return (
                  <g key={t}>
                    <line
                      x1={PAD.left}
                      y1={y}
                      x2={W - PAD.right}
                      y2={y}
                      stroke="#e5e7eb"
                      strokeDasharray={t === 0 ? '0' : '4 4'}
                    />
                    <text
                      x={PAD.left - 8}
                      y={y + 4}
                      textAnchor="end"
                      fontSize="11"
                      fill="#6b7280"
                    >
                      {formatCompactPhp(val)}
                    </text>
                  </g>
                );
              })}

              {hoveredRevIdx !== null && (
                <line
                  x1={getX(hoveredRevIdx)}
                  y1={PAD.top}
                  x2={getX(hoveredRevIdx)}
                  y2={PAD.top + plotH}
                  stroke="#d4d4d8"
                  strokeWidth="1.5"
                />
              )}

              <polyline
                fill="none"
                stroke="#1a1a1a"
                strokeWidth="3"
                strokeLinecap="round"
                strokeLinejoin="round"
                points={paidLinePoints}
              />

              <polyline
                fill="none"
                stroke="#ee3154"
                strokeWidth="3"
                strokeLinecap="round"
                strokeLinejoin="round"
                points={costLinePoints}
              />

              {monthlyData.map((d, i) => {
                const cx = getX(i);
                const cyPaid = getYMoney(d.paidRevenue);
                const cyCost = getYMoney(d.costTotal);
                const isHovered = hoveredRevIdx === i;

                return (
                  <g
                    key={d.key}
                    onMouseEnter={() => setHoveredRevIdx(i)}
                    onMouseLeave={() => setHoveredRevIdx(null)}
                    style={{ cursor: 'pointer' }}
                  >
                    <rect
                      x={cx - Math.max(18, plotW / monthlyData.length / 2)}
                      y={PAD.top}
                      width={Math.max(36, plotW / monthlyData.length)}
                      height={plotH + 38}
                      fill="transparent"
                    />
                    <circle
                      cx={cx}
                      cy={cyPaid}
                      r={isHovered ? 6 : 4}
                      fill="#1a1a1a"
                      stroke="#fff"
                      strokeWidth="1.5"
                    />
                    <text
                      x={cx}
                      y={Math.max(14, cyPaid - 10)}
                      textAnchor="middle"
                      fontSize="10"
                      fontWeight="700"
                      fill="#1a1a1a"
                    >
                      {formatCompactPhp(d.paidRevenue)}
                    </text>

                    <circle
                      cx={cx}
                      cy={cyCost}
                      r={isHovered ? 6 : 4}
                      fill="#ee3154"
                      stroke="#fff"
                      strokeWidth="1.5"
                    />
                    <text
                      x={cx}
                      y={H - 24}
                      textAnchor="middle"
                      fontSize="11"
                      fontWeight={isHovered ? '700' : '400'}
                      fill={isHovered ? '#1a1a1a' : '#6b7280'}
                    >
                      {d.label}
                    </text>
                    <text
                      x={cx}
                      y={H - 9}
                      textAnchor="middle"
                      fontSize="10"
                      fontWeight="700"
                      fill="#16a34a"
                    >
                      {formatCompactPhp(d.paidRevenue)}
                    </text>
                  </g>
                );
              })}
            </svg>

            {hoveredRevIdx !== null && monthlyData[hoveredRevIdx] && (
              <div className="chart-tooltip">
                <strong>{monthlyData[hoveredRevIdx].label}</strong>
                <div>
                  Paid Money:{' '}
                  <strong>₱{monthlyData[hoveredRevIdx].paidRevenue.toLocaleString()}</strong>
                </div>
                <div style={{ color: '#fca5a5' }}>
                  Costs:{' '}
                  <strong>₱{monthlyData[hoveredRevIdx].costTotal.toLocaleString()}</strong>
                </div>
                <div
                  style={{
                    borderTop: '1px solid rgba(255,255,255,0.2)',
                    marginTop: '4px',
                    paddingTop: '4px',
                  }}
                >
                  Net: <strong>₱{monthlyData[hoveredRevIdx].net.toLocaleString()}</strong>
                </div>
              </div>
            )}
          </div>
        </div>

        <div className="card">
          <div style={{ marginBottom: '10px' }}>
            <h2 style={{ fontSize: '1.9rem', margin: 0 }}>
              Monthly Commissions & Paid Money
            </h2>
            <p style={{ fontSize: '0.82rem', color: '#666', margin: 0 }}>
              Order count (top) and paid money received (bottom) for each month
            </p>
          </div>

          <div className="chart-wrapper">
            <svg viewBox={`0 0 ${W} ${H}`} className="chart-svg">
              {[0, 0.25, 0.5, 0.75, 1].map((t) => {
                const y = PAD.top + plotH * (1 - t);
                const val = Math.round(maxCount * t);
                return (
                  <g key={t}>
                    <line
                      x1={PAD.left}
                      y1={y}
                      x2={W - PAD.right}
                      y2={y}
                      stroke="#e5e7eb"
                      strokeDasharray={t === 0 ? '0' : '4 4'}
                    />
                    <text
                      x={PAD.left - 8}
                      y={y + 4}
                      textAnchor="end"
                      fontSize="11"
                      fill="#6b7280"
                    >
                      {val}
                    </text>
                  </g>
                );
              })}

              {monthlyData.map((d, i) => {
                const cx = PAD.left + barSlotW * i + barSlotW / 2;
                const barTop = getYCount(d.totalOrders);
                const barH = Math.max(2, PAD.top + plotH - barTop);
                const isHovered = hoveredCountIdx === i;

                return (
                  <g
                    key={d.key}
                    onMouseEnter={() => setHoveredCountIdx(i)}
                    onMouseLeave={() => setHoveredCountIdx(null)}
                    style={{ cursor: 'pointer' }}
                  >
                    <rect
                      x={cx - barW / 2}
                      y={d.totalOrders === 0 ? PAD.top + plotH - 2 : barTop}
                      width={barW}
                      height={d.totalOrders === 0 ? 2 : barH}
                      rx="4"
                      fill={isHovered ? '#ee3154' : '#2b2b2b'}
                    />
                    <text
                      x={cx}
                      y={(d.totalOrders === 0 ? PAD.top + plotH : barTop) - 6}
                      textAnchor="middle"
                      fontSize="11"
                      fontWeight="700"
                      fill="#1a1a1a"
                    >
                      {d.totalOrders}
                    </text>
                    <text
                      x={cx}
                      y={H - 24}
                      textAnchor="middle"
                      fontSize="11"
                      fontWeight={isHovered ? '700' : '400'}
                      fill={isHovered ? '#1a1a1a' : '#6b7280'}
                    >
                      {d.label}
                    </text>
                    <text
                      x={cx}
                      y={H - 9}
                      textAnchor="middle"
                      fontSize="10"
                      fontWeight="700"
                      fill="#16a34a"
                    >
                      {formatCompactPhp(d.paidRevenue)}
                    </text>
                  </g>
                );
              })}
            </svg>

            {hoveredCountIdx !== null && monthlyData[hoveredCountIdx] && (
              <div className="chart-tooltip">
                <strong>{monthlyData[hoveredCountIdx].label}</strong>
                <div>
                  Total Commissions: <strong>{monthlyData[hoveredCountIdx].totalOrders}</strong>
                </div>
                <div style={{ color: '#86efac' }}>
                  Paid Money:{' '}
                  <strong>₱{monthlyData[hoveredCountIdx].paidRevenue.toLocaleString()}</strong>
                </div>
                <div>
                  Paid: {monthlyData[hoveredCountIdx].paidOrders} • Unpaid:{' '}
                  {monthlyData[hoveredCountIdx].unpaidOrders}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      <div className="card">
        <h2 style={{ fontSize: '1.9rem', marginBottom: '12px' }}>
          Monthly Paid Money Breakdown ({monthRange} Months)
        </h2>
        <div style={{ overflowX: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left' }}>
            <thead>
              <tr style={{ borderBottom: '2px solid #eee' }}>
                <th style={{ padding: '10px' }}>Month</th>
                <th style={{ padding: '10px' }}>Orders (Paid / Unpaid)</th>
                <th style={{ padding: '10px' }}>Paid Money</th>
                <th style={{ padding: '10px' }}>Costs</th>
                <th style={{ padding: '10px' }}>Net Cashflow</th>
              </tr>
            </thead>
            <tbody>
              {[...monthlyData].reverse().map((m) => (
                <tr key={m.key} style={{ borderBottom: '1px solid #f0f0f0' }}>
                  <td style={{ padding: '10px', fontWeight: 700 }}>{m.label}</td>
                  <td style={{ padding: '10px' }}>
                    {m.totalOrders} ({m.paidOrders} paid / {m.unpaidOrders} unpaid)
                  </td>
                  <td style={{ padding: '10px', fontWeight: 700, color: '#16a34a' }}>
                    ₱{m.paidRevenue.toLocaleString()}
                  </td>
                  <td style={{ padding: '10px', fontWeight: 600, color: '#dc2626' }}>
                    ₱{m.costTotal.toLocaleString()}
                  </td>
                  <td
                    style={{
                      padding: '10px',
                      fontWeight: 700,
                      color: m.net >= 0 ? '#1a1a1a' : '#dc2626',
                    }}
                  >
                    {m.net < 0 ? '-' : ''}₱{Math.abs(m.net).toLocaleString()}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <div className="admin-two-col-grid">
        <div className="card">
          <h2 style={{ fontSize: '2rem', marginBottom: '15px' }}>
            Best Sellers (Most Sold)
          </h2>
          {stats.bestSellers.length === 0 ? (
            <p style={{ color: '#666' }}>
              No paid commissions yet. Mark a commission as Paid to track best sellers!
            </p>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
              {stats.bestSellers.map((item, idx) => (
                <div key={item.name}>
                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      fontSize: '0.92rem',
                      marginBottom: '4px',
                      gap: '8px',
                    }}
                  >
                    <span>
                      <strong>#{idx + 1}</strong> {item.name}
                    </span>
                    <span style={{ whiteSpace: 'nowrap' }}>
                      <strong>{item.qty}</strong> sold • ₱{item.revenue.toLocaleString()}
                    </span>
                  </div>
                  <div
                    style={{
                      height: '8px',
                      background: '#f1f5f9',
                      borderRadius: '999px',
                      overflow: 'hidden',
                    }}
                  >
                    <div
                      style={{
                        width: `${Math.round((item.qty / maxSellerQty) * 100)}%`,
                        height: '100%',
                        background: 'var(--accent-color)',
                      }}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="card">
          <h2 style={{ fontSize: '2rem', marginBottom: '15px' }}>Top Visited Pages</h2>
          {stats.topPages.length === 0 ? (
            <p style={{ color: '#666' }}>No visits recorded yet.</p>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
              {stats.topPages.map((p) => (
                <div
                  key={p.path}
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    padding: '10px 14px',
                    background: '#f8f9fa',
                    borderRadius: '8px',
                  }}
                >
                  <code>{p.path}</code>
                  <strong>{p.count} views</strong>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      <div className="card">
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            marginBottom: '15px',
          }}
        >
          <h2 style={{ fontSize: '2rem' }}>Recent Commissions</h2>
          <Link to="/admin/commissions" className="btn-small">
            Manage All
          </Link>
        </div>

        {stats.recentOrders.length === 0 ? (
          <p style={{ color: '#666' }}>No commissions yet.</p>
        ) : (
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left' }}>
              <thead>
                <tr style={{ borderBottom: '2px solid #eee' }}>
                  <th style={{ padding: '10px' }}>Client</th>
                  <th style={{ padding: '10px' }}>Tag</th>
                  <th style={{ padding: '10px' }}>Deadline</th>
                  <th style={{ padding: '10px' }}>Amount</th>
                  <th style={{ padding: '10px' }}>Payment</th>
                  <th style={{ padding: '10px' }}>Work</th>
                </tr>
              </thead>
              <tbody>
                {stats.recentOrders.map((o) => {
                  const dl = getDeadlineMeta(o.deadline, o.work_status);
                  return (
                    <tr key={o.id} style={{ borderBottom: '1px solid #f0f0f0' }}>
                      <td style={{ padding: '10px' }}>{o.client_name}</td>
                      <td style={{ padding: '10px' }}>{o.tag}</td>
                      <td style={{ padding: '10px', whiteSpace: 'nowrap' }}>
                        {dl ? (
                          <span className="status-pill" style={dl.badgeStyle}>
                            {dl.formatted}
                            {!dl.isDone ? ` • ${dl.label}` : ''}
                          </span>
                        ) : (
                          <span style={{ color: '#9ca3af' }}>—</span>
                        )}
                      </td>
                      <td style={{ padding: '10px', fontWeight: 'bold' }}>
                        ₱{Number(o.total_amount).toLocaleString()}
                      </td>
                      <td style={{ padding: '10px' }}>
                        <span className={`status-pill status-${o.payment_status}`}>
                          {o.payment_status}
                        </span>
                      </td>
                      <td style={{ padding: '10px' }}>
                        <span className={`status-pill status-${o.work_status}`}>
                          {o.work_status.replace('_', ' ')}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}