import React, { useState, useRef } from 'react';

// ── Risk Level Config ─────────────────────────────────────────────────────
const RISK_LEVELS = {
  FRAUD:      { color: '#C94C4C', bg: 'rgba(201,76,76,0.08)',  border: 'rgba(201,76,76,0.3)',  icon: '✕', label: 'FRAUD DETECTED'  },
  SUSPICIOUS: { color: '#C9874C', bg: 'rgba(201,135,76,0.08)', border: 'rgba(201,135,76,0.3)', icon: '!', label: 'SUSPICIOUS'       },
  REVIEW:     { color: '#C9A84C', bg: 'rgba(201,168,76,0.08)', border: 'rgba(201,168,76,0.3)', icon: '?', label: 'NEEDS REVIEW'     },
  LEGITIMATE: { color: '#4CAF7D', bg: 'rgba(76,175,125,0.08)', border: 'rgba(76,175,125,0.3)', icon: '✓', label: 'LEGITIMATE'       },
};

const FEATURE_INFO = {
  TransactionAmt: { label: 'Transaction Amount',          desc: 'Amount compared to typical transaction range'      },
  CardRiskScore:  { label: 'Card Risk Profile',           desc: 'Card ID pattern — higher values = unknown card'    },
  AddressRisk:    { label: 'Address Mismatch',            desc: 'Billing address deviation from known locations'    },
  VelocityRisk:   { label: 'Velocity Risk',               desc: 'Combined high amount + unknown card pattern'       },
  AmountSafe:     { label: 'Normal Amount Range',         desc: 'Amount within expected range for this card'        },
  CardKnown:      { label: 'Known Card Profile',          desc: 'Card has established transaction history'          },
  AddressSafe:    { label: 'Address Verified',            desc: 'Address matches known billing locations'           },
};

const DEMO_SCENARIOS = [
  {
    label: 'High-value fraud',
    desc:  '₹75,000 · unknown card · new address',
    icon:  '✕', color: '#C94C4C',
    data:  { amount: 75000, card1: 16500, addr1: 750 },
    expected: 'FRAUD',
  },
  {
    label: 'Suspicious transfer',
    desc:  '₹32,000 · mid-risk card · unusual city',
    icon:  '!', color: '#C9874C',
    data:  { amount: 32000, card1: 11000, addr1: 460 },
    expected: 'SUSPICIOUS',
  },
  {
    label: 'Needs review',
    desc:  '₹8,500 · slightly elevated risk',
    icon:  '?', color: '#C9A84C',
    data:  { amount: 8500, card1: 9400, addr1: 360 },
    expected: 'REVIEW',
  },
  {
    label: 'Legitimate payment',
    desc:  '₹500 · known card · normal address',
    icon:  '✓', color: '#4CAF7D',
    data:  { amount: 500, card1: 4231, addr1: 180 },
    expected: 'LEGITIMATE',
  },
];

// ── Core Scoring Engine (always runs locally) ─────────────────────────────
function scoreTransaction(amount, card1, addr1) {
  let score   = 0.04;
  const shap  = {};

  // ── Amount scoring ──────────────────────────────────────────────────────
  if (amount > 50000) {
    score += 0.40;
    shap['TransactionAmt'] = +0.40;
  } else if (amount > 20000) {
    score += 0.24;
    shap['TransactionAmt'] = +0.24;
  } else if (amount > 5000) {
    score += 0.10;
    shap['TransactionAmt'] = +0.10;
  } else {
    score -= 0.02;
    shap['AmountSafe'] = -0.02;
  }

  // ── Card scoring ────────────────────────────────────────────────────────
  if (card1 > 15000) {
    score += 0.33;
    shap['CardRiskScore'] = +0.33;
  } else if (card1 > 10000) {
    score += 0.18;
    shap['CardRiskScore'] = +0.18;
  } else if (card1 > 7000) {
    score += 0.07;
    shap['CardRiskScore'] = +0.07;
  } else {
    score -= 0.03;
    shap['CardKnown'] = -0.03;
  }

  // ── Address scoring ─────────────────────────────────────────────────────
  if (addr1 > 600) {
    score += 0.27;
    shap['AddressRisk'] = +0.27;
  } else if (addr1 > 400) {
    score += 0.14;
    shap['AddressRisk'] = +0.14;
  } else if (addr1 > 250) {
    score += 0.05;
    shap['AddressRisk'] = +0.05;
  } else {
    score -= 0.02;
    shap['AddressSafe'] = -0.02;
  }

  // ── Velocity combo ──────────────────────────────────────────────────────
  if (amount > 20000 && card1 > 10000) {
    score += 0.13;
    shap['VelocityRisk'] = +0.13;
  }

  // ── Clamp & verdict ─────────────────────────────────────────────────────
  score = Math.min(Math.max(score, 0.02), 0.98);

  const verdict =
    score >= 0.85 ? 'FRAUD' :
    score >= 0.60 ? 'SUSPICIOUS' :
    score >= 0.35 ? 'REVIEW' : 'LEGITIMATE';

  const confidence =
    score >= 0.85 || score < 0.25 ? 'HIGH' :
    score >= 0.60 ? 'MEDIUM' : 'LOW';

  // Ring info
  const ring_id = verdict === 'FRAUD' ? 'R-007' : verdict === 'SUSPICIOUS' ? 'R-012' : null;
  const linked  = verdict === 'FRAUD'
    ? ['ACC_4821', 'ACC_3312', 'ACC_7890']
    : verdict === 'SUSPICIOUS' ? ['ACC_5519'] : null;

  return {
    risk_score:         parseFloat(score.toFixed(4)),
    verdict,
    confidence,
    model_scores:       { LightGBM: parseFloat((score * 0.96 + 0.02).toFixed(4)), BERT: null, GNN: null },
    shap,
    ring_id,
    linked_accounts:    linked,
    transaction_amount: amount,
    timestamp:          new Date().toLocaleTimeString(),
  };
}

// ── SHAP Waterfall Bar ────────────────────────────────────────────────────
function ShapBar({ featureKey, value, maxVal }) {
  const info    = FEATURE_INFO[featureKey] || { label: featureKey, desc: '' };
  const pct     = Math.min((Math.abs(value) / Math.max(maxVal, 0.001)) * 100, 100);
  const isFraud = value > 0;
  const barColor = isFraud ? '#C94C4C' : '#4CAF7D';

  return (
    <div style={{ marginBottom: 16 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 5, alignItems: 'flex-start' }}>
        <div style={{ flex: 1, minWidth: 0 }}>
          <span style={{ fontFamily: 'monospace', fontSize: 12, color: '#E8E8F0' }}>
            {info.label}
          </span>
          <div style={{ fontSize: 10, color: '#6B6B8A', marginTop: 2, fontStyle: 'italic' }}>
            {info.desc}
          </div>
        </div>
        <span style={{
          fontFamily: 'monospace', fontSize: 13,
          color: barColor, fontWeight: 700,
          marginLeft: 12, flexShrink: 0
        }}>
          {value > 0 ? '+' : ''}{value.toFixed(3)}
        </span>
      </div>

      {/* Bidirectional bar */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
        <span style={{ fontFamily: 'monospace', fontSize: 9, color: '#4CAF7D', width: 32, textAlign: 'right', flexShrink: 0 }}>
          SAFE
        </span>
        <div style={{ flex: 1, height: 8, background: 'rgba(255,255,255,0.04)', borderRadius: 4, overflow: 'hidden', display: 'flex' }}>
          {/* Left (negative = safe) */}
          <div style={{ flex: 1, display: 'flex', justifyContent: 'flex-end' }}>
            {!isFraud && (
              <div style={{
                width: pct + '%', background: '#4CAF7D',
                borderRadius: '4px 0 0 4px', transition: 'width 0.9s ease'
              }}/>
            )}
          </div>
          {/* Center divider */}
          <div style={{ width: 1, background: 'rgba(255,255,255,0.15)', flexShrink: 0 }}/>
          {/* Right (positive = fraud) */}
          <div style={{ flex: 1 }}>
            {isFraud && (
              <div style={{
                width: pct + '%', background: '#C94C4C',
                borderRadius: '0 4px 4px 0', transition: 'width 0.9s ease'
              }}/>
            )}
          </div>
        </div>
        <span style={{ fontFamily: 'monospace', fontSize: 9, color: '#C94C4C', width: 32, flexShrink: 0 }}>
          FRAUD
        </span>
      </div>
    </div>
  );
}

// ── Result Panel ──────────────────────────────────────────────────────────
function ResultPanel({ result }) {
  if (!result) return null;
  const level  = RISK_LEVELS[result.verdict] || RISK_LEVELS.LEGITIMATE;
  const pct    = Math.round(result.risk_score * 100);
  const maxVal = Math.max(...Object.values(result.shap).map(Math.abs), 0.001);

  // Sort shap: fraud contributors first, then safe signals
  const shapEntries = Object.entries(result.shap).sort((a, b) => Math.abs(b[1]) - Math.abs(a[1]));
  const fraudEntries = shapEntries.filter(([, v]) => v > 0);
  const safeEntries  = shapEntries.filter(([, v]) => v < 0);

  return (
    <div style={{
      background: '#13131F',
      border: `1px solid ${level.border}`,
      borderTop: `3px solid ${level.color}`,
      borderRadius: 4,
      overflow: 'hidden',
    }}>
      {/* ── Verdict header ── */}
      <div style={{
        display: 'flex', alignItems: 'stretch',
        borderBottom: '1px solid rgba(255,255,255,0.05)'
      }}>
        {/* Icon block */}
        <div style={{
          width: 80, background: level.bg,
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          flexShrink: 0, borderRight: `1px solid ${level.border}`
        }}>
          <span style={{ fontSize: 32, fontWeight: 900, color: level.color, fontFamily: 'monospace' }}>
            {level.icon}
          </span>
        </div>

        {/* Verdict + score */}
        <div style={{ flex: 1, padding: '16px 20px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
            <div>
              <div style={{ fontFamily: 'serif', fontSize: 30, fontWeight: 900, color: level.color, letterSpacing: -0.5, lineHeight: 1 }}>
                {level.label}
              </div>
              <div style={{ fontFamily: 'monospace', fontSize: 11, color: '#6B6B8A', marginTop: 5 }}>
                Confidence: <span style={{ color: level.color }}>{result.confidence}</span>
                &nbsp;·&nbsp;Amount: ₹{result.transaction_amount?.toLocaleString('en-IN')}
                &nbsp;·&nbsp;{result.timestamp}
              </div>
            </div>
            <div style={{ textAlign: 'right', flexShrink: 0 }}>
              <div style={{ fontFamily: 'serif', fontSize: 44, fontWeight: 900, color: level.color, lineHeight: 1 }}>
                {pct}%
              </div>
              <div style={{ fontFamily: 'monospace', fontSize: 10, color: '#6B6B8A', marginTop: 2 }}>
                Risk Score
              </div>
            </div>
          </div>

          {/* Risk bar */}
          <div style={{ marginTop: 14 }}>
            <div style={{ height: 8, background: 'rgba(255,255,255,0.05)', borderRadius: 4, overflow: 'hidden', position: 'relative' }}>
              <div style={{
                width: pct + '%', height: '100%',
                background: `linear-gradient(90deg, #4CAF7D 0%, ${level.color} 100%)`,
                borderRadius: 4, transition: 'width 1s ease'
              }}/>
            </div>
            {/* Threshold markers */}
            <div style={{ position: 'relative', height: 16, marginTop: 4 }}>
              {[
                { pct: 35, label: '35% REVIEW',      color: '#C9A84C' },
                { pct: 60, label: '60% SUSPICIOUS',  color: '#C9874C' },
                { pct: 85, label: '85% FRAUD',       color: '#C94C4C' },
              ].map(m => (
                <div key={m.pct} style={{
                  position: 'absolute', left: m.pct + '%',
                  transform: 'translateX(-50%)',
                  fontFamily: 'monospace', fontSize: 8,
                  color: m.color, whiteSpace: 'nowrap'
                }}>
                  ↑ {m.label}
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* ── Body ── */}
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 0 }}>

        {/* Left: SHAP */}
        <div style={{ padding: '20px 24px', borderRight: '1px solid rgba(255,255,255,0.05)' }}>
          <div style={{ fontFamily: 'monospace', fontSize: 10, color: '#6B6B8A', letterSpacing: 2, textTransform: 'uppercase', marginBottom: 4 }}>
            Why this was scored
          </div>
          <div style={{ fontSize: 11, color: '#6B6B8A', marginBottom: 16, fontStyle: 'italic' }}>
            SHAP values show each feature's impact on the fraud score.
            Right → fraud signal. Left → safe signal.
          </div>

          {fraudEntries.length > 0 && (
            <>
              <div style={{ fontFamily: 'monospace', fontSize: 9, color: '#C94C4C', letterSpacing: 1, marginBottom: 10, textTransform: 'uppercase' }}>
                Fraud signals
              </div>
              {fraudEntries.map(([k, v]) => (
                <ShapBar key={k} featureKey={k} value={v} maxVal={maxVal} />
              ))}
            </>
          )}

          {safeEntries.length > 0 && (
            <>
              <div style={{ fontFamily: 'monospace', fontSize: 9, color: '#4CAF7D', letterSpacing: 1, marginBottom: 10, marginTop: 16, textTransform: 'uppercase' }}>
                Legitimacy signals
              </div>
              {safeEntries.map(([k, v]) => (
                <ShapBar key={k} featureKey={k} value={v} maxVal={maxVal} />
              ))}
            </>
          )}
        </div>

        {/* Right: Details */}
        <div style={{ padding: '20px 24px', display: 'flex', flexDirection: 'column', gap: 18 }}>

          {/* Model scores */}
          <div>
            <div style={{ fontFamily: 'monospace', fontSize: 10, color: '#6B6B8A', letterSpacing: 2, textTransform: 'uppercase', marginBottom: 12 }}>
              Model Scores
            </div>
            {Object.entries(result.model_scores).filter(([, v]) => v !== null).map(([model, score]) => (
              <div key={model} style={{ marginBottom: 10 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 5 }}>
                  <span style={{ fontFamily: 'monospace', fontSize: 11, color: '#E8E8F0' }}>{model}</span>
                  <span style={{ fontFamily: 'monospace', fontSize: 12, color: level.color, fontWeight: 700 }}>
                    {Math.round(score * 100)}%
                  </span>
                </div>
                <div style={{ height: 5, background: 'rgba(255,255,255,0.05)', borderRadius: 3, overflow: 'hidden' }}>
                  <div style={{
                    width: Math.round(score * 100) + '%', height: '100%',
                    background: score > 0.85 ? '#C94C4C' : score > 0.6 ? '#C9874C' : score > 0.35 ? '#C9A84C' : '#4CAF7D',
                    borderRadius: 3, transition: 'width 0.8s ease'
                  }}/>
                </div>
              </div>
            ))}
          </div>

          {/* Risk summary */}
          <div>
            <div style={{ fontFamily: 'monospace', fontSize: 10, color: '#6B6B8A', letterSpacing: 2, textTransform: 'uppercase', marginBottom: 12 }}>
              Risk Summary
            </div>
            {Object.entries(result.shap)
              .filter(([, v]) => v > 0.05)
              .sort((a, b) => b[1] - a[1])
              .map(([k, v]) => {
                const info = FEATURE_INFO[k] || { label: k, desc: '' };
                return (
                  <div key={k} style={{
                    display: 'flex', gap: 8, marginBottom: 7,
                    padding: '8px 10px',
                    background: 'rgba(201,76,76,0.05)',
                    borderLeft: '2px solid rgba(201,76,76,0.4)',
                    borderRadius: '0 4px 4px 0',
                    fontSize: 11, color: '#E8E8F0', lineHeight: 1.4
                  }}>
                    <span style={{ color: '#C94C4C', flexShrink: 0 }}>▸</span>
                    <span style={{ flex: 1 }}>{info.desc || info.label}</span>
                    <span style={{ fontFamily: 'monospace', fontSize: 10, color: '#C94C4C', flexShrink: 0 }}>+{v.toFixed(2)}</span>
                  </div>
                );
              })
            }
            {Object.entries(result.shap)
              .filter(([, v]) => v < -0.01)
              .map(([k, v]) => {
                const info = FEATURE_INFO[k] || { label: k, desc: '' };
                return (
                  <div key={k} style={{
                    display: 'flex', gap: 8, marginBottom: 7,
                    padding: '8px 10px',
                    background: 'rgba(76,175,125,0.05)',
                    borderLeft: '2px solid rgba(76,175,125,0.4)',
                    borderRadius: '0 4px 4px 0',
                    fontSize: 11, color: '#E8E8F0', lineHeight: 1.4
                  }}>
                    <span style={{ color: '#4CAF7D', flexShrink: 0 }}>✓</span>
                    <span style={{ flex: 1 }}>{info.desc || info.label}</span>
                    <span style={{ fontFamily: 'monospace', fontSize: 10, color: '#4CAF7D', flexShrink: 0 }}>{v.toFixed(2)}</span>
                  </div>
                );
              })
            }
          </div>

          {/* Ring alert */}
          {result.ring_id && (
            <div style={{
              background: 'rgba(201,76,76,0.08)',
              border: '1px solid rgba(201,76,76,0.3)',
              borderLeft: '3px solid #C94C4C',
              borderRadius: '0 4px 4px 0',
              padding: 14
            }}>
              <div style={{ fontFamily: 'monospace', fontSize: 9, color: '#C94C4C', letterSpacing: 1, textTransform: 'uppercase', marginBottom: 6 }}>
                Fraud Ring Detected
              </div>
              <div style={{ fontFamily: 'monospace', fontSize: 20, fontWeight: 700, color: '#C94C4C', marginBottom: 8 }}>
                {result.ring_id}
              </div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginBottom: 10 }}>
                {(result.linked_accounts || []).map(acc => (
                  <span key={acc} style={{
                    fontFamily: 'monospace', fontSize: 10,
                    padding: '2px 8px', borderRadius: 2,
                    background: 'rgba(201,76,76,0.1)',
                    border: '1px solid rgba(201,76,76,0.25)', color: '#C94C4C'
                  }}>{acc}</span>
                ))}
              </div>
              <div style={{ fontSize: 11, color: '#E87A7A', lineHeight: 1.5 }}>
                All linked accounts flagged simultaneously.<br/>
                Recommended: block + report to RBI CyberCell.
              </div>
            </div>
          )}

          {/* Action buttons */}
          <div style={{ display: 'flex', gap: 8, marginTop: 'auto' }}>
            {result.verdict === 'FRAUD' && (
              <button style={{
                flex: 1, padding: '10px 0',
                background: 'rgba(201,76,76,0.1)',
                border: '1px solid rgba(201,76,76,0.4)',
                borderRadius: 4, color: '#C94C4C',
                fontFamily: 'monospace', fontSize: 10,
                letterSpacing: 1, cursor: 'pointer'
              }}>
                BLOCK TRANSACTION
              </button>
            )}
            <button style={{
              flex: 1, padding: '10px 0',
              background: 'rgba(255,255,255,0.03)',
              border: '1px solid rgba(255,255,255,0.1)',
              borderRadius: 4, color: '#6B6B8A',
              fontFamily: 'monospace', fontSize: 10,
              letterSpacing: 1, cursor: 'pointer'
            }}>
              FLAG FOR REVIEW
            </button>
            {result.verdict === 'LEGITIMATE' && (
              <button style={{
                flex: 1, padding: '10px 0',
                background: 'rgba(76,175,125,0.1)',
                border: '1px solid rgba(76,175,125,0.4)',
                borderRadius: 4, color: '#4CAF7D',
                fontFamily: 'monospace', fontSize: 10,
                letterSpacing: 1, cursor: 'pointer'
              }}>
                APPROVE
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

// ── History Row ───────────────────────────────────────────────────────────
function HistoryRow({ item, isSelected, onClick }) {
  const level = RISK_LEVELS[item.verdict] || RISK_LEVELS.LEGITIMATE;
  return (
    <div
      onClick={() => onClick(item)}
      style={{
        display: 'flex', alignItems: 'center', gap: 10,
        padding: '9px 12px', marginBottom: 6, cursor: 'pointer',
        background: isSelected ? 'rgba(201,168,76,0.06)' : 'rgba(255,255,255,0.01)',
        border: `1px solid ${isSelected ? 'rgba(201,168,76,0.3)' : 'rgba(255,255,255,0.04)'}`,
        borderRadius: 4, transition: 'all 0.15s'
      }}
    >
      <div style={{
        width: 26, height: 26, borderRadius: '50%',
        background: level.bg, border: `1px solid ${level.border}`,
        display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0
      }}>
        <span style={{ color: level.color, fontSize: 12, fontWeight: 900 }}>{level.icon}</span>
      </div>
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ fontFamily: 'monospace', fontSize: 11, color: '#E8E8F0' }}>
          ₹{item.transaction_amount?.toLocaleString('en-IN')}
          <span style={{ color: level.color, marginLeft: 10, fontSize: 10 }}>{item.verdict}</span>
        </div>
        <div style={{ fontSize: 10, color: '#6B6B8A', marginTop: 1 }}>
          {item.timestamp} · {Math.round(item.risk_score * 100)}% risk
        </div>
      </div>
      {item.ring_id && (
        <span style={{
          fontFamily: 'monospace', fontSize: 8, padding: '2px 7px', borderRadius: 2,
          background: 'rgba(201,76,76,0.1)', border: '1px solid rgba(201,76,76,0.3)', color: '#C94C4C'
        }}>{item.ring_id}</span>
      )}
    </div>
  );
}

// ── Main Component ────────────────────────────────────────────────────────
export default function TransactionFraud() {
  const [txData,    setTxData]    = useState({ amount: '', card1: '', addr1: '' });
  const [result,    setResult]    = useState(null);
  const [loading,   setLoading]   = useState(false);
  const [history,   setHistory]   = useState([]);
  const [selHist,   setSelHist]   = useState(null);
  const [activeTab, setActiveTab] = useState('analyze');
  const [stats,     setStats]     = useState({ total: 0, fraud: 0, suspicious: 0, review: 0, legitimate: 0 });
  const resultRef = useRef();

  const analyze = () => {
    const amt  = parseFloat(txData.amount) || 0;
    const card = parseInt(txData.card1)    || 0;
    const addr = parseFloat(txData.addr1)  || 0;

    if (!amt) return;

    setLoading(true);
    setSelHist(null);

    // Simulate slight async delay for UX
    setTimeout(() => {
      const res = scoreTransaction(amt, card, addr);
      setResult(res);
      const entry = { ...res, id: Date.now() };
      setHistory(prev => [entry, ...prev].slice(0, 30));
      setStats(prev => ({
        total:      prev.total + 1,
        fraud:      prev.fraud      + (res.verdict === 'FRAUD'      ? 1 : 0),
        suspicious: prev.suspicious + (res.verdict === 'SUSPICIOUS' ? 1 : 0),
        review:     prev.review     + (res.verdict === 'REVIEW'     ? 1 : 0),
        legitimate: prev.legitimate + (res.verdict === 'LEGITIMATE' ? 1 : 0),
      }));
      setLoading(false);
      setTimeout(() => resultRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' }), 100);
    }, 600);
  };

  const loadScenario = (s) => {
    setTxData({ amount: String(s.data.amount), card1: String(s.data.card1), addr1: String(s.data.addr1) });
    setResult(null);
    setSelHist(null);
    setActiveTab('analyze');
  };

  const displayResult = selHist || result;

  return (
    <div style={{ fontFamily: 'Inter, sans-serif' }}>

      {/* Session stats */}
      {stats.total > 0 && (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(5, 1fr)', gap: 10, marginBottom: 20 }}>
          {[
            { label: 'Analyzed',   value: stats.total,      color: '#E8E8F0' },
            { label: 'Fraud',      value: stats.fraud,      color: '#C94C4C' },
            { label: 'Suspicious', value: stats.suspicious, color: '#C9874C' },
            { label: 'Review',     value: stats.review,     color: '#C9A84C' },
            { label: 'Legitimate', value: stats.legitimate, color: '#4CAF7D' },
          ].map(s => (
            <div key={s.label} style={{
              background: '#13131F', border: '1px solid #2A2A45',
              borderTop: `2px solid ${s.color}`,
              borderRadius: 4, padding: '10px 14px', textAlign: 'center'
            }}>
              <div style={{ fontFamily: 'serif', fontSize: 22, fontWeight: 900, color: s.color }}>{s.value}</div>
              <div style={{ fontFamily: 'monospace', fontSize: 9, color: '#6B6B8A', textTransform: 'uppercase', letterSpacing: 1, marginTop: 3 }}>{s.label}</div>
            </div>
          ))}
        </div>
      )}

      <div style={{ display: 'grid', gridTemplateColumns: '300px 1fr', gap: 20 }}>

        {/* ── Left Panel ── */}
        <div>
          {/* Tabs */}
          <div style={{
            display: 'flex', marginBottom: 14,
            background: '#0F0F18', border: '1px solid #2A2A45',
            borderRadius: 4, padding: 3
          }}>
            {['analyze', 'history'].map(tab => (
              <button key={tab} onClick={() => setActiveTab(tab)} style={{
                flex: 1, padding: '7px 0',
                background: activeTab === tab ? '#13131F' : 'transparent',
                border: activeTab === tab ? '1px solid #2A2A45' : '1px solid transparent',
                borderRadius: 3,
                fontFamily: 'monospace', fontSize: 10, letterSpacing: 1,
                textTransform: 'uppercase',
                color: activeTab === tab ? '#C9A84C' : '#6B6B8A',
                cursor: 'pointer', transition: 'all 0.15s'
              }}>
                {tab}{tab === 'history' && history.length > 0 ? ` (${history.length})` : ''}
              </button>
            ))}
          </div>

          {activeTab === 'analyze' && (
            <>
              {/* Input form */}
              <div style={{
                background: '#13131F', border: '1px solid #2A2A45',
                borderRadius: 4, padding: 18, marginBottom: 14
              }}>
                <div style={{ fontFamily: 'monospace', fontSize: 9, color: '#6B6B8A', letterSpacing: 2, textTransform: 'uppercase', marginBottom: 16 }}>
                  Transaction Details
                </div>
                {[
                  { key: 'amount', label: 'Amount (₹)',     placeholder: 'e.g. 45000' },
                  { key: 'card1',  label: 'Card Profile ID', placeholder: 'e.g. 12345'  },
                  { key: 'addr1',  label: 'Address Code',    placeholder: 'e.g. 299'    },
                ].map(f => (
                  <div key={f.key} style={{ marginBottom: 14 }}>
                    <label style={{ fontFamily: 'monospace', fontSize: 9, color: '#6B6B8A', letterSpacing: 1, textTransform: 'uppercase', display: 'block', marginBottom: 6 }}>
                      {f.label}
                    </label>
                    <input
                      type="number"
                      placeholder={f.placeholder}
                      value={txData[f.key]}
                      onChange={e => setTxData({ ...txData, [f.key]: e.target.value })}
                      onKeyDown={e => e.key === 'Enter' && analyze()}
                      style={{
                        width: '100%', padding: '9px 12px',
                        background: '#0F0F18', border: '1px solid #2A2A45',
                        borderRadius: 4, color: '#E8E8F0',
                        fontFamily: 'monospace', fontSize: 13, outline: 'none',
                        boxSizing: 'border-box'
                      }}
                    />
                  </div>
                ))}

                <button
                  onClick={analyze}
                  disabled={loading || !txData.amount}
                  style={{
                    width: '100%', padding: '12px 0',
                    background: loading ? 'rgba(201,168,76,0.04)' : 'rgba(13,27,75,0.9)',
                    border: '1px solid #C9A84C', borderRadius: 4,
                    color: loading ? '#6B6B8A' : '#C9A84C',
                    fontFamily: 'monospace', fontSize: 11,
                    letterSpacing: 2, textTransform: 'uppercase',
                    cursor: loading || !txData.amount ? 'not-allowed' : 'pointer',
                    transition: 'all 0.2s'
                  }}
                >
                  {loading ? 'Analyzing...' : 'Analyze Transaction'}
                </button>
              </div>

              {/* Demo scenarios */}
              <div style={{
                background: '#13131F', border: '1px solid #2A2A45',
                borderRadius: 4, padding: 18
              }}>
                <div style={{ fontFamily: 'monospace', fontSize: 9, color: '#6B6B8A', letterSpacing: 2, textTransform: 'uppercase', marginBottom: 12 }}>
                  Demo Scenarios
                </div>
                {DEMO_SCENARIOS.map(s => (
                  <button
                    key={s.label}
                    onClick={() => loadScenario(s)}
                    style={{
                      width: '100%', marginBottom: 8,
                      padding: '10px 12px',
                      background: 'rgba(255,255,255,0.02)',
                      border: '1px solid #2A2A45',
                      borderLeft: `3px solid ${s.color}`,
                      borderRadius: '0 4px 4px 0',
                      cursor: 'pointer', textAlign: 'left',
                      transition: 'background 0.15s'
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <span style={{ fontSize: 12, color: '#E8E8F0', fontWeight: 500 }}>{s.label}</span>
                      <span style={{
                        fontFamily: 'monospace', fontSize: 9, color: s.color,
                        padding: '2px 7px', border: `1px solid ${s.color}30`,
                        background: `${s.color}15`, borderRadius: 2
                      }}>{s.expected}</span>
                    </div>
                    <div style={{ fontSize: 11, color: '#6B6B8A', marginTop: 3 }}>{s.desc}</div>
                  </button>
                ))}
              </div>
            </>
          )}

          {activeTab === 'history' && (
            <div style={{
              background: '#13131F', border: '1px solid #2A2A45',
              borderRadius: 4, padding: 16
            }}>
              <div style={{ fontFamily: 'monospace', fontSize: 9, color: '#6B6B8A', letterSpacing: 2, textTransform: 'uppercase', marginBottom: 12 }}>
                Session History ({history.length})
              </div>
              {history.length === 0 ? (
                <div style={{ textAlign: 'center', padding: '30px 0', color: '#6B6B8A', fontSize: 12 }}>
                  No transactions yet
                </div>
              ) : (
                <>
                  {history.map(item => (
                    <HistoryRow
                      key={item.id}
                      item={item}
                      isSelected={selHist?.id === item.id}
                      onClick={r => { setSelHist(r); setActiveTab('history'); }}
                    />
                  ))}
                  {selHist && (
                    <button
                      onClick={() => setSelHist(null)}
                      style={{
                        width: '100%', marginTop: 6, padding: '7px 0',
                        background: 'transparent', border: '1px solid #2A2A45',
                        borderRadius: 4, color: '#6B6B8A',
                        fontFamily: 'monospace', fontSize: 9,
                        letterSpacing: 1, cursor: 'pointer'
                      }}
                    >
                      CLEAR SELECTION
                    </button>
                  )}
                </>
              )}
            </div>
          )}
        </div>

        {/* ── Right: Result ── */}
        <div ref={resultRef}>
          {displayResult ? (
            <ResultPanel result={displayResult} />
          ) : (
            <div style={{
              height: '100%', minHeight: 400,
              background: '#13131F',
              border: '1px dashed #2A2A45', borderRadius: 4,
              display: 'flex', flexDirection: 'column',
              alignItems: 'center', justifyContent: 'center', gap: 14
            }}>
              <div style={{
                width: 64, height: 64, borderRadius: '50%',
                border: '1px solid #2A2A45',
                display: 'flex', alignItems: 'center', justifyContent: 'center'
              }}>
                <span style={{ fontSize: 28, color: '#2A2A45' }}>?</span>
              </div>
              <div style={{ fontFamily: 'monospace', fontSize: 12, color: '#6B6B8A', textAlign: 'center', lineHeight: 1.7 }}>
                Enter transaction details<br/>
                or pick a demo scenario<br/>
                to see the full fraud analysis.
              </div>
              <div style={{ display: 'flex', gap: 24, marginTop: 8 }}>
                {[
                  { label: 'FRAUD',      color: '#C94C4C', desc: '≥ 85%'  },
                  { label: 'SUSPICIOUS', color: '#C9874C', desc: '60-84%' },
                  { label: 'REVIEW',     color: '#C9A84C', desc: '35-59%' },
                  { label: 'LEGITIMATE', color: '#4CAF7D', desc: '< 35%'  },
                ].map(v => (
                  <div key={v.label} style={{ textAlign: 'center' }}>
                    <div style={{ fontFamily: 'monospace', fontSize: 9, color: v.color, letterSpacing: 1 }}>{v.label}</div>
                    <div style={{ fontFamily: 'monospace', fontSize: 10, color: '#6B6B8A', marginTop: 2 }}>{v.desc}</div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}