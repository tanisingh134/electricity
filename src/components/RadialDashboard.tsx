import React, { useState, useEffect, useRef } from 'react';
import { Activity, ShieldAlert, Cpu, Hammer, Zap, Play, RotateCcw, CheckCircle, Power } from 'lucide-react';
import { IngestionConsole } from './IngestionConsole';

const API_BASE = 'http://localhost:5000/api';

interface RadialNode {
  id: string;
  name: string;
  type: 'substation' | 'dt' | 'pole';
  parentId: string | null;
  hasSensor: boolean;
  latitude: number;
  longitude: number;
  status: 'live' | 'dark';
  sensorFailed: boolean;
  lastTelemetryTime: string;
}

interface RadialLink {
  id: string;
  source: string;
  target: string;
  status: 'nominal' | 'fault';
}

interface RadialIncident {
  id: string;
  faultSpan: string;
  coordinates: {
    lat: number;
    lng: number;
  };
  affectedPoles: number;
  confidence: number;
  type: 'span_fault' | 'dt_failure' | 'feeder_failure' | 'sensor_malfunction';
  status: 'active' | 'resolved';
  detectedAt: string;
  resolvedAt: string | null;
}

export const RadialDashboard: React.FC = () => {
  const [nodes, setNodes] = useState<RadialNode[]>([]);
  const [links, setLinks] = useState<RadialLink[]>([]);
  const [incidents, setIncidents] = useState<RadialIncident[]>([]);
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);
  const [selectedLinkId, setSelectedLinkId] = useState<string | null>(null);
  
  // Tab selector: visualizer vs ingestion monitor
  const [radialTab, setRadialTab] = useState<'visualizer' | 'ingestion'>('visualizer');
  
  // Injection state
  const [injectionType, setInjectionType] = useState<string>('span_cut');
  const [injectionTarget, setInjectionTarget] = useState<string>('');
  const [loadSheddingDT, setLoadSheddingDT] = useState<string>('');
  const [loadSheddingActive, setLoadSheddingActive] = useState<boolean>(false);
  const [isVerifying, setIsVerifying] = useState<Record<string, boolean>>({});
  const [scenarios, setScenarios] = useState<any[]>([]);
  const [activeScenario, setActiveScenario] = useState<any>(null);

  const pollingRef = useRef<any>(null);

  const fetchRadialData = async () => {
    try {
      const gridRes = await fetch(`${API_BASE}/radial/grid`);
      if (gridRes.ok) {
        const data = await gridRes.json();
        setNodes(data.nodes);
        setLinks(data.links);
      }

      const incRes = await fetch(`${API_BASE}/radial/incidents`);
      if (incRes.ok) {
        const data = await incRes.json();
        setIncidents(data);
      }
    } catch (e) {
      console.error('Error fetching radial data:', e);
    }
  };

  const fetchScenarios = async () => {
    try {
      const res = await fetch(`${API_BASE}/simulator/scenarios`);
      if (res.ok) {
        const data = await res.json();
        setScenarios(data.library);
        setActiveScenario(data.active);
      }
    } catch (e) {
      console.error('Error fetching scenarios:', e);
    }
  };

  const handleRunScenario = async (scenarioId: string) => {
    try {
      const res = await fetch(`${API_BASE}/simulator/scenarios/run`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ scenarioId }),
      });
      if (res.ok) {
        const data = await res.json();
        setActiveScenario(data.scenario);
        fetchRadialData();
      }
    } catch (e) {
      console.error('Error running scenario:', e);
    }
  };

  const handleCancelScenario = async () => {
    try {
      await fetch(`${API_BASE}/simulator/scenarios/cancel`, { method: 'POST' });
      setActiveScenario(null);
    } catch (e) {
      console.error(e);
    }
  };

  useEffect(() => {
    fetchRadialData();
    fetchScenarios();
    pollingRef.current = setInterval(fetchRadialData, 1500);
    const scenarioPoll = setInterval(fetchScenarios, 2000);
    return () => {
      clearInterval(pollingRef.current);
      clearInterval(scenarioPoll);
    };
  }, []);

  // Map lat/lng coordinates to SVG layout (800x480)
  const mapGeoToPos = (latitude: number, longitude: number) => {
    const paddingX = 70;
    const paddingY = 60;
    const svgW = 800;
    const svgH = 480;

    // Bengaluru bounds containing all elements
    const latMin = 12.9570;
    const latMax = 12.9800;
    const lngMin = 77.5880;
    const lngMax = 77.6100;

    const pctX = (longitude - lngMin) / (lngMax - lngMin);
    const x = paddingX + pctX * (svgW - 2 * paddingX);

    const pctY = (latitude - latMin) / (latMax - latMin);
    const y = svgH - paddingY - pctY * (svgH - 2 * paddingY);

    return { x, y };
  };

  const handleInject = async () => {
    if (!injectionTarget) return;
    try {
      const res = await fetch(`${API_BASE}/radial/inject`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ targetId: injectionTarget, type: injectionType }),
      });
      if (res.ok) {
        fetchRadialData();
      }
    } catch (e) {
      console.error('Error injecting radial fault:', e);
    }
  };

  const handleLoadSheddingToggle = async (dtId: string, currentStatus: boolean) => {
    try {
      const newStatus = !currentStatus;
      const res = await fetch(`${API_BASE}/radial/load-shedding`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ targetId: dtId, active: newStatus }),
      });
      if (res.ok) {
        setLoadSheddingActive(newStatus);
        setLoadSheddingDT(dtId);
        fetchRadialData();
      }
    } catch (e) {
      console.error('Error toggling load shedding:', e);
    }
  };

  const handleReset = async () => {
    try {
      const res = await fetch(`${API_BASE}/radial/reset`, { method: 'POST' });
      if (res.ok) {
        setSelectedNodeId(null);
        setSelectedLinkId(null);
        setLoadSheddingActive(false);
        setLoadSheddingDT('');
        fetchRadialData();
      }
    } catch (e) {
      console.error('Error resetting radial system:', e);
    }
  };

  const handleDispatch = async (incidentId: string) => {
    setIsVerifying(prev => ({ ...prev, [incidentId]: true }));
    
    // Simulate crew traveling & restoration delay
    setTimeout(async () => {
      try {
        const res = await fetch(`${API_BASE}/radial/dispatch`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ incidentId }),
        });
        if (res.ok) {
          fetchRadialData();
        }
      } catch (e) {
        console.error('Error dispatching repairs:', e);
      } finally {
        setIsVerifying(prev => ({ ...prev, [incidentId]: false }));
      }
    }, 4000); // 4 seconds repair/verification simulation
  };

  const activeIncidents = incidents.filter(i => i.status === 'active');
  const resolvedIncidents = incidents.filter(i => i.status === 'resolved');

  return (
    <div className="flex-1 flex flex-col gap-2">
      {/* Sub Header Tab switcher */}
      <div className="max-w-7xl w-full mx-auto px-4 md:px-6 pt-2 flex justify-start gap-3">
        <button
          onClick={() => setRadialTab('visualizer')}
          className={`px-4 py-2 rounded-xl text-xs font-bold uppercase tracking-wider transition-all cursor-pointer ${
            radialTab === 'visualizer'
              ? 'bg-sky-600 text-white shadow-md'
              : 'bg-slate-900 text-slate-400 border border-slate-800 hover:text-slate-200'
          }`}
        >
          Radial Tree Map
        </button>
        <button
          onClick={() => setRadialTab('ingestion')}
          className={`px-4 py-2 rounded-xl text-xs font-bold uppercase tracking-wider transition-all cursor-pointer ${
            radialTab === 'ingestion'
              ? 'bg-sky-600 text-white shadow-md'
              : 'bg-slate-900 text-slate-400 border border-slate-800 hover:text-slate-200'
          }`}
        >
          Ingestion Pipeline Monitor
        </button>
      </div>

      {radialTab === 'visualizer' ? (
        <div className="flex-1 max-w-7xl w-full mx-auto p-4 md:p-6 grid grid-cols-1 lg:grid-cols-3 gap-6 relative z-10">
          {/* LEFT COLUMN: INTERACTIVE MAP/TREE VISUALIZER */}
          <section className="lg:col-span-2 flex flex-col gap-6">
            <div className="relative glass-panel rounded-2xl p-6 overflow-hidden flex flex-col h-full select-none">
              <div className="flex justify-between items-center mb-4">
                <div className="flex items-center gap-2">
                  <Activity className="w-5 h-5 text-emerald-400 animate-pulse" />
                  <h2 className="text-lg font-bold text-white tracking-wide">Radial Tree Fault Visualizer</h2>
                </div>
                <div className="flex gap-4 text-xs">
                  <span className="flex items-center gap-1"><span className="w-2.5 h-2.5 rounded-full bg-emerald-500"></span> Live</span>
                  <span className="flex items-center gap-1"><span className="w-2.5 h-2.5 rounded-full bg-red-500 animate-ping"></span> Severed/Dark</span>
                  <span className="flex items-center gap-1"><span className="w-2.5 h-2.5 rounded-full bg-slate-500"></span> Missing IoT</span>
                </div>
              </div>

              {/* Bengaluru Cyber Map overlay */}
              <div className="flex-1 bg-slate-950/80 rounded-xl relative border border-slate-800 flex items-center justify-center p-2 min-h-[380px]">
                <svg 
                  viewBox="0 0 800 480" 
                  className="w-full h-full max-h-[460px] text-slate-400"
                  onClick={() => {
                    setSelectedNodeId(null);
                    setSelectedLinkId(null);
                  }}
                >
                  <defs>
                    <linearGradient id="g-flow" x1="0%" y1="0%" x2="100%" y2="100%">
                      <stop offset="0%" stopColor="#10B981" stopOpacity="0.4" />
                      <stop offset="100%" stopColor="#059669" stopOpacity="0" />
                    </linearGradient>
                    <filter id="glow">
                      <feGaussianBlur stdDeviation="3" result="coloredBlur"/>
                      <feMerge>
                        <feMergeNode in="coloredBlur"/>
                        <feMergeNode in="SourceGraphic"/>
                      </feMerge>
                    </filter>
                    <filter id="glow-red">
                      <feGaussianBlur stdDeviation="5" result="coloredBlur"/>
                      <feMerge>
                        <feMergeNode in="coloredBlur"/>
                        <feMergeNode in="SourceGraphic"/>
                      </feMerge>
                    </filter>
                  </defs>

                  {/* BENGALURU GEOSPATIAL BACKDROP */}
                  <g className="opacity-85 select-none pointer-events-none">
                    <line x1="40" y1="120" x2="760" y2="120" stroke="#1e293b" strokeDasharray="3 3" strokeWidth="1" />
                    <text x="50" y="115" className="fill-slate-600 text-[8px] font-mono">12.970° N</text>

                    <line x1="40" y1="240" x2="760" y2="240" stroke="#1e293b" strokeDasharray="3 3" strokeWidth="1" />
                    <text x="50" y="235" className="fill-slate-600 text-[8px] font-mono">12.965° N</text>

                    <line x1="40" y1="360" x2="760" y2="360" stroke="#1e293b" strokeDasharray="3 3" strokeWidth="1" />
                    <text x="50" y="355" className="fill-slate-600 text-[8px] font-mono">12.960° N</text>

                    <line x1="200" y1="40" x2="200" y2="440" stroke="#1e293b" strokeDasharray="3 3" strokeWidth="1" />
                    <text x="205" y="430" className="fill-slate-600 text-[8px] font-mono">77.590° E</text>

                    <line x1="400" y1="40" x2="400" y2="440" stroke="#1e293b" strokeDasharray="3 3" strokeWidth="1" />
                    <text x="405" y="430" className="fill-slate-600 text-[8px] font-mono">77.595° E</text>

                    <line x1="600" y1="40" x2="600" y2="440" stroke="#1e293b" strokeDasharray="3 3" strokeWidth="1" />
                    <text x="605" y="430" className="fill-slate-600 text-[8px] font-mono">77.600° E</text>

                    <circle cx="420" cy="100" r="15" fill="none" stroke="#1e293b" strokeWidth="1" strokeDasharray="2 2" />
                    <circle cx="420" cy="100" r="2" fill="#475569" />
                    <text x="420" y="82" textAnchor="middle" className="fill-slate-600 text-[8px] font-bold tracking-wide">CUBBON PARK</text>

                    <circle cx="210" cy="320" r="2" fill="#475569" />
                    <text x="210" y="312" textAnchor="middle" className="fill-slate-600 text-[8px] font-bold tracking-wide">MG ROAD METRO</text>

                    <circle cx="680" cy="380" r="2" fill="#475569" />
                    <text x="680" y="372" textAnchor="middle" className="fill-slate-600 text-[8px] font-bold tracking-wide">INDIRANAGAR STN</text>
                  </g>

                  {/* WIRE SPAN LINKS */}
                  {links.map((link) => {
                    const sourceNode = nodes.find(n => n.id === link.source);
                    const targetNode = nodes.find(n => n.id === link.target);
                    if (!sourceNode || !targetNode) return null;

                    const start = mapGeoToPos(sourceNode.latitude, sourceNode.longitude);
                    const end = mapGeoToPos(targetNode.latitude, targetNode.longitude);

                    const isSelected = selectedLinkId === link.id;
                    const isSevered = link.status === 'fault';
                    const isDark = sourceNode.status === 'dark' || targetNode.status === 'dark';

                    return (
                      <g 
                        key={link.id} 
                        className="cursor-pointer group"
                        onClick={(e) => {
                          e.stopPropagation();
                          setSelectedLinkId(link.id);
                          setSelectedNodeId(null);
                        }}
                      >
                        <line x1={start.x} y1={start.y} x2={end.x} y2={end.y} stroke="transparent" strokeWidth="15" />
                        <line 
                          x1={start.x} y1={start.y} x2={end.x} y2={end.y} 
                          className={`transition-all duration-300 ${
                            isSevered ? 'stroke-red-500/30' : isDark ? 'stroke-slate-800' : 'stroke-emerald-500/20'
                          }`}
                          strokeWidth={isSelected ? 6 : 4}
                        />
                        <line 
                          x1={start.x} y1={start.y} x2={end.x} y2={end.y} 
                          className={`transition-all duration-300 ${
                            isSevered ? 'stroke-red-500' : isDark ? 'stroke-slate-600' : 'stroke-emerald-500'
                          }`}
                          strokeWidth={isSelected ? 3 : 2}
                          filter={isSevered ? 'url(#glow-red)' : undefined}
                        />
                        {!isSevered && !isDark && (
                          <line 
                            x1={start.x} y1={start.y} x2={end.x} y2={end.y} 
                            className="stroke-emerald-300 animate-flow pointer-events-none opacity-80"
                            strokeWidth={1.5}
                            filter="url(#glow)"
                          />
                        )}
                      </g>
                    );
                  })}

                  {/* TREE POLE NODES */}
                  {nodes.map((node) => {
                    const pos = mapGeoToPos(node.latitude, node.longitude);
                    const isSelected = selectedNodeId === node.id;
                    const isDark = node.status === 'dark';
                    const hasSensor = node.hasSensor;
                    const hasFailedSensor = node.sensorFailed;

                    let color = '#10B981'; // nominal live
                    if (isDark) {
                      color = '#EF4444'; // dark/severed
                    } else if (hasFailedSensor) {
                      color = '#F59E0B'; // sensor malfunction yellow
                    } else if (!hasSensor) {
                      color = '#64748B'; // missing IoT gray
                    }

                    return (
                      <g
                        key={node.id}
                        transform={`translate(${pos.x}, ${pos.y})`}
                        className="cursor-pointer group"
                        onClick={(e) => {
                          e.stopPropagation();
                          setSelectedNodeId(node.id);
                          setSelectedLinkId(null);
                        }}
                      >
                        {(isDark || hasFailedSensor) && (
                          <circle 
                            r={node.type === 'substation' ? 24 : node.type === 'dt' ? 18 : 12}
                            fill="none"
                            stroke={color}
                            strokeWidth="2"
                            className="animate-ping opacity-60"
                          />
                        )}
                        <circle 
                          r={node.type === 'substation' ? 18 : node.type === 'dt' ? 14 : 9}
                          className="fill-slate-900 transition-all duration-300"
                          stroke={isSelected ? '#FFFFFF' : color}
                          strokeWidth={isSelected ? 3 : 1.5}
                          style={{ filter: isSelected ? `drop-shadow(0 0 6px ${color})` : '' }}
                        />
                        {node.type === 'substation' ? (
                          <g transform="translate(-8, -9)" className="pointer-events-none select-none">
                            <Zap className="w-4 h-4 text-emerald-400 fill-emerald-400/20" />
                          </g>
                        ) : node.type === 'dt' ? (
                          <g transform="translate(-7, -7)" className="pointer-events-none select-none">
                            <Cpu className="w-3.5 h-3.5 text-sky-400" />
                          </g>
                        ) : null}
                        <text
                          y={node.type === 'substation' ? 32 : node.type === 'dt' ? 26 : 20}
                          textAnchor="middle"
                          className={`text-[8px] font-semibold font-mono tracking-wider transition-colors ${
                            isSelected ? 'fill-white font-bold' : 'fill-slate-400 group-hover:fill-slate-200'
                          }`}
                        >
                          {node.id}
                        </text>
                      </g>
                    );
                  })}
                </svg>
              </div>
            </div>
          </section>

          {/* RIGHT COLUMN: INCIDENT ALERTS & SIMULATOR CONSOLE */}
          <section className="flex flex-col gap-6">
            
            {/* INCIDENT REPORT CONTAINER */}
            <div className="glass-panel rounded-2xl p-6 flex flex-col gap-4">
              <h3 className="text-lg font-bold text-white flex items-center gap-2">
                <ShieldAlert className="text-rose-500 w-5 h-5" />
                AI Root Cause Analyzer Output
              </h3>

              <div className="flex-1 overflow-y-auto max-h-[300px] flex flex-col gap-3">
                {activeIncidents.length > 0 ? (
                  activeIncidents.map((inc) => {
                    const verifying = isVerifying[inc.id] || false;
                    
                    const jsonOutput = JSON.stringify({
                      faultSpan: inc.faultSpan,
                      coordinates: {
                        lat: parseFloat(inc.coordinates.lat.toFixed(4)),
                        lng: parseFloat(inc.coordinates.lng.toFixed(4))
                      },
                      affectedPoles: inc.affectedPoles,
                      confidence: inc.confidence
                    }, null, 2);

                    return (
                      <div key={inc.id} className="p-4 bg-slate-900/60 border border-slate-800 rounded-xl hover:border-slate-700 transition-all">
                        <div className="flex justify-between items-center mb-2">
                          <span className="text-[10px] bg-red-500/10 text-red-400 border border-red-500/20 px-2 py-0.5 rounded uppercase font-bold tracking-wider">
                            {inc.type.replace('_', ' ')}
                          </span>
                          <span className="text-[9px] text-slate-500 font-mono">
                            {new Date(inc.detectedAt).toLocaleTimeString()}
                          </span>
                        </div>

                        <div className="bg-slate-950 p-3 rounded-lg border border-slate-800 font-mono text-[10px] text-emerald-400/90 leading-relaxed mb-3 overflow-x-auto shadow-inner select-all">
                          <pre>{jsonOutput}</pre>
                        </div>

                        <div className="flex items-center justify-between border-t border-slate-850 pt-2.5 mt-1">
                          <span className="text-[8px] text-slate-400 font-mono">
                            Locating span via tree traversal...
                          </span>

                          <button
                            onClick={() => handleDispatch(inc.id)}
                            disabled={verifying}
                            className="bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-[9px] px-3 py-1.5 rounded-lg transition-all flex items-center gap-1.5 cursor-pointer disabled:bg-emerald-900/40"
                          >
                            {verifying ? (
                              <>
                                <span className="w-2.5 h-2.5 rounded-full border-2 border-emerald-400 border-t-transparent animate-spin"></span>
                                Verifying...
                              </>
                            ) : (
                              <>
                                <Hammer className="w-3 h-3" />
                                Verify Restoration
                              </>
                            )}
                          </button>
                        </div>
                      </div>
                    );
                  })
                ) : (
                  <div className="flex flex-col items-center justify-center text-center py-12 border border-dashed border-slate-800 rounded-xl bg-slate-900/10">
                    <CheckCircle className="w-10 h-10 text-emerald-500/30 mb-2" />
                    <p className="text-xs text-slate-400">All Radial Branches Live.</p>
                    <p className="text-[9px] text-slate-500 mt-1">Tree-traversal fault localized: 0 events detected.</p>
                  </div>
                )}

                {resolvedIncidents.length > 0 && (
                  <div className="border-t border-slate-800/80 pt-3">
                    <span className="text-[10px] text-slate-500 font-bold uppercase tracking-wider block mb-2">Restoration History</span>
                    <div className="space-y-1.5 max-h-24 overflow-y-auto">
                      {resolvedIncidents.map(inc => (
                        <div key={inc.id} className="text-[9px] text-slate-400 flex justify-between items-center bg-slate-950/40 px-2.5 py-1.5 rounded border border-slate-900">
                          <span className="font-mono">Span: {inc.faultSpan}</span>
                          <span className="text-emerald-400 font-bold flex items-center gap-1">
                            <CheckCircle className="w-3 h-3" /> Auto-Verified
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* RADIAL SIMULATOR INJECTION CONTROL */}
            <div className="glass-panel rounded-2xl p-6 flex flex-col justify-between min-h-[280px]">
              <div>
                <h3 className="text-lg font-bold text-white mb-4 flex items-center gap-2">
                  <Power className="text-sky-400 w-5 h-5" />
                  Radial Grid Simulator
                </h3>

                <div className="bg-slate-900/60 p-4 rounded-xl border border-slate-800 mb-4 space-y-3.5">
                  <div className="flex justify-between items-center gap-2">
                    <span className="text-[10px] text-slate-400 uppercase font-mono">Failure Vector</span>
                    <div className="flex gap-2">
                      <button 
                        onClick={() => { setInjectionType('span_cut'); setInjectionTarget(''); }}
                        className={`text-[9px] px-2 py-1 rounded border font-bold uppercase transition-all ${injectionType === 'span_cut' ? 'bg-red-500/20 text-red-400 border-red-500/30' : 'bg-slate-950 text-slate-500 border-slate-800'}`}
                      >
                        Span Break
                      </button>
                      <button 
                        onClick={() => { setInjectionType('dt_fail'); setInjectionTarget(''); }}
                        className={`text-[9px] px-2 py-1 rounded border font-bold uppercase transition-all ${injectionType === 'dt_fail' ? 'bg-red-500/20 text-red-400 border-red-500/30' : 'bg-slate-950 text-slate-500 border-slate-800'}`}
                      >
                        DT Fail
                      </button>
                      <button 
                        onClick={() => { setInjectionType('sensor_fail'); setInjectionTarget(''); }}
                        className={`text-[9px] px-2 py-1 rounded border font-bold uppercase transition-all ${injectionType === 'sensor_fail' ? 'bg-red-500/20 text-red-400 border-red-500/30' : 'bg-slate-950 text-slate-500 border-slate-800'}`}
                      >
                        IoT Fault
                      </button>
                    </div>
                  </div>

                  <div>
                    <label className="text-[10px] text-slate-400 block mb-1">Target Element</label>
                    <select
                      value={injectionTarget}
                      onChange={(e) => setInjectionTarget(e.target.value)}
                      className="w-full bg-slate-950 border border-slate-800 text-slate-300 text-xs rounded-lg p-2 outline-none focus:border-rose-500/50 transition-colors"
                    >
                      <option value="">-- Choose Asset Node/Link --</option>
                      
                      {injectionType === 'span_cut' && (
                        <>
                          <optgroup label="DT-2 Kanakapura Branch Spans">
                            <option value="P2211-P2212">P2211 - P2212 (Expected Test)</option>
                            <option value="P2213-P2214">P2213 - P2214</option>
                            <option value="P2214-P2215">P2214 - P2215</option>
                            <option value="P2201-P2202">P2201 - P2202</option>
                          </optgroup>
                          <optgroup label="DT-1 MG Road Branch Spans">
                            <option value="P11-P12">P11 - P12</option>
                            <option value="P12-P13">P12 - P13</option>
                          </optgroup>
                        </>
                      )}

                      {injectionType === 'dt_fail' && (
                        <>
                          <option value="DT_1">DT-1 (MG Road DT)</option>
                          <option value="DT_2">DT-2 (Kanakapura DT)</option>
                          <option value="DT_3">DT-3 (Indiranagar DT)</option>
                        </>
                      )}

                      {injectionType === 'sensor_fail' && (
                        <>
                          <optgroup label="DT-2 Poles Sensors">
                            <option value="P2211">P2211 Sensor</option>
                            <option value="P2213">P2213 Sensor</option>
                          </optgroup>
                          <optgroup label="DT-1 Poles Sensors">
                            <option value="P11">P11 Sensor</option>
                          </optgroup>
                        </>
                      )}
                    </select>
                  </div>

                  <div className="border-t border-slate-850 pt-3 mt-1 flex justify-between items-center gap-2">
                    <div className="text-left">
                      <span className="text-[10px] text-slate-400 block font-bold">Planned Load Shedding</span>
                      <span className="text-[8px] text-slate-500 leading-normal block">Planned outages do not raise alerts</span>
                    </div>
                    <div className="flex gap-2">
                      <select
                        value={loadSheddingDT}
                        onChange={(e) => setLoadSheddingDT(e.target.value)}
                        className="bg-slate-950 border border-slate-800 text-slate-300 text-[9px] rounded p-1 outline-none"
                      >
                        <option value="">-- Choose DT --</option>
                        <option value="DT_1">DT-1 Branch</option>
                        <option value="DT_2">DT-2 Branch</option>
                      </select>
                      <button
                        onClick={() => handleLoadSheddingToggle(loadSheddingDT, loadSheddingActive)}
                        disabled={!loadSheddingDT}
                        className={`text-[9px] px-2.5 py-1 rounded font-bold uppercase transition-all cursor-pointer ${
                          loadSheddingActive 
                            ? 'bg-sky-500/20 text-sky-400 border border-sky-500/30' 
                            : 'bg-slate-950 text-slate-500 border border-slate-800 disabled:opacity-40'
                        }`}
                      >
                        {loadSheddingActive ? 'Shedding' : 'Nominal'}
                      </button>
                    </div>
                  </div>

                </div>
              </div>

              <div className="flex gap-2.5">
                <button
                  onClick={handleInject}
                  disabled={!injectionTarget}
                  className="flex-1 bg-rose-600 hover:bg-rose-500 disabled:bg-rose-950 disabled:text-rose-800 font-bold text-xs text-white py-3 px-4 rounded-xl transition-all shadow-lg hover:shadow-rose-500/10 flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Play className="w-3.5 h-3.5" /> Inject Fault Target
                </button>
                <button
                  onClick={handleReset}
                  className="bg-slate-800 hover:bg-slate-700 text-slate-300 py-3 px-4 rounded-xl transition-all flex items-center justify-center cursor-pointer"
                  title="Restore Radial Network"
                >
                  <RotateCcw className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* AUTOMATED SCENARIO SIMULATOR */}
            <div className="glass-panel rounded-2xl p-6 flex flex-col gap-3">
              <h3 className="text-lg font-bold text-white flex items-center gap-2">
                <Cpu className="text-violet-400 w-5 h-5" />
                Automated Fault Scenarios
              </h3>

              {activeScenario && activeScenario.status === 'running' && (
                <div className="bg-violet-500/10 border border-violet-500/30 rounded-xl p-3">
                  <div className="flex justify-between items-center mb-1">
                    <span className="text-[10px] font-bold text-violet-400 uppercase">{activeScenario.name}</span>
                    <button onClick={handleCancelScenario} className="text-[9px] text-rose-400 hover:text-rose-300 cursor-pointer">Cancel</button>
                  </div>
                  <div className="w-full bg-slate-800 rounded-full h-1.5 mb-2">
                    <div
                      className="bg-violet-500 h-1.5 rounded-full transition-all"
                      style={{ width: `${(activeScenario.currentStep / activeScenario.totalSteps) * 100}%` }}
                    />
                  </div>
                  <div className="max-h-16 overflow-y-auto space-y-0.5">
                    {activeScenario.log.slice(-3).map((entry: string, i: number) => (
                      <p key={i} className="text-[8px] text-slate-400 font-mono">{entry}</p>
                    ))}
                  </div>
                </div>
              )}

              <div className="space-y-1.5 max-h-36 overflow-y-auto">
                {scenarios.map(scn => (
                  <button
                    key={scn.id}
                    onClick={() => handleRunScenario(scn.id)}
                    disabled={activeScenario?.status === 'running'}
                    className="w-full text-left bg-slate-900/60 border border-slate-800 hover:border-violet-500/30 rounded-lg p-2.5 transition-all cursor-pointer disabled:opacity-40"
                  >
                    <span className="text-[10px] font-bold text-slate-200 block">{scn.name}</span>
                    <span className="text-[8px] text-slate-500 leading-snug">{scn.description.slice(0, 80)}...</span>
                  </button>
                ))}
              </div>
            </div>

          </section>
        </div>
      ) : (
        <IngestionConsole />
      )}
    </div>
  );
};
export default RadialDashboard;
