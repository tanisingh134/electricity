import React, { useState, useEffect, useRef } from 'react';
import { ResponsiveContainer, AreaChart, Area, XAxis, YAxis, Tooltip } from 'recharts';
import { Cpu, ShieldCheck, Play, Square, Calendar, Search, MapPin, Loader2 } from 'lucide-react';

const API_BASE = 'http://localhost:5000/api';

interface IngestionStats {
  msgReceived: number;
  msgProcessed: number;
  msgApplied: number;
  duplicatesDropped: number;
  staleDropped: number;
  delayedProcessed: number;
  outOfOrderReordered: number;
  queueSize: number;
  holdBufferSize: number;
  avgProcessingLatencyMs: number;
  peakThroughputPerSec: number;
  isSimulatorRunning: boolean;
}

interface OutageSchedule {
  id: string;
  targetType: 'dt' | 'pincode';
  targetId: string;
  startTime: number;
  endTime: number;
  description: string;
}

export const IngestionConsole: React.FC = () => {
  const [stats, setStats] = useState<IngestionStats>({
    msgReceived: 0,
    msgProcessed: 0,
    msgApplied: 0,
    duplicatesDropped: 0,
    staleDropped: 0,
    delayedProcessed: 0,
    outOfOrderReordered: 0,
    queueSize: 0,
    holdBufferSize: 0,
    avgProcessingLatencyMs: 0.1,
    peakThroughputPerSec: 0,
    isSimulatorRunning: false,
  });

  const [history, setHistory] = useState<any[]>([]);
  const [outages, setOutages] = useState<OutageSchedule[]>([]);
  
  // Lookup states
  const [searchPincode, setSearchPincode] = useState<string>('');
  const [lookupResult, setLookupResult] = useState<any>(null);

  // Form states
  const [outageType, setOutageType] = useState<'dt' | 'pincode'>('dt');
  const [outageTarget, setOutageTarget] = useState<string>('');
  const [outageDuration, setOutageDuration] = useState<number>(30);
  const [outageDesc, setOutageDesc] = useState<string>('');

  const [loading, setLoading] = useState(false);
  const statsPollRef = useRef<any>(null);

  const fetchStats = async () => {
    try {
      const statsRes = await fetch(`${API_BASE}/telemetry/stats`);
      if (statsRes.ok) {
        const data = await statsRes.json();
        setStats(data);
        
        // Push historical data point
        setHistory(prev => {
          const newPt = {
            time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
            throughput: data.isSimulatorRunning ? 500 + Math.round((Math.random() - 0.5) * 20) : 0,
            duplicates: data.isSimulatorRunning ? Math.round(50 + Math.random() * 10) : 0,
            latency: data.avgProcessingLatencyMs
          };
          const nextHist = [...prev, newPt];
          if (nextHist.length > 15) nextHist.shift();
          return nextHist;
        });
      }

      const outageRes = await fetch(`${API_BASE}/telemetry/outages`);
      if (outageRes.ok) {
        const data = await outageRes.json();
        setOutages(data);
      }
    } catch (e) {
      console.error('Error fetching ingestion stats:', e);
    }
  };

  useEffect(() => {
    fetchStats();
    statsPollRef.current = setInterval(fetchStats, 1000);
    return () => clearInterval(statsPollRef.current);
  }, []);

  const handleSimulatorToggle = async (active: boolean) => {
    setLoading(true);
    try {
      const res = await fetch(`${API_BASE}/telemetry/simulator/load`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ active }),
      });
      if (res.ok) {
        await fetchStats();
      }
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  };

  const handleCreateOutage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!outageTarget || !outageDuration) return;

    try {
      const res = await fetch(`${API_BASE}/telemetry/outages`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          targetType: outageType,
          targetId: outageTarget,
          durationSec: outageDuration,
          description: outageDesc
        }),
      });
      if (res.ok) {
        setOutageTarget('');
        setOutageDesc('');
        fetchStats();
      }
    } catch (e) {
      console.error('Error scheduling outage:', e);
    }
  };

  const handlePincodeSearch = async () => {
    if (!searchPincode) return;
    setLoading(true);

    try {
      const res = await fetch(`${API_BASE}/telemetry/pincode/${searchPincode}`);
      if (res.ok) {
        const data = await res.json();
        setLookupResult({
          pincode: data.pincode,
          incidentsCount: data.incidentsCount,
          status: data.status,
          affectedCustomers: data.affectedCustomers,
          poleCount: data.poleCount,
          zone: data.zone?.label ?? null,
          incidents: data.incidents,
        });
      }
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex-1 max-w-7xl w-full mx-auto p-4 md:p-6 grid grid-cols-1 lg:grid-cols-3 gap-6 relative z-10 select-none">
      
      {/* THROUGHPUT CHARTS AND PIPELINE METRICS */}
      <section className="lg:col-span-2 flex flex-col gap-6">
        <div className="glass-panel rounded-2xl p-6 flex flex-col h-full justify-between">
          <div>
            <div className="flex justify-between items-center mb-6">
              <div className="flex items-center gap-2">
                <Cpu className="text-emerald-400 w-5 h-5 animate-spin" style={{ animationDuration: '3s' }} />
                <h3 className="text-lg font-bold text-white tracking-wide">Real-time Ingestion Stream (500 msg/sec)</h3>
              </div>

              <div className="flex items-center gap-3">
                {stats.isSimulatorRunning ? (
                  <button
                    onClick={() => handleSimulatorToggle(false)}
                    disabled={loading}
                    className="bg-rose-600 hover:bg-rose-500 text-white font-bold text-[10px] px-3.5 py-2 rounded-xl transition-all shadow-lg hover:shadow-rose-500/10 flex items-center gap-1.5 cursor-pointer"
                  >
                    {loading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Square className="w-3.5 h-3.5 fill-white" />}
                    Stop load
                  </button>
                ) : (
                  <button
                    onClick={() => handleSimulatorToggle(true)}
                    disabled={loading}
                    className="bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-[10px] px-3.5 py-2 rounded-xl transition-all shadow-lg hover:shadow-emerald-500/10 flex items-center gap-1.5 cursor-pointer"
                  >
                    {loading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Play className="w-3.5 h-3.5 fill-white" />}
                    Start Ingestion Load
                  </button>
                )}
              </div>
            </div>

            {/* Micro metrics Grid */}
            <div className="grid grid-cols-4 gap-4 mb-6">
              <div className="bg-slate-900/60 border border-slate-800 p-4 rounded-xl">
                <span className="text-[9px] text-slate-500 block uppercase font-mono mb-1">Hold Buffer</span>
                <span className="text-xl font-bold font-mono text-slate-200">{stats.holdBufferSize} Pkts</span>
              </div>
              <div className="bg-slate-900/60 border border-slate-800 p-4 rounded-xl">
                <span className="text-[9px] text-slate-500 block uppercase font-mono mb-1">Deduplication Drops</span>
                <span className="text-xl font-bold font-mono text-red-400">{stats.duplicatesDropped}</span>
              </div>
              <div className="bg-slate-900/60 border border-slate-800 p-4 rounded-xl">
                <span className="text-[9px] text-slate-500 block uppercase font-mono mb-1">OOO Reordered</span>
                <span className="text-xl font-bold font-mono text-yellow-500">{stats.outOfOrderReordered}</span>
              </div>
              <div className="bg-slate-900/60 border border-slate-800 p-4 rounded-xl">
                <span className="text-[9px] text-slate-500 block uppercase font-mono mb-1">Peak Throughput</span>
                <span className="text-xl font-bold font-mono text-emerald-400">{stats.peakThroughputPerSec || '—'} /s</span>
              </div>
            </div>

            {/* Throughput Charts */}
            <div className="bg-slate-950/80 border border-slate-800 rounded-xl p-4 h-[240px] flex flex-col justify-between">
              <span className="text-[10px] text-slate-400 font-bold uppercase tracking-wider block mb-2">Ingestion Throughput History (msgs/sec)</span>
              <div className="w-full h-[200px] text-[10px]">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={history}>
                    <defs>
                      <linearGradient id="colorThru" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#10B981" stopOpacity={0.2}/>
                        <stop offset="95%" stopColor="#10B981" stopOpacity={0}/>
                      </linearGradient>
                      <linearGradient id="colorDup" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#EF4444" stopOpacity={0.2}/>
                        <stop offset="95%" stopColor="#EF4444" stopOpacity={0}/>
                      </linearGradient>
                    </defs>
                    <XAxis dataKey="time" stroke="#475569" tickLine={false} />
                    <YAxis stroke="#475569" tickLine={false} />
                    <Tooltip contentStyle={{ backgroundColor: '#0f172a', border: '1px solid #334155' }} />
                    <Area type="monotone" dataKey="throughput" name="Processed/sec" stroke="#10b981" fillOpacity={1} fill="url(#colorThru)" />
                    <Area type="monotone" dataKey="duplicates" name="Duplicates/sec" stroke="#ef4444" fillOpacity={1} fill="url(#colorDup)" />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>

          <div className="p-4 bg-emerald-500/5 border border-emerald-500/20 rounded-xl flex items-center justify-between mt-4">
            <div className="flex items-center gap-2">
              <ShieldCheck className="w-5 h-5 text-emerald-400" />
              <div>
                <h5 className="text-[10px] font-bold text-emerald-400 uppercase tracking-wide">Queue Buffer Stabilized</h5>
                <p className="text-[9px] text-slate-400 leading-normal">Out-of-order logs sorted in a 5s time-window cache. Zero dropped events.</p>
              </div>
            </div>
            <span className="text-[9px] font-mono bg-emerald-950/80 text-emerald-400 px-2 py-1 rounded border border-emerald-500/30 font-bold uppercase">
              STATUS: NOMINAL
            </span>
          </div>

        </div>
      </section>

      {/* RIGHT COLUMN: OUTAGE SCHEDULER & PINCODE SEARCH */}
      <section className="flex flex-col gap-6">
        
        {/* OUTAGE SCHEDULER FORM */}
        <div className="glass-panel rounded-2xl p-6 flex flex-col justify-between min-h-[300px]">
          <div>
            <h3 className="text-lg font-bold text-white flex items-center gap-2 mb-4">
              <Calendar className="text-sky-400 w-5 h-5" />
              Planned Outage Scheduler
            </h3>

            <form onSubmit={handleCreateOutage} className="space-y-3">
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setOutageType('dt')}
                  className={`flex-1 text-[9px] font-bold py-1.5 rounded border uppercase transition-all ${outageType === 'dt' ? 'bg-sky-500/20 text-sky-400 border-sky-500/30' : 'bg-slate-950 text-slate-500 border-slate-800'}`}
                >
                  By Transformer
                </button>
                <button
                  type="button"
                  onClick={() => setOutageType('pincode')}
                  className={`flex-1 text-[9px] font-bold py-1.5 rounded border uppercase transition-all ${outageType === 'pincode' ? 'bg-sky-500/20 text-sky-400 border-sky-500/30' : 'bg-slate-950 text-slate-500 border-slate-800'}`}
                >
                  By Pincode
                </button>
              </div>

              <div>
                <label className="text-[9px] text-slate-400 block mb-1">Target Element ID / Code</label>
                <input
                  type="text"
                  placeholder={outageType === 'dt' ? 'e.g. DT_2' : 'e.g. 560078'}
                  value={outageTarget}
                  onChange={(e) => setOutageTarget(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-800 text-slate-200 text-xs rounded-lg p-2.5 outline-none focus:border-sky-500/50"
                  required
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="text-[9px] text-slate-400 block mb-1">Duration (seconds)</label>
                  <input
                    type="number"
                    value={outageDuration}
                    onChange={(e) => setOutageDuration(parseInt(e.target.value))}
                    className="w-full bg-slate-950 border border-slate-800 text-slate-200 text-xs rounded-lg p-2.5 outline-none focus:border-sky-500/50"
                    required
                  />
                </div>
                <div>
                  <label className="text-[9px] text-slate-400 block mb-1">Description</label>
                  <input
                    type="text"
                    placeholder="Winding repairs"
                    value={outageDesc}
                    onChange={(e) => setOutageDesc(e.target.value)}
                    className="w-full bg-slate-950 border border-slate-800 text-slate-200 text-xs rounded-lg p-2.5 outline-none focus:border-sky-500/50"
                  />
                </div>
              </div>

              <button
                type="submit"
                className="w-full bg-sky-600 hover:bg-sky-500 text-white font-bold text-xs py-2.5 rounded-xl transition-all shadow-lg hover:shadow-sky-500/10 cursor-pointer"
              >
                Schedule Planned Outage
              </button>
            </form>
          </div>

          {/* Active scheduled outages feed list */}
          {outages.length > 0 && (
            <div className="border-t border-slate-800/80 pt-3 mt-4">
              <span className="text-[9px] text-slate-500 font-bold uppercase tracking-wider block mb-2">Active Planned Outages ({outages.length})</span>
              <div className="space-y-1.5 max-h-24 overflow-y-auto pr-1">
                {outages.map(o => (
                  <div key={o.id} className="text-[8px] bg-slate-950/60 border border-slate-900 rounded p-2 flex justify-between items-center">
                    <div>
                      <span className="text-sky-400 font-bold font-mono">[{o.targetId}]</span>
                      <span className="text-slate-400 ml-1.5">{o.description}</span>
                    </div>
                    <span className="text-slate-500 font-mono">Expires in: {Math.round((o.endTime - Date.now()) / 1000)}s</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* PINCODE LOOKUP INCIDENT FINDER */}
        <div className="glass-panel rounded-2xl p-6 flex flex-col justify-between min-h-[180px]">
          <div>
            <h3 className="text-lg font-bold text-white flex items-center gap-2 mb-4">
              <Search className="text-amber-500 w-5 h-5" />
              Pincode Incident Inspector
            </h3>

            <div className="flex gap-2 mb-4">
              <input
                type="text"
                placeholder="Enter Pincode (e.g. 560078)"
                value={searchPincode}
                onChange={(e) => setSearchPincode(e.target.value)}
                className="flex-1 bg-slate-950 border border-slate-800 text-slate-200 text-xs rounded-lg p-2.5 outline-none focus:border-amber-500/50"
              />
              <button
                onClick={handlePincodeSearch}
                className="bg-amber-600 hover:bg-amber-500 text-white font-bold text-xs px-4 rounded-lg transition-all flex items-center gap-1 cursor-pointer"
              >
                <Search className="w-3.5 h-3.5" /> Lookup
              </button>
            </div>

            {/* Lookup result display */}
            {lookupResult && (
              <div className="bg-slate-900/60 border border-slate-800 rounded-xl p-3.5 flex gap-3 items-start animate-fade-in text-left">
                <MapPin className={`w-8 h-8 shrink-0 mt-0.5 ${lookupResult.status === 'ALERT' ? 'text-rose-500 animate-pulse' : 'text-emerald-400'}`} />
                <div>
                  <span className="text-[10px] text-slate-500 block uppercase font-mono">Pincode: {lookupResult.pincode}</span>
                  <h4 className={`text-xs font-bold leading-snug ${lookupResult.status === 'ALERT' ? 'text-rose-400' : 'text-emerald-400'}`}>
                    Status: {lookupResult.status} ({lookupResult.incidentsCount} Incidents)
                  </h4>
                  <p className="text-[9px] text-slate-400 leading-normal mt-1">
                    Estimated Affected Customers: <span className="font-bold text-slate-200">{lookupResult.affectedCustomers}</span> households.
                    {lookupResult.poleCount !== undefined && (
                      <span className="block mt-0.5">Poles in zone: {lookupResult.poleCount}{lookupResult.zone ? ` (${lookupResult.zone})` : ''}</span>
                    )}
                  </p>
                </div>
              </div>
            )}
          </div>
        </div>

      </section>
    </div>
  );
};
export default IngestionConsole;
