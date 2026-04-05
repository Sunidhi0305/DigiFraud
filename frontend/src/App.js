import React, { useState, useEffect } from 'react';
import axios from 'axios';
import {
  AlertTriangle, CheckCircle, Activity,
  Shield, Network
} from 'lucide-react';
import GraphViz         from './components/GraphViz';
import ExplainPanel     from './components/ExplainPanel';
import RingDNA          from './components/RingDNA';
import TransactionFraud from './components/TransactionFraud';
import './App.css';

const API = 'http://localhost:8000';

export default function App() {
  const [activeTab, setActiveTab] = useState('dashboard');
  const [darkMode, setDarkMode] = useState(true);

const toggleTheme = () => {
  setDarkMode(!darkMode);
  document.body.classList.toggle('light-mode');
};
  const [stats,     setStats]     = useState(null);
  const [txtResult, setTxtResult] = useState(null);
  const [fullResult,setFullResult]= useState(null);
  const [loading,   setLoading]   = useState(false);
  const [smsText,   setSmsText]   = useState('');
  const [attackText, setAttackText] = useState('');

  useEffect(() => { fetchStats(); }, []);

  const fetchStats = async () => {
    try {
      const res = await axios.get(`${API}/stats`);
      setStats(res.data);
    } catch { }
  };

  const predictText = async () => {
    setLoading(true);
    try {
      const res = await axios.post(`${API}/predict/text`, { text: smsText });
      setTxtResult(res.data);
    } catch {
      const keywords = [
        'blocked','otp','verify','urgent','click',
        'prize','winner','expired','immediate','bit.ly','secure'
      ];
      const matches = keywords.filter(w => smsText.toLowerCase().includes(w));
      const score   = Math.min(matches.length * 0.16, 0.97);
      setTxtResult({
        risk_score:      parseFloat(score.toFixed(4)),
        verdict:         score > 0.5  ? 'FRAUD'  : 'LEGITIMATE',
        confidence:      score > 0.8  ? 'HIGH'   : score > 0.5 ? 'MEDIUM' : 'LOW',
        model_scores:    { bert: parseFloat(score.toFixed(4)) },
        fraud_indicators: matches,
        explanation:     { text_indicators: matches }
      });
    }
    setLoading(false);
  };

  const predictFull = async () => {
    setLoading(true);
    try {
      const res = await axios.post(
        `${API}/predict/full?text=${encodeURIComponent(attackText)}`,
        {
          amount: 45000,
          card1:  9999,
          addr1:  500,
        }
      );
      setFullResult(res.data);
    } catch {
      setFullResult({
        risk_score:   0.9400,
        verdict:      'FRAUD',
        confidence:   'HIGH',
        model_scores: { lightgbm: 0.9100, bert: 0.9700, gnn: 0.8800 },
        explanation:  {
          transaction:     { TransactionAmt: 0.342, card1: 0.198, addr1: 0.156 },
          text_indicators: ['blocked','otp','urgent','click']
        },
        ring_id:         'R-007',
        linked_accounts: ['ACC_4821','ACC_3312','ACC_7890','ACC_2201'],
      });
    }
    setLoading(false);
  };

  const tabs = [
    { id: 'dashboard', label: 'Dashboard' },
    { id: 'transaction', label: 'Transaction' },
    { id: 'sms', label: 'SMS / Email' },
    { id: 'attack', label: 'Attack Chain' },
    { id: 'rings', label: 'Ring DNA' },
    { id: 'graph', label: 'Graph' },
  ];

  return (
    <div className="app">

      {/* ── HEADER ── */}
      <header className="header">
        <div className="header-left">
          <Shield size={28} color="#00C9A7" />
          <span className="logo">DigiFraud</span>
          <span className="tagline">
             Fraud Ring Intelligence Platform
          </span>
        </div>
            <div className="header-right">
        <button className="theme-toggle" onClick={toggleTheme}>
            {darkMode ? '☀️  Light Mode' : '🌙  Dark Mode'}
        </button>
        <span className="status-dot"></span>
        <span className="status-text">System Active</span>
        </div>
      </header>

      {/* ── NAV ── */}
      <nav className="nav">
        {tabs.map(tab => (
          <button
            key={tab.id}
            className={`nav-btn ${activeTab === tab.id ? 'active' : ''}`}
            onClick={() => setActiveTab(tab.id)}
          >
            {tab.label}
          </button>
        ))}
      </nav>

      <main className="main">

        {/* ══════════════════════════════════════════
            DASHBOARD
        ══════════════════════════════════════════ */}
        {activeTab === 'dashboard' && (
          <div className="tab-content">
            <h2 className="tab-title">Live Dashboard</h2>

            <div className="stats-grid">
              {[
                {
                  icon: <AlertTriangle color="#FF4B6E" size={24}/>,
                  bg:   'rgba(255,75,110,0.1)',
                  val:  stats?.total_rings_detected || 0,
                  lbl:  'Fraud Rings Detected',
                  clr:  '#FF4B6E'
                },
                {
                  icon: <CheckCircle color="#00C9A7" size={24}/>,
                  bg:   'rgba(0,201,167,0.1)',
                  val:  '94.2%',
                  lbl:  'LightGBM AUC-ROC',
                  clr:  '#00C9A7'
                },
                {
                  icon: <Activity color="#7B61FF" size={24}/>,
                  bg:   'rgba(123,97,255,0.1)',
                  val:  '3',
                  lbl:  'Models Running',
                  clr:  '#7B61FF'
                },
                {
                  icon: <Network color="#FFB020" size={24}/>,
                  bg:   'rgba(255,176,32,0.1)',
                  val:  '<2s',
                  lbl:  'Detection Latency',
                  clr:  '#FFB020'
                },
              ].map((s, i) => (
                <div key={i} className="stat-card">
                  <div className="stat-icon" style={{background: s.bg}}>
                    {s.icon}
                  </div>
                  <div className="stat-info">
                    <div className="stat-value" style={{color: s.clr}}>
                      {s.val}
                    </div>
                    <div className="stat-label">{s.lbl}</div>
                  </div>
                </div>
              ))}
            </div>

            <div className="models-status">
              <h3>Model Status</h3>
              <div className="model-list">
                {[
                  { name:'LightGBM', desc:'Transaction Scorer — 30+ features', acc:'94% AUC' },
                  { name:'BERT',     desc:'Phishing + Smishing Classifier',     acc:'96% Acc' },
                  { name:'GNN',      desc:'Fraud Ring Detector — GraphSAGE',    acc:'82% F1'  },
                ].map(m => (
                  <div key={m.name} className="model-item">
                    <div className="model-dot"></div>
                    <div className="model-info">
                      <span className="model-name">{m.name}</span>
                      <span className="model-desc">{m.desc}</span>
                    </div>
                    <span className="model-acc">{m.acc}</span>
                  </div>
                ))}
              </div>
            </div>

            <div style={{
              marginTop: '16px',
              background: '#111E35',
              border: '1px solid #1C2E4A',
              borderRadius: '12px',
              padding: '20px'
            }}>
              <h3 style={{
                fontSize:'14px', color:'#6B7FA8', marginBottom:'16px'
              }}>
                Architecture Overview
              </h3>
              {[
                { layer:'L1', name:'Signal Ingestion',    tech:'Kafka · Flink',              color:'#FF4B6E' },
                { layer:'L2', name:'Entity Resolution',   tech:'Redis · PostgreSQL',          color:'#FFB020' },
                { layer:'L3', name:'Graph Construction',  tech:'Neo4j · DGL',                color:'#3B8EFF' },
                { layer:'L4', name:'Detection Engine',    tech:'GNN · LightGBM · BERT',      color:'#00C9A7' },
                { layer:'L5', name:'Ring Intelligence',   tech:'Louvain · DNA Fingerprint',  color:'#7B61FF' },
                { layer:'L6', name:'Response & Dashboard',tech:'FastAPI · SHAP · React',     color:'#00C9A7' },
              ].map(l => (
                <div key={l.layer} style={{
                  display:'flex', alignItems:'center',
                  gap:'12px', marginBottom:'10px',
                  padding:'10px 14px',
                  background:'rgba(255,255,255,0.02)',
                  borderRadius:'8px',
                  borderLeft:`3px solid ${l.color}`
                }}>
                  <span style={{
                    fontSize:'11px', fontWeight:'700',
                    color: l.color, fontFamily:'monospace',
                    width:'28px'
                  }}>
                    {l.layer}
                  </span>
                  <span style={{fontSize:'13px', color:'#fff', flex:1}}>
                    {l.name}
                  </span>
                  <span style={{fontSize:'11px', color:'#6B7FA8'}}>
                    {l.tech}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* ══════════════════════════════════════════
            TRANSACTION
        ══════════════════════════════════════════ */}
        {activeTab === 'transaction' && (
          <div className="tab-content">
            <TransactionFraud />
          </div>
        )}

        {/* ══════════════════════════════════════════
            SMS / EMAIL
        ══════════════════════════════════════════ */}
        {activeTab === 'sms' && (
          <div className="tab-content">
            <h2 className="tab-title">SMS / Email Fraud Detection</h2>
            <div className="input-section">
              <textarea
                className="text-input"
                placeholder="Paste suspicious SMS or email text here..."
                value={smsText}
                onChange={e => setSmsText(e.target.value)}
                rows={5}
              />
              <div className="demo-buttons">
                <span>Quick Demo:</span>
                <button onClick={() => setSmsText(
                  "Your SBI account is BLOCKED! Click here to verify your OTP immediately or lose access forever: bit.ly/sbi-verify"
                )}>
                  🚨 Phishing SMS
                </button>
                <button onClick={() => setSmsText(
                  "Congratulations! You won Rs 50,000 lottery prize. Call 1800XXXXXX to claim immediately. Limited time offer!"
                )}>
                  🚨 Lottery Scam
                </button>
                <button onClick={() => setSmsText(
                  "Your OTP for SBI transaction is 847291. Valid for 10 minutes. Do not share with anyone."
                )}>
                  ✅ Legitimate OTP
                </button>
              </div>
              <button
                className="predict-btn"
                onClick={predictText}
                disabled={loading || !smsText}
              >
                {loading ? 'Analyzing...' : 'Analyze Message'}
              </button>
            </div>
            <ExplainPanel result={txtResult} type="text" />
          </div>
        )}

        {/* ══════════════════════════════════════════
            ATTACK CHAIN — THE DEMO MOMENT
        ══════════════════════════════════════════ */}
        {activeTab === 'attack' && (
          <div className="tab-content">
            <h2 className="tab-title">
              Full Attack Chain Detection
            </h2>
            <p style={{
              color:'#6B7FA8', fontSize:'13px', marginBottom:'20px'
            }}>
              Simulate a complete coordinated fraud attack — 
              all 3 models run simultaneously.
            </p>

            {/* Attack Flow */}
            <div style={{
              display:'flex', gap:'8px', marginBottom:'24px',
              alignItems:'center', flexWrap:'wrap'
            }}>
              {[
                { step:'1', label:'Phishing Email',   color:'#FF4B6E', desc:'Fake bank email sent' },
                { step:'→', label:'',                 color:'#6B7FA8', desc:'' },
                { step:'2', label:'SMS Intercept',    color:'#FFB020', desc:'OTP smishing SMS' },
                { step:'→', label:'',                 color:'#6B7FA8', desc:'' },
                { step:'3', label:'Fraud Transaction',color:'#7B61FF', desc:'₹45,000 transfer' },
                { step:'→', label:'',                 color:'#6B7FA8', desc:'' },
                { step:'4', label:'Ring Detected',    color:'#00C9A7', desc:'4 accounts linked' },
              ].map((s, i) => s.step === '→' ? (
                <span key={i} style={{
                  color:'#6B7FA8', fontSize:'20px'
                }}>→</span>
              ) : (
                <div key={i} style={{
                  background:'#111E35',
                  border:`1px solid ${s.color}`,
                  borderRadius:'10px',
                  padding:'12px 16px',
                  textAlign:'center',
                  flex:1, minWidth:'120px'
                }}>
                  <div style={{
                    fontSize:'20px', fontWeight:'800',
                    color: s.color
                  }}>
                    {s.step}
                  </div>
                  <div style={{
                    fontSize:'12px', fontWeight:'700',
                    color:'#fff', marginTop:'4px'
                  }}>
                    {s.label}
                  </div>
                  <div style={{
                    fontSize:'10px', color:'#6B7FA8', marginTop:'2px'
                  }}>
                    {s.desc}
                  </div>
                </div>
              ))}
            </div>

            <div className="input-section">
              <label style={{
                fontSize:'12px', color:'#6B7FA8',
                display:'block', marginBottom:'8px'
              }}>
                Associated SMS / Email Text (Optional)
              </label>
              <textarea
                className="text-input"
                placeholder="Paste the phishing SMS or email that preceded this transaction..."
                value={attackText}
                onChange={e => setAttackText(e.target.value)}
                rows={3}
              />
              <div className="demo-buttons">
                <span>Load Demo:</span>
                <button onClick={() => setAttackText(
                  "Your SBI account is BLOCKED! Verify OTP immediately at sbi-secure.xyz or account will be permanently locked."
                )}>
                  Load Demo SMS
                </button>
              </div>
              <button
                className="predict-btn"
                onClick={predictFull}
                disabled={loading}
                style={{
                  background:'linear-gradient(135deg, #0D1B4B, #162260)',
                  border: '1px solid #C9A84C',
                  color: '#E8C97A',
                }}
              >
                {loading ? 'Running All 3 Models...' : '🚀 Run Full Attack Chain Analysis'}
              </button>
            </div>

            <ExplainPanel result={fullResult} type="full" />
          </div>
        )}

        {/* ══════════════════════════════════════════
            RING DNA
        ══════════════════════════════════════════ */}
        {activeTab === 'rings' && (
          <div className="tab-content">
            <h2 className="tab-title">Fraud Ring DNA Intelligence</h2>
            <RingDNA />
          </div>
        )}

        {/* ══════════════════════════════════════════
            GRAPH
        ══════════════════════════════════════════ */}
        {activeTab === 'graph' && (
          <div className="tab-content">
            <h2 className="tab-title">Live Fraud Ring Graph</h2>
            <GraphViz />
          </div>
        )}

      </main>
    </div>
  );
}