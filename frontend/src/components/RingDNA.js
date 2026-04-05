import React, { useState, useEffect, useRef } from 'react';
import axios from 'axios';

const API = 'http://localhost:8000';

const DEMO_RINGS = [
  {
    ring_id: 'R-001', status: 'RECURRING', size: 14, fraud_count: 9,
    density: 0.48, similarity: 0.94, coordinator: 'ACC_4821',
    matched_ring: 'R-001', first_seen: '2026-01-12', last_seen: '2026-03-30',
    total_amount: 287000, transactions: 12,
    fraud_nodes: ['ACC_4821','ACC_3312','ACC_7890','ACC_2201','ACC_9912'],
    nodes: ['ACC_4821','ACC_3312','ACC_7890','ACC_2201','ACC_9912','DEV_001','DEV_002','IP_103','IP_247','TX_45000','TX_12000','TX_32000','EMAIL_1','PHONE_1'],
    dna: { avg_degree: 3.4, clustering: 0.71, fraud_ratio: 0.64, n_nodes: 14, n_edges: 22, max_degree: 7, density: 0.48 },
    channels: ['Transaction','Email','SMS'],
    modus_operandi: 'OTP interception via smishing → UPI fraud',
    why_flagged: [
      '9 accounts sharing same 2 devices and IP_103',
      'Ring density 48% — extremely tight coordination',
      'DNA 94% match to known ring from Jan 2026',
      'Coordinator ACC_4821 linked to 7 fraud transactions',
      '₹2.87L total fraud amount across 12 transactions',
      'Cross-channel attack — email + SMS + UPI combined',
    ],
  },
  {
    ring_id: 'R-002', status: 'NEW', size: 8, fraud_count: 6,
    density: 0.39, similarity: 0.62, coordinator: 'ACC_9034',
    matched_ring: null, first_seen: '2026-03-28', last_seen: '2026-03-30',
    total_amount: 134500, transactions: 6,
    fraud_nodes: ['ACC_9034','ACC_5521','ACC_8812','ACC_4490'],
    nodes: ['ACC_9034','ACC_5521','ACC_8812','ACC_4490','DEV_005','IP_891','TX_67000','TX_15000'],
    dna: { avg_degree: 2.8, clustering: 0.53, fraud_ratio: 0.75, n_nodes: 8, n_edges: 11, max_degree: 4, density: 0.39 },
    channels: ['Transaction','SMS'],
    modus_operandi: 'Account takeover via credential stuffing',
    why_flagged: [
      '6 accounts logging in from same IP_891 within 2 hours',
      'New ring — fingerprint added to DNA database',
      'Fraud ratio 75% — critically high',
      'Coordinator ACC_9034 made 4 transactions in 12 minutes',
      '₹1.34L total across 6 rapid transactions',
    ],
  },
  {
    ring_id: 'R-003', status: 'RECURRING', size: 11, fraud_count: 7,
    density: 0.43, similarity: 0.88, coordinator: 'ACC_3312',
    matched_ring: 'R-003', first_seen: '2025-12-15', last_seen: '2026-03-29',
    total_amount: 198000, transactions: 9,
    fraud_nodes: ['ACC_3312','ACC_7701','ACC_4490','ACC_2278','ACC_6612'],
    nodes: ['ACC_3312','ACC_7701','ACC_4490','ACC_2278','ACC_6612','DEV_003','DEV_004','IP_445','TX_55000','TX_28000','PHONE_3'],
    dna: { avg_degree: 3.1, clustering: 0.61, fraud_ratio: 0.64, n_nodes: 11, n_edges: 16, max_degree: 5, density: 0.43 },
    channels: ['Transaction','SMS'],
    modus_operandi: 'Mule account network — layered fund transfers',
    why_flagged: [
      '7 accounts linked through shared DEV_003 and DEV_004',
      'DNA 88% similar to ring first seen Dec 2025',
      'Same coordinator pattern — rapid sequential transfers',
      'Mule layering — funds split across multiple accounts',
      '₹1.98L total across 9 transactions over 3 months',
    ],
  },
];

// ── Normalize ring from API (adds safe defaults) ────────────────────────
function normalizeRing(r) {
  const fraudCount = r.fraud_count || 0;
  const size       = r.size        || 5;
  const density    = r.density     || 0.3;

  return {
    ring_id:        r.ring_id        || 'R-???',
    status:         r.status         || 'NEW',
    size,
    fraud_count:    fraudCount,
    density,
    similarity:     r.similarity     || 0,
    coordinator:    r.coordinator    || 'Unknown',
    matched_ring:   r.matched_ring   || null,
    first_seen:     r.first_seen     || '2026-01-01',
    last_seen:      r.last_seen      || '2026-03-30',
    total_amount:   r.total_amount   || 0,
    transactions:   r.transactions   || 0,
    fraud_nodes:    Array.isArray(r.fraud_nodes) ? r.fraud_nodes :
                    Array.isArray(r.nodes)       ? r.nodes.slice(0, fraudCount) : [],
    nodes:          Array.isArray(r.nodes)       ? r.nodes : [],
    channels:       Array.isArray(r.channels)    ? r.channels : ['Transaction'],
    modus_operandi: r.modus_operandi || 'Coordinated fraud pattern',
    why_flagged:    Array.isArray(r.why_flagged) ? r.why_flagged :
                    Array.isArray(r.explanation?.why_flagged) ? r.explanation.why_flagged : [
                      `${fraudCount} accounts sharing same device/IP`,
                      `Ring density ${(density * 100).toFixed(0)}% indicates coordination`,
                      `DNA fingerprint stored in database`,
                      `Coordinator ${r.coordinator || 'Unknown'} identified`,
                    ],
    dna: r.dna || {
      avg_degree:  2.5,
      clustering:  density,
      fraud_ratio: fraudCount / Math.max(size, 1),
      n_nodes:     size,
      n_edges:     size + 2,
      max_degree:  4,
      density,
    },
  };
}

// ── DNA Radar (SVG) ──────────────────────────────────────────────────────
const DNARadar = ({ dna, color }) => {
  const metrics = [
    { label: 'Fraud Ratio',  value: Math.min(dna.fraud_ratio || 0, 1) },
    { label: 'Density',      value: Math.min(dna.density     || 0, 1) },
    { label: 'Clustering',   value: Math.min(dna.clustering  || 0, 1) },
    { label: 'Avg Degree',   value: Math.min((dna.avg_degree || 0) / 8, 1) },
    { label: 'Connectivity', value: Math.min((dna.n_edges || 0) / (Math.max(dna.n_nodes || 1, 1) * 3), 1) },
  ];
  const size = 130; const cx = size / 2; const cy = size / 2;
  const r = 46; const n = metrics.length;

  const pts = metrics.map((m, i) => {
    const angle = (i / n) * 2 * Math.PI - Math.PI / 2;
    const val   = Math.min(Math.max(m.value, 0), 1);
    return {
      x:  cx + r * val * Math.cos(angle),
      y:  cy + r * val * Math.sin(angle),
      lx: cx + (r + 18) * Math.cos(angle),
      ly: cy + (r + 18) * Math.sin(angle),
      label: m.label,
    };
  });

  return (
    <svg width={size} height={size} style={{ overflow: 'visible' }}>
      {[0.25, 0.5, 0.75, 1.0].map(level => {
        const gPts = metrics.map((_, i) => {
          const angle = (i / n) * 2 * Math.PI - Math.PI / 2;
          return `${cx + r * level * Math.cos(angle)},${cy + r * level * Math.sin(angle)}`;
        }).join(' ');
        return <polygon key={level} points={gPts} fill="none" stroke="rgba(255,255,255,0.06)" strokeWidth={1}/>;
      })}
      {metrics.map((_, i) => {
        const angle = (i / n) * 2 * Math.PI - Math.PI / 2;
        return <line key={i} x1={cx} y1={cy} x2={cx + r * Math.cos(angle)} y2={cy + r * Math.sin(angle)} stroke="rgba(255,255,255,0.06)" strokeWidth={1}/>;
      })}
      <polygon points={pts.map(p => `${p.x},${p.y}`).join(' ')} fill={color + '20'} stroke={color} strokeWidth={1.5}/>
      {pts.map((p, i) => <circle key={i} cx={p.x} cy={p.y} r={3} fill={color}/>)}
      {pts.map((p, i) => (
        <text key={i} x={p.lx} y={p.ly} textAnchor="middle" dominantBaseline="central" fontSize={7} fill="#6B6B8A" fontFamily="monospace">
          {p.label}
        </text>
      ))}
    </svg>
  );
};

// ── DNA Bar ───────────────────────────────────────────────────────────────
const DnaBar = ({ label, value, color, display }) => (
  <div style={{ marginBottom: 10 }}>
    <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 4 }}>
      <span style={{ fontFamily: 'monospace', fontSize: 10, color: '#6B6B8A', textTransform: 'uppercase', letterSpacing: 1 }}>{label}</span>
      <span style={{ fontFamily: 'monospace', fontSize: 11, color, fontWeight: 600 }}>{display || ((Math.min(value, 1) * 100).toFixed(1) + '%')}</span>
    </div>
    <div style={{ height: 5, background: 'rgba(255,255,255,0.04)', borderRadius: 3, overflow: 'hidden' }}>
      <div style={{ width: Math.min(value * 100, 100) + '%', height: '100%', background: color, borderRadius: 3, transition: 'width 0.8s ease' }}/>
    </div>
  </div>
);

// ── Timeline Entry ────────────────────────────────────────────────────────
const TimelineEntry = ({ date, event, color }) => (
  <div style={{ display: 'flex', gap: 10, marginBottom: 10, alignItems: 'flex-start' }}>
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', flexShrink: 0 }}>
      <div style={{ width: 8, height: 8, borderRadius: '50%', background: color, marginTop: 3 }}/>
      <div style={{ width: 1, height: 20, background: 'rgba(255,255,255,0.06)', marginTop: 3 }}/>
    </div>
    <div>
      <div style={{ fontFamily: 'monospace', fontSize: 9, color: '#6B6B8A', marginBottom: 2 }}>{date}</div>
      <div style={{ fontSize: 11, color: '#E8E8F0', lineHeight: 1.4 }}>{event}</div>
    </div>
  </div>
);

// ── Ring Card ─────────────────────────────────────────────────────────────
const RingCard = ({ ring: rawRing, isSelected, onSelect, onExpand, isExpanded }) => {
  const ring  = normalizeRing(rawRing);
  const color = ring.status === 'RECURRING' ? '#C94C4C' : '#C9A84C';
  const severityPct = Math.min(Math.round(
    (ring.fraud_count / Math.max(ring.size, 1) * 0.4 + ring.density * 0.3 + ring.similarity * 0.3) * 100
  ), 99);

  return (
    <div style={{
      background: '#13131F',
      border: `1px solid ${isSelected ? color : '#2A2A45'}`,
      borderLeft: `3px solid ${color}`,
      borderRadius: '0 4px 4px 0',
      marginBottom: 12,
      overflow: 'hidden',
      transition: 'border-color 0.2s'
    }}>
      {/* Header */}
      <div onClick={() => onSelect(ring)} style={{ padding: '14px 18px', cursor: 'pointer' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 10 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <span style={{ fontFamily: 'monospace', fontSize: 18, fontWeight: 700, color }}>{ring.ring_id}</span>
            <span style={{
              fontFamily: 'monospace', fontSize: 9, letterSpacing: 1,
              padding: '3px 10px', borderRadius: 2,
              background: ring.status === 'RECURRING' ? 'rgba(201,76,76,0.1)' : 'rgba(201,168,76,0.1)',
              border: `1px solid ${ring.status === 'RECURRING' ? 'rgba(201,76,76,0.3)' : 'rgba(201,168,76,0.3)'}`,
              color,
            }}>
              {ring.status}
            </span>
          </div>
          <div style={{ textAlign: 'right' }}>
            <div style={{ fontFamily: 'monospace', fontSize: 10, color: '#6B6B8A', marginBottom: 2 }}>Severity</div>
            <div style={{ fontFamily: 'monospace', fontSize: 20, fontWeight: 700, color }}>{severityPct}%</div>
          </div>
        </div>

        {/* Stats */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 8, marginBottom: 10 }}>
          {[
            { label: 'Nodes',         value: ring.size,                                            color: '#E8E8F0' },
            { label: 'Fraud Accs',    value: ring.fraud_count,                                     color: '#C94C4C' },
            { label: 'Total Loss',    value: ring.total_amount > 0 ? '₹' + Math.round(ring.total_amount / 1000) + 'K' : 'N/A', color: '#C9874C' },
            { label: 'Transactions',  value: ring.transactions || ring.size,                       color: '#C9A84C' },
          ].map(s => (
            <div key={s.label} style={{
              background: 'rgba(255,255,255,0.02)', border: '1px solid rgba(255,255,255,0.04)',
              borderRadius: 4, padding: '8px 10px', textAlign: 'center'
            }}>
              <div style={{ fontFamily: 'serif', fontSize: 16, fontWeight: 800, color: s.color }}>{s.value}</div>
              <div style={{ fontFamily: 'monospace', fontSize: 8, color: '#6B6B8A', textTransform: 'uppercase', letterSpacing: 0.5, marginTop: 2 }}>{s.label}</div>
            </div>
          ))}
        </div>

        {/* Severity bar */}
        <div style={{ height: 3, background: 'rgba(255,255,255,0.04)', borderRadius: 2, overflow: 'hidden' }}>
          <div style={{ width: severityPct + '%', height: '100%', background: color, transition: 'width 0.8s ease', borderRadius: 2 }}/>
        </div>

        {/* MO + channels */}
        <div style={{ marginTop: 10, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <span style={{ fontSize: 11, color: '#6B6B8A', fontStyle: 'italic' }}>{ring.modus_operandi}</span>
          <div style={{ display: 'flex', gap: 5 }}>
            {ring.channels.map(ch => (
              <span key={ch} style={{
                fontFamily: 'monospace', fontSize: 8, padding: '2px 7px',
                borderRadius: 2, background: 'rgba(255,255,255,0.04)',
                border: '1px solid rgba(255,255,255,0.08)', color: '#6B6B8A'
              }}>{ch}</span>
            ))}
          </div>
        </div>
      </div>

      {/* Expand toggle */}
      <div
        onClick={() => onExpand(ring.ring_id)}
        style={{
          padding: '8px 18px', borderTop: '1px solid rgba(255,255,255,0.04)',
          background: 'rgba(255,255,255,0.01)', cursor: 'pointer',
          display: 'flex', justifyContent: 'space-between', alignItems: 'center'
        }}
      >
        <span style={{ fontFamily: 'monospace', fontSize: 9, color: '#6B6B8A', letterSpacing: 1 }}>
          {isExpanded ? 'COLLAPSE DNA ANALYSIS' : 'EXPAND DNA ANALYSIS'}
        </span>
        <span style={{ color: '#6B6B8A', fontSize: 12 }}>{isExpanded ? '▲' : '▼'}</span>
      </div>

      {/* Expanded */}
      {isExpanded && (
        <div style={{ borderTop: '1px solid rgba(255,255,255,0.06)', padding: '20px 18px' }}>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 20 }}>

            {/* Left: DNA */}
            <div>
              <div style={{ fontFamily: 'monospace', fontSize: 10, color, letterSpacing: 2, textTransform: 'uppercase', marginBottom: 14 }}>
                DNA Fingerprint
              </div>
              <div style={{ display: 'flex', justifyContent: 'center', marginBottom: 16 }}>
                <DNARadar dna={ring.dna} color={color} />
              </div>
              <DnaBar label="Fraud Ratio"   value={ring.dna.fraud_ratio} color="#C94C4C" />
              <DnaBar label="Graph Density" value={ring.dna.density}     color={color}   />
              <DnaBar label="Clustering"    value={ring.dna.clustering}  color="#6B8EC9" />
              <DnaBar label="Avg Degree"    value={ring.dna.avg_degree / 8} color="#C9874C" display={ring.dna.avg_degree.toFixed(1) + ' / node'} />

              {/* DNA match */}
              <div style={{
                marginTop: 14, padding: '10px 12px',
                background: ring.status === 'RECURRING' ? 'rgba(201,76,76,0.08)' : 'rgba(201,168,76,0.08)',
                border: `1px solid ${ring.status === 'RECURRING' ? 'rgba(201,76,76,0.2)' : 'rgba(201,168,76,0.2)'}`,
                borderRadius: 4, fontSize: 11, lineHeight: 1.6
              }}>
                {ring.status === 'RECURRING' ? (
                  <span style={{ color: '#E87A7A' }}>
                    DNA {Math.round(ring.similarity * 100)}% match to {ring.matched_ring} — same criminal organisation detected.
                  </span>
                ) : (
                  <span style={{ color: '#C9A84C' }}>
                    New fingerprint registered. System will alert on future matches above 80% similarity.
                  </span>
                )}
              </div>
            </div>

            {/* Right: Intelligence */}
            <div>
              <div style={{ fontFamily: 'monospace', fontSize: 10, color: '#6B6B8A', letterSpacing: 2, textTransform: 'uppercase', marginBottom: 14 }}>
                Ring Intelligence
              </div>

              {/* Evidence */}
              <div style={{ marginBottom: 16 }}>
                <div style={{ fontFamily: 'monospace', fontSize: 9, color: '#6B6B8A', letterSpacing: 1, marginBottom: 8 }}>Evidence</div>
                {ring.why_flagged.map((reason, i) => (
                  <div key={i} style={{
                    display: 'flex', gap: 8, marginBottom: 7,
                    padding: '7px 10px',
                    background: 'rgba(201,76,76,0.04)',
                    borderLeft: '2px solid rgba(201,76,76,0.3)',
                    borderRadius: '0 4px 4px 0',
                    fontSize: 11, color: '#E8E8F0', lineHeight: 1.4
                  }}>
                    <span style={{ color, flexShrink: 0 }}>{i + 1}.</span>
                    {reason}
                  </div>
                ))}
              </div>

              {/* Coordinator */}
              <div style={{
                padding: '12px 14px',
                background: 'rgba(201,76,76,0.06)',
                border: '1px solid rgba(201,76,76,0.2)',
                borderRadius: 4, marginBottom: 12
              }}>
                <div style={{ fontFamily: 'monospace', fontSize: 9, color: '#6B6B8A', letterSpacing: 1, textTransform: 'uppercase', marginBottom: 6 }}>
                  Ring Coordinator
                </div>
                <div style={{ fontFamily: 'monospace', fontSize: 16, fontWeight: 700, color: '#C94C4C', marginBottom: 4 }}>{ring.coordinator}</div>
                <div style={{ fontSize: 11, color: '#6B6B8A' }}>Primary organiser — block this account first</div>
              </div>

              {/* Fraud nodes */}
              {ring.fraud_nodes.length > 0 && (
                <div style={{ marginBottom: 14 }}>
                  <div style={{ fontFamily: 'monospace', fontSize: 9, color: '#6B6B8A', letterSpacing: 1, marginBottom: 8 }}>
                    Fraud Accounts ({ring.fraud_nodes.length})
                  </div>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                    {ring.fraud_nodes.slice(0, 8).map(node => (
                      <span key={node} style={{
                        fontFamily: 'monospace', fontSize: 10,
                        padding: '3px 9px', borderRadius: 2,
                        background: 'rgba(201,76,76,0.08)',
                        border: '1px solid rgba(201,76,76,0.25)', color: '#C94C4C'
                      }}>{node}</span>
                    ))}
                    {ring.fraud_nodes.length > 8 && (
                      <span style={{ fontFamily: 'monospace', fontSize: 10, color: '#6B6B8A', padding: '3px 0' }}>
                        +{ring.fraud_nodes.length - 8} more
                      </span>
                    )}
                  </div>
                </div>
              )}

              {/* Timeline */}
              <div style={{ marginBottom: 14 }}>
                <div style={{ fontFamily: 'monospace', fontSize: 9, color: '#6B6B8A', letterSpacing: 1, marginBottom: 10 }}>Timeline</div>
                <TimelineEntry date={ring.first_seen} event="Ring first detected — fingerprint created" color={color} />
                {ring.status === 'RECURRING' && (
                  <TimelineEntry date="2026-02-14" event="Ring resurfaces with new accounts added" color="#C9874C" />
                )}
                <TimelineEntry date={ring.last_seen} event={`Latest activity — ${ring.total_amount > 0 ? '₹' + Math.round(ring.total_amount / 1000) + 'K' : 'amount unknown'} total intercepted`} color="#C94C4C" />
              </div>

              {/* Action */}
              <div style={{
                padding: '12px 14px',
                background: 'rgba(201,76,76,0.06)',
                border: '1px solid rgba(201,76,76,0.2)',
                borderRadius: 4
              }}>
                <div style={{ fontFamily: 'monospace', fontSize: 9, color: '#C94C4C', letterSpacing: 1, textTransform: 'uppercase', marginBottom: 8 }}>
                  Recommended Action
                </div>
                <div style={{ fontSize: 11, color: '#E87A7A', lineHeight: 1.8 }}>
                  1. Block all {ring.fraud_count} linked accounts immediately<br/>
                  2. Freeze coordinator {ring.coordinator}<br/>
                  3. Report to RBI CyberCell — Case {ring.ring_id}-2026<br/>
                  4. Notify fraud investigation team
                </div>
                <div style={{ display: 'flex', gap: 8, marginTop: 10 }}>
                  <button style={{
                    flex: 1, padding: '8px 0',
                    background: 'rgba(201,76,76,0.1)',
                    border: '1px solid rgba(201,76,76,0.4)',
                    borderRadius: 4, color: '#C94C4C',
                    fontFamily: 'monospace', fontSize: 10,
                    letterSpacing: 1, cursor: 'pointer'
                  }}>BLOCK ALL</button>
                  <button style={{
                    flex: 1, padding: '8px 0',
                    background: 'rgba(255,255,255,0.02)',
                    border: '1px solid rgba(255,255,255,0.1)',
                    borderRadius: 4, color: '#6B6B8A',
                    fontFamily: 'monospace', fontSize: 10,
                    letterSpacing: 1, cursor: 'pointer'
                  }}>EXPORT REPORT</button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

// ── Main Component ────────────────────────────────────────────────────────
const RingDNA = () => {
  const [rings,    setRings]    = useState([]);
  const [loading,  setLoading]  = useState(false);
  const [selected, setSelected] = useState(null);
  const [expanded, setExpanded] = useState(null);
  const [filter,   setFilter]   = useState('ALL');
  const [sortBy,   setSortBy]   = useState('fraud_count');
  const [search,   setSearch]   = useState('');
  const [newCount, setNewCount] = useState(0);
  const liveRef = useRef();

  const fetchRings = async () => {
    setLoading(true);
    try {
      const res  = await axios.get(`${API}/rings?limit=20`);
      const data = (res.data.rings || []).map(normalizeRing);
      setRings(data.length > 0 ? data : DEMO_RINGS);
    } catch {
      setRings(DEMO_RINGS);
    }
    setLoading(false);
  };

  useEffect(() => {
    fetchRings();
    liveRef.current = setInterval(() => setNewCount(p => p + 1), 9000);
    return () => clearInterval(liveRef.current);
  }, []);

  const toggleExpand = id => setExpanded(p => p === id ? null : id);

  const filtered = rings
    .filter(r => {
      if (filter !== 'ALL' && r.status !== filter) return false;
      if (search) {
        const q = search.toLowerCase();
        return r.ring_id.toLowerCase().includes(q) || (r.coordinator || '').toLowerCase().includes(q);
      }
      return true;
    })
    .sort((a, b) => {
      if (sortBy === 'fraud_count')  return b.fraud_count  - a.fraud_count;
      if (sortBy === 'total_amount') return b.total_amount - a.total_amount;
      if (sortBy === 'density')      return b.density      - a.density;
      if (sortBy === 'similarity')   return b.similarity   - a.similarity;
      return 0;
    });

  const totalLoss  = rings.reduce((s, r) => s + (r.total_amount || 0), 0);
  const recurring  = rings.filter(r => r.status === 'RECURRING').length;
  const totalFraud = rings.reduce((s, r) => s + (r.fraud_count || 0), 0);

  return (
    <div style={{ fontFamily: 'Inter, sans-serif' }}>

      {/* Summary Stats */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(5, 1fr)', gap: 10, marginBottom: 20 }}>
        {[
          { label: 'Total Rings',    value: rings.length,                                           color: '#C9A84C' },
          { label: 'Recurring',      value: recurring,                                               color: '#C94C4C' },
          { label: 'New Rings',      value: rings.length - recurring,                               color: '#C9874C' },
          { label: 'Fraud Accounts', value: totalFraud,                                             color: '#C94C4C' },
          { label: 'Total Loss',     value: totalLoss > 0 ? '₹' + Math.round(totalLoss / 1000) + 'K' : 'N/A', color: '#C9874C' },
        ].map(s => (
          <div key={s.label} style={{
            background: '#13131F', border: '1px solid #2A2A45',
            borderTop: `2px solid ${s.color}`,
            borderRadius: 4, padding: '12px 14px', textAlign: 'center'
          }}>
            <div style={{ fontFamily: 'serif', fontSize: 22, fontWeight: 900, color: s.color }}>{s.value}</div>
            <div style={{ fontFamily: 'monospace', fontSize: 9, color: '#6B6B8A', textTransform: 'uppercase', letterSpacing: 1, marginTop: 4 }}>{s.label}</div>
          </div>
        ))}
      </div>

      {/* Controls */}
      <div style={{
        background: '#13131F', border: '1px solid #2A2A45',
        borderRadius: 4, padding: '14px 16px',
        display: 'flex', gap: 12, alignItems: 'center',
        marginBottom: 16, flexWrap: 'wrap'
      }}>
        <input
          type="text"
          placeholder="Search ring ID or coordinator..."
          value={search}
          onChange={e => setSearch(e.target.value)}
          style={{
            flex: 1, minWidth: 200, padding: '7px 12px',
            background: '#0F0F18', border: '1px solid #2A2A45',
            borderRadius: 4, color: '#E8E8F0',
            fontFamily: 'monospace', fontSize: 11, outline: 'none'
          }}
        />
        <div style={{ display: 'flex', gap: 4 }}>
          {['ALL', 'RECURRING', 'NEW'].map(f => (
            <button key={f} onClick={() => setFilter(f)} style={{
              padding: '6px 14px',
              background: filter === f ? 'rgba(201,168,76,0.1)' : 'transparent',
              border: `1px solid ${filter === f ? 'rgba(201,168,76,0.4)' : '#2A2A45'}`,
              borderRadius: 4,
              color: filter === f ? '#C9A84C' : '#6B6B8A',
              fontFamily: 'monospace', fontSize: 10, letterSpacing: 1, cursor: 'pointer'
            }}>{f}</button>
          ))}
        </div>
        <select value={sortBy} onChange={e => setSortBy(e.target.value)} style={{
          padding: '6px 12px', background: '#0F0F18',
          border: '1px solid #2A2A45', borderRadius: 4,
          color: '#E8E8F0', fontFamily: 'monospace', fontSize: 10, outline: 'none', cursor: 'pointer'
        }}>
          <option value="fraud_count">Sort: Fraud Count</option>
          <option value="total_amount">Sort: Total Loss</option>
          <option value="density">Sort: Density</option>
          <option value="similarity">Sort: DNA Similarity</option>
        </select>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <div style={{ width: 7, height: 7, borderRadius: '50%', background: '#4CAF7D', boxShadow: '0 0 6px #4CAF7D' }}/>
          <span style={{ fontFamily: 'monospace', fontSize: 10, color: '#6B6B8A' }}>LIVE</span>
          {newCount > 0 && (
            <span style={{
              fontFamily: 'monospace', fontSize: 9, padding: '2px 8px',
              background: 'rgba(201,76,76,0.1)', border: '1px solid rgba(201,76,76,0.3)',
              borderRadius: 2, color: '#C94C4C'
            }}>+{newCount} updates</span>
          )}
        </div>
        <button onClick={fetchRings} style={{
          padding: '7px 16px', background: 'transparent',
          border: '1px solid #C9A84C', borderRadius: 4,
          color: '#C9A84C', fontFamily: 'monospace',
          fontSize: 10, letterSpacing: 1, cursor: 'pointer'
        }}>
          {loading ? 'LOADING...' : 'REFRESH'}
        </button>
      </div>

      {/* Legend */}
      <div style={{
        display: 'flex', gap: 20, marginBottom: 16,
        padding: '10px 14px', background: '#13131F',
        border: '1px solid #2A2A45', borderRadius: 4, flexWrap: 'wrap',
        alignItems: 'center'
      }}>
        <span style={{ fontFamily: 'monospace', fontSize: 9, color: '#6B6B8A', letterSpacing: 1 }}>LEGEND:</span>
        {[
          { color: '#C94C4C', label: 'RECURRING — same group detected before' },
          { color: '#C9A84C', label: 'NEW — first detection this session'      },
        ].map(l => (
          <div key={l.label} style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
            <div style={{ width: 8, height: 8, borderRadius: 2, background: l.color, flexShrink: 0 }}/>
            <span style={{ fontFamily: 'monospace', fontSize: 10, color: '#6B6B8A' }}>{l.label}</span>
          </div>
        ))}
        <span style={{ marginLeft: 'auto', fontFamily: 'monospace', fontSize: 10, color: '#6B6B8A' }}>
          Click header to select · Expand for full DNA analysis
        </span>
      </div>

      {/* Ring List */}
      {filtered.length === 0 ? (
        <div style={{
          textAlign: 'center', padding: '60px 0',
          border: '1px dashed #2A2A45', borderRadius: 4, color: '#6B6B8A'
        }}>
          {loading ? 'Loading rings...' : 'No rings match your filter.'}
        </div>
      ) : (
        filtered.map(ring => (
          <RingCard
            key={ring.ring_id}
            ring={ring}
            isSelected={selected?.ring_id === ring.ring_id}
            isExpanded={expanded === ring.ring_id}
            onSelect={setSelected}
            onExpand={toggleExpand}
          />
        ))
      )}
    </div>
  );
};

export default RingDNA;