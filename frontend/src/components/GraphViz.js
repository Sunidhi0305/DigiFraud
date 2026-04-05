import React, { useEffect, useRef, useState, useCallback } from 'react';
import * as d3 from 'd3';
import axios from 'axios';

const API = 'http://localhost:8000';

// ── Initial Graph Data ────────────────────────────────────────────────────
const INITIAL_DATA = {
  nodes: [
    { id: "ACC_4821", type: "account",     is_fraud: true,  label: "Coordinator",    amount: null,  ring: "R-001" },
    { id: "ACC_3312", type: "account",     is_fraud: true,  label: "Fraud Account",  amount: null,  ring: "R-001" },
    { id: "ACC_7890", type: "account",     is_fraud: true,  label: "Fraud Account",  amount: null,  ring: "R-001" },
    { id: "ACC_2201", type: "account",     is_fraud: true,  label: "Fraud Account",  amount: null,  ring: "R-001" },
    { id: "ACC_1234", type: "account",     is_fraud: false, label: "Safe Account",   amount: null,  ring: null    },
    { id: "ACC_5678", type: "account",     is_fraud: false, label: "Safe Account",   amount: null,  ring: null    },
    { id: "DEV_001",  type: "device",      is_fraud: false, label: "Shared Device",  amount: null,  ring: "R-001" },
    { id: "DEV_002",  type: "device",      is_fraud: false, label: "Clean Device",   amount: null,  ring: null    },
    { id: "IP_103",   type: "ip",          is_fraud: false, label: "Shared IP",      amount: null,  ring: "R-001" },
    { id: "IP_247",   type: "ip",          is_fraud: false, label: "IP Address",     amount: null,  ring: null    },
    { id: "TX_45000", type: "transaction", is_fraud: true,  label: "₹45,000 FRAUD",  amount: 45000, ring: "R-001" },
    { id: "TX_12000", type: "transaction", is_fraud: true,  label: "₹12,000 FRAUD",  amount: 12000, ring: "R-001" },
    { id: "TX_32000", type: "transaction", is_fraud: true,  label: "₹32,000 FRAUD",  amount: 32000, ring: "R-001" },
    { id: "TX_500",   type: "transaction", is_fraud: false, label: "₹500 SAFE",      amount: 500,   ring: null    },
    { id: "TX_1200",  type: "transaction", is_fraud: false, label: "₹1,200 SAFE",    amount: 1200,  ring: null    },
    { id: "EMAIL_1",  type: "email",       is_fraud: true,  label: "Phishing Email", amount: null,  ring: "R-001" },
    { id: "PHONE_1",  type: "phone",       is_fraud: true,  label: "Spoofed SMS",    amount: null,  ring: "R-001" },
  ],
  edges: [
    { source: "ACC_4821", target: "DEV_001",  type: "SHARES_DEVICE", flagged: true  },
    { source: "ACC_3312", target: "DEV_001",  type: "SHARES_DEVICE", flagged: true  },
    { source: "ACC_7890", target: "DEV_001",  type: "SHARES_DEVICE", flagged: true  },
    { source: "ACC_2201", target: "DEV_001",  type: "SHARES_DEVICE", flagged: true  },
    { source: "ACC_4821", target: "IP_103",   type: "SHARES_IP",     flagged: true  },
    { source: "ACC_3312", target: "IP_103",   type: "SHARES_IP",     flagged: true  },
    { source: "ACC_7890", target: "IP_103",   type: "SHARES_IP",     flagged: true  },
    { source: "ACC_2201", target: "IP_247",   type: "SHARES_IP",     flagged: false },
    { source: "ACC_1234", target: "IP_247",   type: "SHARES_IP",     flagged: false },
    { source: "ACC_4821", target: "TX_45000", type: "TRANSACTED",    flagged: true  },
    { source: "ACC_3312", target: "TX_12000", type: "TRANSACTED",    flagged: true  },
    { source: "ACC_7890", target: "TX_32000", type: "TRANSACTED",    flagged: true  },
    { source: "ACC_1234", target: "TX_500",   type: "TRANSACTED",    flagged: false },
    { source: "ACC_5678", target: "TX_1200",  type: "TRANSACTED",    flagged: false },
    { source: "ACC_1234", target: "DEV_002",  type: "SHARES_DEVICE", flagged: false },
    { source: "ACC_5678", target: "DEV_002",  type: "SHARES_DEVICE", flagged: false },
    { source: "ACC_4821", target: "EMAIL_1",  type: "SENT_EMAIL",    flagged: true  },
    { source: "ACC_4821", target: "PHONE_1",  type: "SENT_SMS",      flagged: true  },
  ]
};

// ── Colors ────────────────────────────────────────────────────────────────
const COLOR = {
  account:     '#C9A84C',
  device:      '#6B8EC9',
  ip:          '#8E6BC9',
  transaction: '#C94C4C',
  email:       '#4CAF7D',
  phone:       '#C9874C',
};

const FRAUD_COLOR  = '#C94C4C';
const SAFE_COLOR   = '#4CAF7D';
const EDGE_FLAGGED = '#C94C4C';
const EDGE_SAFE    = '#2A2A45';
const EDGE_SHARED  = '#C9A84C';

// ── Live Events Pool ──────────────────────────────────────────────────────
const NEW_NODES_POOL = [
  { id: "ACC_9912", type: "account",     is_fraud: true,  label: "New Fraud Acc",  amount: null,  ring: "R-001" },
  { id: "ACC_6601", type: "account",     is_fraud: false, label: "Safe Account",   amount: null,  ring: null    },
  { id: "TX_67000", type: "transaction", is_fraud: true,  label: "₹67,000 FRAUD",  amount: 67000, ring: "R-001" },
  { id: "TX_2500",  type: "transaction", is_fraud: false, label: "₹2,500 SAFE",    amount: 2500,  ring: null    },
  { id: "IP_999",   type: "ip",          is_fraud: false, label: "New Flagged IP", amount: null,  ring: "R-002" },
  { id: "ACC_7701", type: "account",     is_fraud: true,  label: "Ring R-002 Acc", amount: null,  ring: "R-002" },
  { id: "PHONE_2",  type: "phone",       is_fraud: true,  label: "Spoofed SMS",    amount: null,  ring: "R-001" },
  { id: "TX_15000", type: "transaction", is_fraud: true,  label: "₹15,000 FRAUD",  amount: 15000, ring: "R-002" },
];

const LIVE_EVENTS_POOL = [
  { type: "FRAUD_DETECTED",   msg: "ACC_4821 attempted ₹67,000 transfer — BLOCKED",        color: FRAUD_COLOR, node: "ACC_4821" },
  { type: "RING_EXPANDED",    msg: "Ring R-001 added new member ACC_9912",                  color: '#C9A84C',   node: "ACC_9912" },
  { type: "SMS_FLAGGED",      msg: "Smishing SMS from PHONE_1 to 3 victims detected",       color: FRAUD_COLOR, node: "PHONE_1"  },
  { type: "DEVICE_FLAGGED",   msg: "DEV_001 now linked to 4 fraud accounts",                color: '#C9874C',   node: "DEV_001"  },
  { type: "RING_DNA_MATCH",   msg: "Ring R-002 DNA 87% matches known criminal group",       color: FRAUD_COLOR, node: null       },
  { type: "TX_BLOCKED",       msg: "₹32,000 from ACC_7890 intercepted before completion",   color: FRAUD_COLOR, node: "TX_32000" },
  { type: "SAFE_TX",          msg: "ACC_1234 → ₹500 verified LEGITIMATE — cleared",         color: SAFE_COLOR,  node: "TX_500"   },
  { type: "IP_FLAGGED",       msg: "IP_103 linked to 3 fraud accounts across 2 rings",      color: '#C9A84C',   node: "IP_103"   },
  { type: "NEW_CONNECTION",   msg: "ACC_3312 linked to new device — monitoring",            color: '#C9874C',   node: "ACC_3312" },
  { type: "EMAIL_DETECTED",   msg: "Phishing email from EMAIL_1 sent to 127 victims",       color: FRAUD_COLOR, node: "EMAIL_1"  },
  { type: "SAFE_TX",          msg: "ACC_5678 → ₹1,200 normal transaction — cleared",        color: SAFE_COLOR,  node: "TX_1200"  },
  { type: "COORDINATOR_ID",   msg: "ACC_4821 identified as ring coordinator via centrality", color: FRAUD_COLOR, node: "ACC_4821" },
];

// ── Main Component ────────────────────────────────────────────────────────
const GraphViz = () => {
  const svgRef        = useRef();
  const simRef        = useRef();
  const nodesRef      = useRef([...INITIAL_DATA.nodes.map(d => ({...d}))]);
  const edgesRef      = useRef([...INITIAL_DATA.edges.map(d => ({...d}))]);
  const addedNodesRef = useRef(new Set());

  const [liveEvents,  setLiveEvents]  = useState([]);
  const [selected,    setSelected]    = useState(null);
  const [stats,       setStats]       = useState({
    nodes: INITIAL_DATA.nodes.length,
    edges: INITIAL_DATA.edges.length,
    fraud: INITIAL_DATA.nodes.filter(n => n.is_fraud).length,
    safe:  INITIAL_DATA.nodes.filter(n => !n.is_fraud).length,
    events: 0,
    blocked: 0,
  });

  // ── Draw Graph ──────────────────────────────────────────────────────────
  const drawGraph = useCallback(() => {
    const container = svgRef.current?.parentElement;
    if (!container) return;
    const width  = container.clientWidth  || 900;
    const height = container.clientHeight || 520;

    d3.select(svgRef.current).selectAll('*').remove();

    const svg = d3.select(svgRef.current)
      .attr('width', width)
      .attr('height', height);

    // Defs
    const defs = svg.append('defs');

    // Grid background
    const pattern = defs.append('pattern')
      .attr('id', 'grid').attr('width', 40).attr('height', 40)
      .attr('patternUnits', 'userSpaceOnUse');
    pattern.append('path')
      .attr('d', 'M 40 0 L 0 0 0 40')
      .attr('fill', 'none').attr('stroke', '#1A1A2E').attr('stroke-width', 1);
    svg.append('rect').attr('width', width).attr('height', height)
      .attr('fill', 'url(#grid)');

    // Glow filter
    const filter = defs.append('filter').attr('id', 'glow');
    filter.append('feGaussianBlur').attr('stdDeviation', '4').attr('result', 'coloredBlur');
    const feMerge = filter.append('feMerge');
    feMerge.append('feMergeNode').attr('in', 'coloredBlur');
    feMerge.append('feMergeNode').attr('in', 'SourceGraphic');

    // Strong glow for fraud
    const filterStrong = defs.append('filter').attr('id', 'glowStrong');
    filterStrong.append('feGaussianBlur').attr('stdDeviation', '6').attr('result', 'coloredBlur');
    const feMerge2 = filterStrong.append('feMerge');
    feMerge2.append('feMergeNode').attr('in', 'coloredBlur');
    feMerge2.append('feMergeNode').attr('in', 'SourceGraphic');

    // Arrow marker
    defs.append('marker')
      .attr('id', 'arrow')
      .attr('viewBox', '0 -5 10 10')
      .attr('refX', 28).attr('refY', 0)
      .attr('markerWidth', 6).attr('markerHeight', 6)
      .attr('orient', 'auto')
      .append('path')
      .attr('d', 'M0,-5L10,0L0,5')
      .attr('fill', '#2A2A45');

    // Arrow fraud
    defs.append('marker')
      .attr('id', 'arrowFraud')
      .attr('viewBox', '0 -5 10 10')
      .attr('refX', 28).attr('refY', 0)
      .attr('markerWidth', 6).attr('markerHeight', 6)
      .attr('orient', 'auto')
      .append('path')
      .attr('d', 'M0,-5L10,0L0,5')
      .attr('fill', FRAUD_COLOR);

    const simulation = d3.forceSimulation(nodesRef.current)
      .force('link', d3.forceLink(edgesRef.current).id(d => d.id).distance(d =>
        d.type === 'SHARES_DEVICE' || d.type === 'SHARES_IP' ? 80 : 110
      ))
      .force('charge', d3.forceManyBody().strength(-300))
      .force('center', d3.forceCenter(width / 2, height / 2))
      .force('collision', d3.forceCollide().radius(38))
      .force('x', d3.forceX(width / 2).strength(0.05))
      .force('y', d3.forceY(height / 2).strength(0.05));

    simRef.current = simulation;

    // Link group
    const linkG = svg.append('g').attr('class', 'links');
    const nodeG = svg.append('g').attr('class', 'nodes');
    const labelG = svg.append('g').attr('class', 'edge-labels');

    const updateGraph = () => {
      // ── LINKS ──
      const link = linkG.selectAll('line')
        .data(edgesRef.current, d => `${d.source?.id || d.source}-${d.target?.id || d.target}`);

      link.enter().append('line')
        .attr('stroke-width', d => d.flagged ? 2 : 1.5)
        .attr('stroke-dasharray', d =>
          d.type === 'SHARES_DEVICE' || d.type === 'SHARES_IP' ? '5,3' : 'none'
        )
        .attr('marker-end', d => d.flagged ? 'url(#arrowFraud)' : 'url(#arrow)')
        .attr('opacity', 0)
        .transition().duration(500)
        .attr('opacity', 1)
        .attr('stroke', d =>
          d.flagged ? EDGE_FLAGGED :
          d.type === 'SHARES_DEVICE' || d.type === 'SHARES_IP' ? EDGE_SHARED :
          EDGE_SAFE
        );

      link.exit().transition().duration(300).attr('opacity', 0).remove();

      // ── EDGE LABELS ──
      const edgeLabel = labelG.selectAll('text')
        .data(edgesRef.current, d => `${d.source?.id || d.source}-${d.target?.id || d.target}`);

      edgeLabel.enter().append('text')
        .attr('font-size', '7px')
        .attr('fill', '#3A3A55')
        .attr('text-anchor', 'middle')
        .attr('font-family', 'JetBrains Mono, monospace')
        .attr('opacity', 0)
        .transition().duration(500)
        .attr('opacity', 1)
        .text(d => d.type?.replace(/_/g, ' ') || '');

      edgeLabel.exit().remove();

      // ── NODES ──
      const node = nodeG.selectAll('g.node')
        .data(nodesRef.current, d => d.id);

      const nodeEnter = node.enter().append('g')
        .attr('class', 'node')
        .style('cursor', 'pointer')
        .on('click', (event, d) => setSelected(prev => prev?.id === d.id ? null : d))
        .call(d3.drag()
          .on('start', (event, d) => {
            if (!event.active) simulation.alphaTarget(0.3).restart();
            d.fx = d.x; d.fy = d.y;
          })
          .on('drag', (event, d) => { d.fx = event.x; d.fy = event.y; })
          .on('end', (event, d) => {
            if (!event.active) simulation.alphaTarget(0);
            d.fx = null; d.fy = null;
          })
        );

      // Pulse ring for fraud
      nodeEnter.filter(d => d.is_fraud)
        .append('circle')
        .attr('class', 'pulse')
        .attr('r', 30)
        .attr('fill', 'none')
        .attr('stroke', FRAUD_COLOR)
        .attr('stroke-width', 1.5)
        .attr('opacity', 0.2)
        .attr('filter', 'url(#glowStrong)');

      // Main circle
      nodeEnter.append('circle')
        .attr('class', 'main-circle')
        .attr('r', d => d.type === 'transaction' ? 16 : 22)
        .attr('fill', d => COLOR[d.type] || '#888')
        .attr('opacity', 0)
        .attr('stroke', d => d.is_fraud ? FRAUD_COLOR : '#2A2A45')
        .attr('stroke-width', d => d.is_fraud ? 3 : 1)
        .attr('filter', d => d.is_fraud ? 'url(#glow)' : 'none')
        .transition().duration(600)
        .attr('opacity', d => d.is_fraud ? 1.0 : 0.8);

      // Icon text
      nodeEnter.append('text')
        .attr('class', 'icon-text')
        .attr('text-anchor', 'middle')
        .attr('dominant-baseline', 'central')
        .attr('font-size', '8px')
        .attr('fill', '#0A0A0F')
        .attr('font-weight', '800')
        .attr('font-family', 'JetBrains Mono, monospace')
        .text(d => ({
          account: 'ACC', device: 'DEV', ip: 'IP',
          transaction: 'TX', email: 'EM', phone: 'PH'
        })[d.type] || '?');

      // Label below
      nodeEnter.append('text')
        .attr('class', 'node-label')
        .attr('text-anchor', 'middle')
        .attr('dy', d => d.type === 'transaction' ? 28 : 36)
        .attr('font-size', '8px')
        .attr('font-family', 'JetBrains Mono, monospace')
        .attr('fill', d => d.is_fraud ? FRAUD_COLOR : '#6B6B8A')
        .text(d => d.label || d.id);

      // ID label above
      nodeEnter.append('text')
        .attr('class', 'node-id')
        .attr('text-anchor', 'middle')
        .attr('dy', d => d.type === 'transaction' ? -22 : -28)
        .attr('font-size', '7px')
        .attr('font-family', 'JetBrains Mono, monospace')
        .attr('fill', '#4A4A6A')
        .text(d => d.id);

      // Fraud badge
      nodeEnter.filter(d => d.is_fraud)
        .append('text')
        .attr('text-anchor', 'middle')
        .attr('dy', d => d.type === 'transaction' ? 40 : 48)
        .attr('font-size', '7px')
        .attr('font-family', 'JetBrains Mono, monospace')
        .attr('fill', FRAUD_COLOR)
        .attr('font-weight', '700')
        .text('⚠ FLAGGED');

      // Safe badge
      nodeEnter.filter(d => !d.is_fraud && d.type === 'transaction')
        .append('text')
        .attr('text-anchor', 'middle')
        .attr('dy', 40)
        .attr('font-size', '7px')
        .attr('font-family', 'JetBrains Mono, monospace')
        .attr('fill', SAFE_COLOR)
        .attr('font-weight', '700')
        .text('✓ SAFE');

      node.exit()
        .transition().duration(300)
        .attr('opacity', 0)
        .remove();

      simulation.nodes(nodesRef.current);
      simulation.force('link').links(edgesRef.current);
      simulation.alpha(0.3).restart();
    };

    // Tick
    simulation.on('tick', () => {
      linkG.selectAll('line')
        .attr('x1', d => d.source.x).attr('y1', d => d.source.y)
        .attr('x2', d => d.target.x).attr('y2', d => d.target.y);

      labelG.selectAll('text')
        .attr('x', d => (d.source.x + d.target.x) / 2)
        .attr('y', d => (d.source.y + d.target.y) / 2);

      nodeG.selectAll('g.node')
        .attr('transform', d => `translate(${
          Math.max(30, Math.min(width - 30, d.x || width/2))
        },${
          Math.max(30, Math.min(height - 30, d.y || height/2))
        })`);
    });

    updateGraph();

    // Store updateGraph for live updates
    svgRef.current._updateGraph = updateGraph;

  }, []);

  // ── Highlight Node ──────────────────────────────────────────────────────
  const highlightNode = useCallback((nodeId) => {
    if (!nodeId) return;
    const nodeG = d3.select(svgRef.current).select('.nodes');
    nodeG.selectAll('g.node')
      .filter(d => d.id === nodeId)
      .select('.main-circle')
      .transition().duration(200)
      .attr('r', 32)
      .attr('stroke-width', 5)
      .transition().duration(600)
      .attr('r', d => d.type === 'transaction' ? 16 : 22)
      .attr('stroke-width', d => d.is_fraud ? 3 : 1);
  }, []);

  // ── Live Update ─────────────────────────────────────────────────────────
  const runLiveUpdate = useCallback(() => {
    const eventIdx   = Math.floor(Math.random() * LIVE_EVENTS_POOL.length);
    const event      = LIVE_EVENTS_POOL[eventIdx];
    const timestamp  = new Date().toLocaleTimeString();
    const newEvent   = { ...event, timestamp, id: Date.now() };

    // Highlight related node
    if (event.node) highlightNode(event.node);

    // Occasionally add a new node + edge
    const shouldAddNode = Math.random() < 0.35;
    if (shouldAddNode) {
      const available = NEW_NODES_POOL.filter(
        n => !addedNodesRef.current.has(n.id)
      );
      if (available.length > 0) {
        const newNode = { ...available[0] };
        addedNodesRef.current.add(newNode.id);
        nodesRef.current.push(newNode);

        // Connect to an existing node
        const targets = nodesRef.current.filter(n =>
          n.id !== newNode.id && (
            (newNode.is_fraud && n.type === 'device') ||
            (newNode.type === 'transaction' && n.type === 'account') ||
            (newNode.type === 'account' && n.type === 'ip')
          )
        );
        if (targets.length > 0) {
          const target = targets[Math.floor(Math.random() * targets.length)];
          edgesRef.current.push({
            source: newNode.id,
            target: target.id,
            type:   newNode.type === 'transaction' ? 'TRANSACTED' : 'SHARES_DEVICE',
            flagged: newNode.is_fraud,
          });
        }

        // Trigger graph update
        if (svgRef.current?._updateGraph) {
          svgRef.current._updateGraph();
        }

        // Update stats
        setStats(prev => ({
          ...prev,
          nodes:   nodesRef.current.length,
          edges:   edgesRef.current.length,
          fraud:   nodesRef.current.filter(n => n.is_fraud).length,
          safe:    nodesRef.current.filter(n => !n.is_fraud).length,
          events:  prev.events + 1,
          blocked: event.type === 'FRAUD_DETECTED' || event.type === 'TX_BLOCKED'
            ? prev.blocked + 1 : prev.blocked,
        }));
      }
    } else {
      setStats(prev => ({
        ...prev,
        events:  prev.events + 1,
        blocked: event.type === 'FRAUD_DETECTED' || event.type === 'TX_BLOCKED'
          ? prev.blocked + 1 : prev.blocked,
      }));
    }

    setLiveEvents(prev => [newEvent, ...prev].slice(0, 12));
  }, [highlightNode]);

  // ── Init ─────────────────────────────────────────────────────────────────
  useEffect(() => {
    const fetchAndDraw = async () => {
      try {
        const res  = await axios.get(`${API}/graph`);
        const data = res.data;
        if (data?.nodes?.length > 5 && data?.edges?.length > 5) {
          nodesRef.current = data.nodes.map(n => ({...n, label: n.label || n.id}));
          edgesRef.current = data.edges.map(e => ({...e}));
        }
      } catch { /* use default */ }
      drawGraph();
    };
    fetchAndDraw();

    const interval = setInterval(runLiveUpdate, 2800);
    return () => {
      clearInterval(interval);
      if (simRef.current) simRef.current.stop();
    };
  }, [drawGraph, runLiveUpdate]);

  // ── Render ───────────────────────────────────────────────────────────────
  return (
    <div style={{ fontFamily: 'Inter, sans-serif' }}>

      {/* Explanation bar */}
      <div style={{
        background: '#13131F',
        border: '1px solid #2A2A45',
        borderLeft: '3px solid #C9A84C',
        borderRadius: '4px',
        padding: '12px 16px',
        marginBottom: '16px',
        fontSize: '12px',
        color: '#6B6B8A',
        lineHeight: 1.7
      }}>
        <span style={{color:'#C9A84C', fontWeight:'700'}}>How to read this graph: </span>
        Each node is an entity — account, device, IP, transaction, email, or phone.
        Edges show how they are connected.
        <span style={{color:'#C94C4C'}}> Red nodes are flagged fraud. </span>
        <span style={{color:'#C9A84C'}}> Dashed lines = shared device or IP — the fraud ring signal. </span>
        <span style={{color:'#4CAF7D'}}> Green badges = safe transactions. </span>
        New nodes appear live as events are detected. Click any node for details.
      </div>

      {/* Main layout */}
      <div style={{
        display: 'grid',
        gridTemplateColumns: '1fr 300px',
        gap: '16px',        
        alignItems: 'start'
      }}>

        {/* Graph area */}
        <div style={{
          background: '#0F0F18',
          border: '1px solid #2A2A45',
          borderRadius: '4px',
          overflow: 'hidden',
          position: 'relative',
          height: '520px'
        }}>
          {/* LIVE badge */}
          <div style={{
            position: 'absolute', top: '12px', left: '12px',
            display: 'flex', alignItems: 'center', gap: '8px',
            background: 'rgba(10,10,15,0.85)',
            padding: '5px 12px', borderRadius: '2px',
            border: '1px solid #2A2A45', zIndex: 10
          }}>
            <div style={{
              width: '7px', height: '7px', borderRadius: '50%',
              background: '#C94C4C', boxShadow: '0 0 8px #C94C4C',
              animation: 'pulse 1.2s infinite'
            }}/>
            <span style={{
              fontFamily: 'JetBrains Mono, monospace',
              fontSize: '10px', color: '#C94C4C', letterSpacing: '2px'
            }}>LIVE</span>
            <span style={{
              fontFamily: 'JetBrains Mono, monospace',
              fontSize: '10px', color: '#6B6B8A'
            }}>
              {stats.nodes} nodes · {stats.edges} edges
            </span>
          </div>

          {/* Ring indicator */}
          <div style={{
            position: 'absolute', top: '12px', right: '12px',
            background: 'rgba(201,76,76,0.1)',
            border: '1px solid rgba(201,76,76,0.3)',
            padding: '5px 12px', borderRadius: '2px', zIndex: 10
          }}>
            <span style={{
              fontFamily: 'JetBrains Mono, monospace',
              fontSize: '10px', color: '#C94C4C', letterSpacing: '1px'
            }}>
              RING R-001 ACTIVE
            </span>
          </div>

          <svg ref={svgRef} style={{width:'100%', height:'100%', display:'block'}}/>
        </div>

        {/* Right panel */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>

          {/* Live stats */}
          <div style={{
            background: '#13131F',
            border: '1px solid #2A2A45',
            borderRadius: '4px',
            padding: '14px'
          }}>
            <div style={{
              fontFamily: 'JetBrains Mono, monospace',
              fontSize: '9px', color: '#6B6B8A',
              letterSpacing: '2px', textTransform: 'uppercase',
              marginBottom: '12px'
            }}>
              Live Stats
            </div>
            <div style={{
              display: 'grid', gridTemplateColumns: '1fr 1fr',
              gap: '10px'
            }}>
              {[
                { label: 'Total Nodes',  value: stats.nodes,   color: '#E8E8F0' },
                { label: 'Total Edges',  value: stats.edges,   color: '#E8E8F0' },
                { label: 'Fraud Nodes',  value: stats.fraud,   color: '#C94C4C' },
                { label: 'Safe Nodes',   value: stats.safe,    color: '#4CAF7D' },
                { label: 'Events',       value: stats.events,  color: '#C9A84C' },
                { label: 'Blocked',      value: stats.blocked, color: '#C94C4C' },
              ].map(s => (
                <div key={s.label} style={{
                  background: 'rgba(255,255,255,0.02)',
                  border: '1px solid #dddde5',
                  borderRadius: '4px',
                  padding: '10px',
                  textAlign: 'center'
                }}>
                  <div style={{
                    fontFamily: 'Playfair Display, serif',
                    fontSize: '20px', fontWeight: '800',
                    color: s.color, lineHeight: 1
                  }}>
                    {s.value}
                  </div>
                  <div style={{
                    fontFamily: 'JetBrains Mono, monospace',
                    fontSize: '8px', color: '#6B6B8A',
                    textTransform: 'uppercase', letterSpacing: '0.5px',
                    marginTop: '4px'
                  }}>
                    {s.label}
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Legend */}
          <div style={{
            background: '#13131F',
            border: '1px solid #2A2A45',
            borderRadius: '4px',
            padding: '14px'
          }}>
            <div style={{
              fontFamily: 'JetBrains Mono, monospace',
              fontSize: '9px', color: '#6B6B8A',
              letterSpacing: '2px', textTransform: 'uppercase',
              marginBottom: '10px'
            }}>
              Node Legend
            </div>
            {[
              { color: COLOR.account,     label: 'Account (ACC)'       },
              { color: COLOR.device,      label: 'Shared Device (DEV)' },
              { color: COLOR.ip,          label: 'IP Address (IP)'     },
              { color: COLOR.transaction, label: 'Transaction (TX)'    },
              { color: COLOR.email,       label: 'Email (EM)'          },
              { color: COLOR.phone,       label: 'Phone (PH)'          },
            ].map(({color, label}) => (
              <div key={label} style={{
                display: 'flex', alignItems: 'center',
                gap: '8px', marginBottom: '6px'
              }}>
                <div style={{
                  width: '9px', height: '9px',
                  borderRadius: '50%', background: color, flexShrink: 0
                }}/>
                <span style={{
                  fontSize: '10px', color: '#6B6B8A',
                  fontFamily: 'JetBrains Mono, monospace'
                }}>
                  {label}
                </span>
              </div>
            ))}
            <div style={{
              marginTop: '10px', paddingTop: '10px',
              borderTop: '1px solid #2A2A45'
            }}>
              {[
                { line: '──', color: '#C94C4C', label: 'Fraud connection'     },
                { line: '- -', color: '#C9A84C', label: 'Shared device / IP'  },
                { line: '──', color: '#2A2A45', label: 'Safe connection'      },
              ].map(l => (
                <div key={l.label} style={{
                  display: 'flex', alignItems: 'center',
                  gap: '8px', marginBottom: '5px'
                }}>
                  <span style={{
                    fontFamily: 'JetBrains Mono, monospace',
                    fontSize: '10px', color: l.color, width: '20px'
                  }}>
                    {l.line}
                  </span>
                  <span style={{fontSize: '10px', color: '#6B6B8A'}}>
                    {l.label}
                  </span>
                </div>
              ))}
            </div>
          </div>

          {/* Selected node */}
          {selected && (
            <div style={{
              background: '#13131F',
              border: `1px solid ${COLOR[selected.type] || '#2A2A45'}`,
              borderRadius: '4px',
              padding: '14px',
              animation: 'fadeIn 0.2s ease'
            }}>
              <div style={{
                fontFamily: 'JetBrains Mono, monospace',
                fontSize: '9px', color: '#6B6B8A',
                letterSpacing: '2px', textTransform: 'uppercase',
                marginBottom: '10px'
              }}>
                Selected Node
              </div>
              <div style={{
                fontFamily: 'JetBrains Mono, monospace',
                fontSize: '14px', color: COLOR[selected.type],
                fontWeight: '700', marginBottom: '10px'
              }}>
                {selected.id}
              </div>
              {[
                { k: 'Type',    v: selected.type?.toUpperCase()                          },
                { k: 'Status',  v: selected.is_fraud ? '🔴 FRAUD' : '🟢 SAFE'           },
                { k: 'Label',   v: selected.label                                        },
                { k: 'Ring',    v: selected.ring || 'None'                               },
                { k: 'Amount',  v: selected.amount ? `₹${selected.amount.toLocaleString()}` : '-' },
              ].map(({k, v}) => (
                <div key={k} style={{
                  display: 'flex', justifyContent: 'space-between',
                  marginBottom: '6px', fontSize: '11px',
                  paddingBottom: '6px',
                  borderBottom: '1px solid #1A1A2E'
                }}>
                  <span style={{
                    color: '#6B6B8A',
                    fontFamily: 'JetBrains Mono, monospace'
                  }}>
                    {k}
                  </span>
                  <span style={{
                    color: k === 'Status' && selected.is_fraud
                      ? '#C94C4C'
                      : k === 'Status' ? '#4CAF7D' : '#E8E8F0',
                    fontWeight: k === 'Status' ? '700' : '400'
                  }}>
                    {v}
                  </span>
                </div>
              ))}
              <button
                onClick={() => setSelected(null)}
                style={{
                  width: '100%', marginTop: '6px',
                  padding: '6px',
                  background: 'transparent',
                  border: '1px solid #2A2A45',
                  borderRadius: '2px',
                  color: '#6B6B8A',
                  fontFamily: 'JetBrains Mono, monospace',
                  fontSize: '10px', cursor: 'pointer'
                }}
              >
                DESELECT
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Live Event Feed — horizontal scroll */}
      <div style={{ marginTop: '16px' }}>
        <div style={{
          display: 'flex', justifyContent: 'space-between',
          alignItems: 'center', marginBottom: '10px'
        }}>
          <div style={{
            fontFamily: 'JetBrains Mono, monospace',
            fontSize: '10px', color: '#6B6B8A',
            letterSpacing: '2px', textTransform: 'uppercase',
            display: 'flex', alignItems: 'center', gap: '8px'
          }}>
            <div style={{
              width: '6px', height: '6px', borderRadius: '50%',
              background: '#4CAF7D', boxShadow: '0 0 6px #4CAF7D',
              animation: 'pulse 2s infinite'
            }}/>
            Live Event Feed
          </div>
          <span style={{
            fontFamily: 'JetBrains Mono, monospace',
            fontSize: '9px', color: '#3A3A55'
          }}>
            ← scroll sideways →
          </span>
        </div>

        {/* Horizontal scroll feed */}
        <div style={{
          display: 'flex',
          gap: '10px',
          overflowX: 'auto',
          paddingBottom: '8px',
          scrollbarWidth: 'thin',
          scrollbarColor: '#2A2A45 #0F0F18'
        }}>
          {liveEvents.length === 0 ? (
            <div style={{
              padding: '20px 40px',
              border: '1px dashed #2A2A45',
              borderRadius: '4px',
              color: '#6B6B8A',
              fontFamily: 'JetBrains Mono, monospace',
              fontSize: '11px',
              whiteSpace: 'nowrap'
            }}>
              Waiting for live events...
            </div>
          ) : (
            liveEvents.map((e, i) => (
              <div
                key={e.id || i}
                style={{
                  flexShrink: 0,
                  width: '220px',
                  background: '#13131F',
                  border: `1px solid ${i === 0 ? e.color : '#2A2A45'}`,
                  borderTop: `3px solid ${e.color}`,
                  borderRadius: '4px',
                  padding: '12px 14px',
                  animation: i === 0 ? 'fadeIn 0.4s ease' : 'none',
                  transition: 'border-color 0.3s'
                }}
              >
                <div style={{
                  fontFamily: 'JetBrains Mono, monospace',
                  fontSize: '9px', color: e.color,
                  fontWeight: '700', letterSpacing: '1px',
                  marginBottom: '6px'
                }}>
                  {e.type}
                </div>
                <div style={{
                  fontSize: '11px', color: '#E8E8F0',
                  lineHeight: 1.5, marginBottom: '8px'
                }}>
                  {e.msg}
                </div>
                <div style={{
                  fontFamily: 'JetBrains Mono, monospace',
                  fontSize: '9px', color: '#3A3A55'
                }}>
                  {e.timestamp}
                </div>
              </div>
            ))
          )}
        </div>
      </div>

    </div>
  );
};

export default GraphViz;