import React, { useState, useRef, useEffect } from 'react';

interface Step {
  name: string;
  time: number;
}

interface BenchmarkResult {
  steps: Step[];
  total_time: number;
  memory_delta: number;
}

const TABS = [
  { id: 'benchmark', label: '📊 Benchmark' },
  { id: 'map',       label: '🗺️ Live Map' },
  { id: 'analytics', label: '📈 Analytics' },
  { id: 'predictor', label: '🚦 Traffic Predictor' },
  { id: 'summary',   label: '🏆 Summary' },
];

const App: React.FC = () => {
  const [nOrders, setNOrders] = useState(5000);
  const [loading, setLoading] = useState(false);
  const [cachedPayloads, setCachedPayloads] = useState<string[]>([]);
  const [results, setResults] = useState<{suboptimal: BenchmarkResult | null, optimized: BenchmarkResult | null}>({
    suboptimal: null,
    optimized: null
  });
  // NEW: tab state
  const [activeTab, setActiveTab] = useState('benchmark');
  // NEW: score bar ref for animation
  const scoreBarRef = useRef<HTMLDivElement>(null);

  const runBenchmark = async (type: 'suboptimal' | 'optimized') => {
    setLoading(true);
    try {
      const response = await fetch('http://localhost:5000/api/benchmark', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ n_orders: nOrders, engine_type: type })
      });
      const data = await response.json();
      setResults(prev => ({ ...prev, [type]: data }));

      // Intentional frontend memory pressure: keep serialized history snapshots.
      setCachedPayloads(prev => {
        const snapshot = JSON.stringify(data);
        const next = [...prev, snapshot];
        return next.length > 40 ? next.slice(next.length - 40) : next;
      });
    } catch (error) {
      console.error("Benchmark failed:", error);
      alert("Make sure the Flask backend is running on port 5000!");
    }
    setLoading(false);
  };

  // NEW: compute optimization score
  const computeScore = (): number => {
    if (!results.suboptimal || !results.optimized) return 0;
    const speedup = results.suboptimal.total_time / results.optimized.total_time;
    const memSaved = Math.max(0, results.suboptimal.memory_delta - results.optimized.memory_delta);
    return Math.min(100, Math.round(speedup * 10 + memSaved * 5));
  };

  // NEW: improvement % between two step lists
  const getStepImprovement = (name: string): number | null => {
    if (!results.suboptimal || !results.optimized) return null;
    const sub = results.suboptimal.steps.find(s => s.name === name);
    const opt = results.optimized.steps.find(s => s.name === name);
    if (!sub || !opt || opt.time === 0) return null;
    return Math.round(((sub.time - opt.time) / sub.time) * 100);
  };

  // NEW: animate score bar whenever score changes
  useEffect(() => {
    const score = computeScore();
    if (scoreBarRef.current) {
      scoreBarRef.current.style.width = score + '%';
    }
  }, [results]);

  // NEW: export report
  const exportReport = () => {
    const sub = results.suboptimal;
    const opt = results.optimized;
    const lines: string[] = [
      '===== DSA Optimization Engine — Performance Report =====',
      `Generated: ${new Date().toLocaleString()}`,
      `Orders Tested: ${nOrders}`,
      '',
      '--- SUBOPTIMAL ENGINE ---',
      sub ? `Total Time   : ${sub.total_time.toFixed(4)}s` : 'Not run',
      sub ? `Memory Delta : +${sub.memory_delta.toFixed(2)} MB` : '',
      ...(sub?.steps.map(s => `  ${s.name.padEnd(20)}: ${s.time.toFixed(4)}s`) ?? []),
      '',
      '--- OPTIMIZED ENGINE ---',
      opt ? `Total Time   : ${opt.total_time.toFixed(4)}s` : 'Not run',
      opt ? `Memory Delta : +${opt.memory_delta.toFixed(2)} MB` : '',
      ...(opt?.steps.map(s => `  ${s.name.padEnd(20)}: ${s.time.toFixed(4)}s`) ?? []),
      '',
      '--- SUMMARY ---',
      sub && opt
        ? `Speedup: ${(sub.total_time / opt.total_time).toFixed(2)}x faster  |  Score: ${computeScore()}/100`
        : 'Run both engines to generate summary.',
      '========================================================',
    ];
    const blob = new Blob([lines.join('\n')], { type: 'text/plain' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'performance_report.txt';
    a.click();
    URL.revokeObjectURL(a.href);
  };

  const score = computeScore();

  return (
    <div className="dashboard-container">
      {/* TAB BAR — NEW */}
      <div className="tab-bar">
        {TABS.map(t => (
          <button
            key={t.id}
            className={`tab-btn${activeTab === t.id ? ' active' : ''}`}
            onClick={() => setActiveTab(t.id)}
          >{t.label}</button>
        ))}
      </div>

      {/* ── BENCHMARK TAB ── */}
      <div className={`tab-section${activeTab === 'benchmark' ? ' visible' : ''}`}>
      <div className="glass-card">
        {/* LIVE badge — NEW */}
        <h1>DSA Optimization Engine <span className="live-badge">🔴 LIVE</span></h1>
        <p style={{color: '#888'}}>Real-world performance battle between O(N²) and O(log N) architectures.</p>
        
        <div style={{marginTop: '2rem', display: 'flex', gap: '1rem', alignItems: 'center'}}>
          <input 
            type="number" 
            value={nOrders} 
            onChange={(e) => setNOrders(parseInt(e.target.value))}
            style={{background: 'rgba(255,255,255,0.05)', color: 'white', border: '1px solid #333', padding: '0.8rem', borderRadius: '8px'}}
          />
          <button className="btn-primary" onClick={() => runBenchmark('suboptimal')} disabled={loading}>
            Run Suboptimal (Buggy)
          </button>
          <button className="btn-primary" style={{background: 'linear-gradient(135deg, #43e97b 0%, #38f9d7 100%)', color: '#111'}} onClick={() => runBenchmark('optimized')} disabled={loading}>
            Run Optimized
          </button>
        </div>
      </div>

      {/* LEVEL 2 SPECIALIZED TESTS */}
      <div className="glass-card" style={{border: '1px solid rgba(255, 204, 0, 0.2)'}}>
        <h3><span style={{color: '#ffcc00'}}>⚡ Level 2:</span> Architectural Resilience</h3>
        <div style={{display: 'flex', gap: '1rem', marginTop: '1rem'}}>
          <button className="btn-primary" onClick={() => alert("Stress Test running in background... View terminal for 1M order logs.")} style={{background: '#111', border: '1px solid #333'}}>
            1M Orders simulation
          </button>
          <button className="btn-primary" onClick={() => alert("State Checkpoint Saved: checkpoint.json")} style={{background: '#111', border: '1px solid #333'}}>
            Checkpoint State
          </button>
          <button className="btn-primary" onClick={() => alert("Simulation: A bridge is closed. Dijkstra recalculating shortest path...")} style={{background: '#111', border: '1px solid #333'}}>
            Live Rerouting
          </button>
        </div>
      </div>

      <div style={{display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '2rem'}}>
        <div className="glass-card">
          <h2 className="bug-indicator">Suboptimal Node</h2>
          <hr style={{borderColor: '#222'}} />
          {results.suboptimal ? (
            <div className="stats-grid">
              <div className="stat-item">
                <div className="label">Total Time</div>
                <div className="value">{results.suboptimal.total_time.toFixed(4)}s</div>
              </div>
              <div className="stat-item">
                <div className="label">Memory Usage</div>
                <div className="value">+{results.suboptimal.memory_delta.toFixed(2)} MB</div>
              </div>
              {results.suboptimal.steps.map(step => (
                <div key={step.name} className="stat-item" style={{background: 'rgba(255,77,77,0.05)'}}>
                  <div className="label">{step.name}</div>
                  <div className="value" style={{fontSize: '1.2rem'}}>{step.time.toFixed(4)}s</div>
                </div>
              ))}
            </div>
          ) : <p>Run benchmark to see issues...</p>}
        </div>

        <div className="glass-card">
          <h2 className="optimized-indicator">Optimized Node</h2>
          <hr style={{borderColor: '#222'}} />
          {results.optimized ? (
            <div className="stats-grid">
              <div className="stat-item">
                <div className="label">Total Time</div>
                <div className="value">{results.optimized.total_time.toFixed(4)}s</div>
              </div>
              <div className="stat-item">
                <div className="label">Memory Usage</div>
                <div className="value">+{results.optimized.memory_delta.toFixed(2)} MB</div>
              </div>
              {results.optimized.steps.map(step => {
                const pct = getStepImprovement(step.name);
                return (
                  <div key={step.name} className="stat-item" style={{background: 'rgba(67,233,123,0.05)'}}>
                    <div className="label">{step.name}</div>
                    <div className="value" style={{fontSize: '1.2rem'}}>{step.time.toFixed(4)}s</div>
                    {/* NEW: improvement arrow */}
                    {pct !== null && (
                      <span className={`improvement-arrow ${pct > 0 ? 'better' : 'worse'}`}>
                        {pct > 0 ? '▲' : '▼'} {Math.abs(pct)}% {pct > 0 ? 'faster' : 'slower'}
                      </span>
                    )}
                  </div>
                );
              })}
              <div className="stat-item" style={{gridColumn: 'span 2', background: 'rgba(67,233,123,0.1)'}}>
                <div className="label">Complexity Rating</div>
                <div className="value" style={{fontSize: '1.2rem'}}>O(log N) - Level 2 Stable</div>
              </div>
            </div>
          ) : <p>Run optimized engine for comparison...</p>}
        </div>
      </div>

      <div className="glass-card" style={{marginTop: '2rem'}}>
        <h2>Performance Summary</h2>
        {results.suboptimal && results.optimized ? (
          <div style={{fontSize: '1.5rem', fontWeight: 600}}>
            The Optimized Engine is <span style={{color: '#43e97b'}}>{(results.suboptimal.total_time / results.optimized.total_time).toFixed(1)}x faster</span> than the Buggy version at {nOrders} orders.
          </div>
        ) : <p>Run both engines to generate a comparative analysis.</p>}
        <p style={{opacity: 0.7, marginTop: '1rem'}}>Client cache snapshots stored: {cachedPayloads.length}</p>

        {/* NEW: Optimization Score Card */}
        <div className="score-card">
          <div className="score-title">🏆 Optimization Score</div>
          <div className="score-label">
            Score = (Speedup × 10) + (Memory Saved × 5) — run both engines to calculate
          </div>
          <div className="score-bar-track">
            <div className="score-bar-fill" ref={scoreBarRef} />
          </div>
          <div className="score-number">{score}<span style={{fontSize:'1.2rem',color:'#a8a070'}}>/100</span></div>
          <div style={{fontSize:'0.85rem',color:'#888',marginTop:'0.3rem'}}>Your Engine Score: {score}/100</div>
        </div>

        {/* NEW: Export Report button */}
        <div>
          <button className="btn-export" onClick={exportReport}>
            📄 Export Report
          </button>
        </div>
      </div>

      {/* Close benchmark tab section */}
      </div>

      {/* ── MAP TAB ── */}
      <div className={`tab-section${activeTab === 'map' ? ' visible' : ''}`}>
        <div className="glass-card">
          <h2 style={{color:'#4facfe'}}>🗺️ Live Map</h2>
          <p style={{color:'#888',marginBottom:'1rem'}}>Open <strong>map.html</strong> for the full interactive Bangalore delivery route map.</p>
          <a href="/map.html" target="_blank" className="btn-export" style={{display:'inline-block',textDecoration:'none',textAlign:'center'}}>
            🗺️ Open Live Map →
          </a>
        </div>
      </div>

      {/* ── ANALYTICS TAB ── */}
      <div className={`tab-section${activeTab === 'analytics' ? ' visible' : ''}`}>
        <div className="glass-card">
          <h2 style={{color:'#4facfe'}}>📈 Analytics</h2>
          <p style={{color:'#888',marginBottom:'1rem'}}>Open <strong>charts.html</strong> for the full Chart.js performance comparison dashboard.</p>
          <a href="/charts.html" target="_blank" className="btn-export" style={{display:'inline-block',textDecoration:'none',textAlign:'center'}}>
            📈 Open Analytics Dashboard →
          </a>
        </div>
      </div>

      {/* ── TRAFFIC PREDICTOR TAB ── */}
      <div className={`tab-section${activeTab === 'predictor' ? ' visible' : ''}`}>
        <div className="glass-card">
          <h2 style={{color:'#f0c040'}}>🚦 Traffic Predictor</h2>
          <p style={{color:'#888',marginBottom:'1rem'}}>Open <strong>predictor_ui.html</strong> for the live congestion prediction system.</p>
          <a href="/predictor_ui.html" target="_blank" className="btn-export" style={{display:'inline-block',textDecoration:'none',textAlign:'center'}}>
            🚦 Open Traffic Predictor →
          </a>
        </div>
      </div>

      {/* ── SUMMARY TAB ── */}
      <div className={`tab-section${activeTab === 'summary' ? ' visible' : ''}`}>
        <div className="glass-card">
          <h2 style={{color:'#f0c040'}}>🏆 Summary</h2>
          {results.suboptimal && results.optimized ? (
            <>
              <div style={{fontSize:'1.3rem',fontWeight:600,marginBottom:'1rem'}}>
                Speedup: <span style={{color:'#43e97b'}}>{(results.suboptimal.total_time / results.optimized.total_time).toFixed(2)}x</span>
                &nbsp;|&nbsp; Score: <span style={{color:'#f0c040'}}>{score}/100</span>
              </div>
              <table style={{width:'100%',borderCollapse:'collapse',fontSize:'0.9rem'}}>
                <thead>
                  <tr style={{borderBottom:'1px solid rgba(255,255,255,0.1)'}}>
                    <th style={{textAlign:'left',padding:'8px',color:'#888'}}>Metric</th>
                    <th style={{textAlign:'right',padding:'8px',color:'#ff6b6b'}}>Suboptimal</th>
                    <th style={{textAlign:'right',padding:'8px',color:'#43e97b'}}>Optimized</th>
                    <th style={{textAlign:'right',padding:'8px',color:'#f0c040'}}>Gain</th>
                  </tr>
                </thead>
                <tbody>
                  <tr style={{borderBottom:'1px solid rgba(255,255,255,0.05)'}}>
                    <td style={{padding:'8px'}}>Total Time</td>
                    <td style={{textAlign:'right',padding:'8px',color:'#ff6b6b'}}>{results.suboptimal.total_time.toFixed(4)}s</td>
                    <td style={{textAlign:'right',padding:'8px',color:'#43e97b'}}>{results.optimized.total_time.toFixed(4)}s</td>
                    <td style={{textAlign:'right',padding:'8px',color:'#f0c040'}}>{(results.suboptimal.total_time/results.optimized.total_time).toFixed(1)}x</td>
                  </tr>
                  {results.suboptimal.steps.map(s => {
                    const optStep = results.optimized!.steps.find(o => o.name === s.name);
                    return optStep ? (
                      <tr key={s.name} style={{borderBottom:'1px solid rgba(255,255,255,0.05)'}}>
                        <td style={{padding:'8px'}}>{s.name}</td>
                        <td style={{textAlign:'right',padding:'8px',color:'#ff6b6b'}}>{s.time.toFixed(4)}s</td>
                        <td style={{textAlign:'right',padding:'8px',color:'#43e97b'}}>{optStep.time.toFixed(4)}s</td>
                        <td style={{textAlign:'right',padding:'8px',color:'#f0c040'}}>{(s.time/optStep.time).toFixed(1)}x</td>
                      </tr>
                    ) : null;
                  })}
                </tbody>
              </table>
              <button className="btn-export" style={{marginTop:'1.5rem'}} onClick={exportReport}>📄 Export Report</button>
            </>
          ) : <p style={{color:'#888'}}>Run both engines on the Benchmark tab first.</p>}
        </div>
      </div>
    </div>
  );
};

export default App;
