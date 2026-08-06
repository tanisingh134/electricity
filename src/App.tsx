import { useState, useEffect, useRef } from 'react';
import type { GridNode, GridLink, TelemetryReading, Ticket } from './types';
import { GridVisualizer } from './components/GridVisualizer';
import { TelemetryDashboard } from './components/TelemetryDashboard';
import { FaultSimulator } from './components/FaultSimulator';
import { TicketSystem } from './components/TicketSystem';
import { AIIncidentSummaryModal } from './components/AIIncidentSummaryModal';
import { RadialDashboard } from './components/RadialDashboard';
import { ShieldAlert, Zap, Cpu } from 'lucide-react';

const API_BASE = 'http://localhost:5000/api';

function App() {
  const [nodes, setNodes] = useState<GridNode[]>([]);
  const [links, setLinks] = useState<GridLink[]>([]);
  const [tickets, setTickets] = useState<Ticket[]>([]);
  const [selectedNode, setSelectedNode] = useState<GridNode | null>(null);
  const [selectedLink, setSelectedLink] = useState<GridLink | null>(null);
  const [telemetryHistory, setTelemetryHistory] = useState<Record<string, TelemetryReading[]>>({});
  
  // Grid System switcher: transmission (Delhi) vs. radial (Bengaluru)
  const [gridSystem, setGridSystem] = useState<'transmission' | 'radial'>('transmission');

  // Auto-Verification Engine States
  const [isAutoVerifyEnabled, setIsAutoVerifyEnabled] = useState<boolean>(true);
  const [autoVerifyingTicketId, setAutoVerifyingTicketId] = useState<string | null>(null);
  const [verificationProgress, setVerificationProgress] = useState<number>(0);
  const [verificationLogs, setVerificationLogs] = useState<string[]>([]);
  
  // AI Incident Summary State
  const [selectedTicketForSummary, setSelectedTicketForSummary] = useState<Ticket | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [apiError, setApiError] = useState<string | null>(null);
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null);

  const pollingRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const fetchGridData = async () => {
    try {
      const gridRes = await fetch(`${API_BASE}/grid`);
      if (gridRes.ok) {
        const { nodes: newNodes, links: newLinks } = await gridRes.json();
        setNodes(newNodes);
        setLinks(newLinks);
        setLastUpdated(new Date());
        setApiError(newNodes.length === 0 ? 'Grid API returned empty data — backend may need a restart.' : null);

        if (selectedNode) {
          const freshNode = newNodes.find((n: GridNode) => n.id === selectedNode.id);
          if (freshNode) setSelectedNode(freshNode);
        }
      } else {
        setApiError(`Server responded with ${gridRes.status}. Is the backend running?`);
      }

      const ticketsRes = await fetch(`${API_BASE}/tickets`);
      if (ticketsRes.ok) {
        setTickets(await ticketsRes.json());
      }
    } catch (error) {
      setApiError('Cannot reach backend at localhost:5000. Start it with: cd backend && npm run dev');
      console.error('Error fetching grid state:', error);
    } finally {
      setIsLoading(false);
    }
  };

  // Fetch historical telemetry for a specific node
  const fetchTelemetryHistory = async (nodeId: string) => {
    try {
      const res = await fetch(`${API_BASE}/telemetry/${nodeId}?limit=15`);
      if (res.ok) {
        const data = await res.json();
        setTelemetryHistory((prev) => ({
          ...prev,
          [nodeId]: data.readings,
        }));
      }
    } catch (e) {
      console.error(`Error fetching telemetry for ${nodeId}:`, e);
    }
  };

  // Start polling
  useEffect(() => {
    fetchGridData();
    pollingRef.current = setInterval(fetchGridData, 1500);

    return () => {
      if (pollingRef.current) clearInterval(pollingRef.current);
    };
  }, [selectedNode]);

  // Fetch telemetry whenever selected node changes or updates
  useEffect(() => {
    if (selectedNode) {
      fetchTelemetryHistory(selectedNode.id);
      
      // Secondary telemetry interval specifically for chart updates
      const tInterval = setInterval(() => {
        fetchTelemetryHistory(selectedNode.id);
      }, 1500);

      return () => clearInterval(tInterval);
    }
  }, [selectedNode]);

  // Closed Loop Auto-Verification Simulation
  const startAutoVerification = (ticketId: string) => {
    setAutoVerifyingTicketId(ticketId);
    setVerificationProgress(0);
    
    const initialLogs = [
      "Initializing Auto-Verification Engine...",
      "Connecting to sensor telemetry at coordinates...",
      "Analyzing grid impedance metrics..."
    ];
    setVerificationLogs(initialLogs);

    const steps = [
      { progress: 20, log: "Diagnostic sweep: Dispatch crew arrived. Injecting test signal..." },
      { progress: 40, log: "Insulation test: Leakage check at 1.2MΩ. Limit is >1.0MΩ. Status: PASSED." },
      { progress: 60, log: "Thermal footprint inspection: Transformer cooling verified. Status: NOMINAL." },
      { progress: 80, log: "Busbar synchronization: Upstream phase angle matching at 50.01Hz..." },
      { progress: 100, log: "Auto-verification complete. Closed-loop checks nominal. Resolving work order." }
    ];

    let stepIndex = 0;
    const interval = setInterval(async () => {
      if (stepIndex < steps.length) {
        const currentStep = steps[stepIndex];
        setVerificationProgress(currentStep.progress);
        setVerificationLogs(prev => [...prev, currentStep.log]);
        stepIndex++;
      } else {
        clearInterval(interval);
        // Automatically resolve ticket and clear fault in DB
        try {
          const res = await fetch(`${API_BASE}/tickets/${ticketId}/status`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ status: 'resolved' }),
          });
          if (res.ok) {
            await fetchGridData();
          }
        } catch (e) {
          console.error('Error auto-resolving ticket:', e);
        }
        setAutoVerifyingTicketId(null);
      }
    }, 1800); // 1.8s interval, total ~9s
  };

  const handleRunVerification = (ticketId: string) => {
    startAutoVerification(ticketId);
  };

  // Inject a fault
  const handleInjectFault = async (targetId: string, faultType: string) => {
    try {
      const res = await fetch(`${API_BASE}/simulator/inject`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ targetId, faultType }),
      });
      if (res.ok) {
        await fetchGridData();
      }
    } catch (e) {
      console.error('Error injecting fault:', e);
    }
  };

  // Reset simulation
  const handleResetSimulation = async () => {
    try {
      const res = await fetch(`${API_BASE}/simulator/reset`, { method: 'POST' });
      if (res.ok) {
        setSelectedNode(null);
        setSelectedLink(null);
        setTelemetryHistory({});
        setAutoVerifyingTicketId(null);
        await fetchGridData();
      }
    } catch (e) {
      console.error('Error resetting simulation:', e);
    }
  };

  // Dispatch or Resolve Ticket
  const handleUpdateTicketStatus = async (ticketId: string, status: 'dispatched' | 'resolved') => {
    try {
      const res = await fetch(`${API_BASE}/tickets/${ticketId}/status`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status }),
      });
      if (res.ok) {
        await fetchGridData();
        if (status === 'dispatched' && isAutoVerifyEnabled) {
          startAutoVerification(ticketId);
        }
      }
    } catch (e) {
      console.error('Error updating ticket status:', e);
    }
  };

  const activeFaultsCount = nodes.filter(n => n.status === 'fault').length + links.filter(l => l.status === 'fault').length;

  return (
    <div className="min-h-screen bg-[#030712] text-slate-100 flex flex-col font-sans antialiased selection:bg-emerald-500/30">
      {/* GLOWING AMBIENT BACKGROUNDS */}
      <div className="absolute top-0 left-1/4 w-[500px] h-[500px] bg-emerald-500/5 rounded-full blur-[120px] pointer-events-none"></div>
      <div className="absolute bottom-0 right-1/4 w-[600px] h-[600px] bg-sky-500/5 rounded-full blur-[150px] pointer-events-none"></div>

      {/* TOP COMMAND NAVIGATION */}
      <header className="sticky top-0 z-40 w-full border-b border-slate-800 bg-[#030712]/85 backdrop-blur-md px-6 py-4 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="p-2 bg-emerald-950/50 rounded-xl border border-emerald-500/30 shadow-inner">
            <Zap className="w-5 h-5 text-emerald-400 fill-emerald-400/20" />
          </div>
          <div>
            <h1 className="text-md font-bold tracking-tight text-white flex items-center gap-2">
              AETHERIS GRID
              <span className="text-[10px] bg-emerald-500/10 text-emerald-400 font-mono px-2 py-0.5 rounded border border-emerald-500/20 uppercase">
                AI Diagnostics
              </span>
            </h1>
            <p className="text-[10px] text-slate-400">Power Distribution Fault Localization & Dispatch System</p>
          </div>
        </div>

        {/* Grid System Selector Switcher */}
        <div className="flex items-center gap-1.5 bg-slate-900 border border-slate-800 p-1 rounded-xl shadow-inner select-none shrink-0">
          <button
            onClick={() => setGridSystem('transmission')}
            className={`px-3 py-1.5 rounded-lg text-[9px] font-bold uppercase tracking-wider transition-all cursor-pointer ${
              gridSystem === 'transmission'
                ? 'bg-emerald-600 text-white shadow-md'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            Transmission Grid (Delhi)
          </button>
          <button
            onClick={() => setGridSystem('radial')}
            className={`px-3 py-1.5 rounded-lg text-[9px] font-bold uppercase tracking-wider transition-all cursor-pointer ${
              gridSystem === 'radial'
                ? 'bg-emerald-600 text-white shadow-md'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            Radial Network (Bengaluru)
          </button>
        </div>

        {/* Live Diagnostics Summary & Auto-Verify controls */}
        <div className="hidden lg:flex items-center gap-4">
          <div className="flex gap-4 items-center">
            {/* Auto Verification Toggle */}
            {gridSystem === 'transmission' && (
              <>
                <div 
                  onClick={() => setIsAutoVerifyEnabled(!isAutoVerifyEnabled)}
                  className="flex items-center gap-2 bg-slate-900 border border-slate-800 hover:border-slate-700 rounded-xl px-3 py-1.5 cursor-pointer select-none transition-all shadow-inner"
                  title="Toggle automatic ticket verification upon crew dispatch"
                >
                  <span className="text-[9px] text-slate-400 uppercase font-mono">Auto-Verify</span>
                  <span className={`text-[10px] font-bold font-mono px-2 py-0.5 rounded border uppercase transition-colors ${
                    isAutoVerifyEnabled 
                      ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20' 
                      : 'bg-slate-850 text-slate-500 border-slate-800'
                  }`}>
                    {isAutoVerifyEnabled ? 'Active' : 'Disabled'}
                  </span>
                </div>
                <div className="h-8 w-px bg-slate-850"></div>
              </>
            )}

            <div className="text-right">
              <span className="text-[9px] text-slate-500 uppercase block">Grid Nodes Status</span>
              <span className="text-xs font-mono font-bold text-slate-200">
                {gridSystem === 'transmission'
                  ? `${nodes.length || 11} Monitor Nodes ${apiError ? 'Offline' : 'Online'}`
                  : '19 Radial Nodes Online'}
              </span>
            </div>
            <div className="h-8 w-px bg-slate-850"></div>
            <div className="text-right">
              <span className="text-[9px] text-slate-500 uppercase block">AI Diagnostic Stream</span>
              <span className="text-xs font-mono font-bold text-emerald-400 flex items-center gap-1">
                <Cpu className="w-3.5 h-3.5 animate-spin" /> Nominal Logs
              </span>
            </div>
          </div>

          {gridSystem === 'transmission' && activeFaultsCount > 0 && (
            <div className="bg-red-500/10 border border-red-500/30 rounded-xl px-3 py-1.5 flex items-center gap-2 animate-pulse">
              <ShieldAlert className="w-4 h-4 text-red-500" />
              <span className="text-xs font-bold text-red-400">{activeFaultsCount} Active Faults</span>
            </div>
          )}
        </div>
      </header>

      {/* MAIN CONTAINER LAYOUT */}
      {gridSystem === 'transmission' ? (
        <main className="flex-1 max-w-7xl w-full mx-auto p-4 md:p-6 grid grid-cols-1 lg:grid-cols-3 gap-6 relative z-10">
          {apiError && nodes.length === 0 && (
            <div className="lg:col-span-3 bg-amber-500/10 border border-amber-500/30 rounded-xl px-4 py-3 flex items-center gap-3">
              <ShieldAlert className="w-5 h-5 text-amber-400 shrink-0" />
              <div className="flex-1">
                <p className="text-xs font-bold text-amber-300">Grid data unavailable</p>
                <p className="text-[10px] text-slate-400">{apiError}</p>
              </div>
              <button
                onClick={() => { setIsLoading(true); fetchGridData(); }}
                className="text-[10px] bg-amber-600 hover:bg-amber-500 text-white font-bold px-3 py-1.5 rounded-lg cursor-pointer"
              >
                Retry
              </button>
            </div>
          )}

          <section className="lg:col-span-2 flex flex-col gap-6">
            <GridVisualizer
              nodes={nodes}
              links={links}
              selectedNode={selectedNode}
              selectedLink={selectedLink}
              isLoading={isLoading}
              apiError={apiError}
              lastUpdated={lastUpdated}
              onRetry={() => { setIsLoading(true); fetchGridData(); }}
              onSelectNode={(node) => {
                setSelectedNode(node);
                setSelectedLink(null);
              }}
              onSelectLink={(link) => {
                setSelectedLink(link);
                setSelectedNode(null);
              }}
            />
          </section>

          {/* RIGHT COLUMN: CONTROLS, TELEMETRY, & TICKETS */}
          <section className="flex flex-col gap-6">
            {/* Telemetry charts and metrics */}
            <div className="flex-1 min-h-[300px]">
              <TelemetryDashboard
                nodes={nodes}
                links={links}
                selectedNode={selectedNode}
                history={selectedNode ? (telemetryHistory[selectedNode.id] || []) : []}
              />
            </div>

            {/* Fault injection simulation console */}
            <div className="h-[260px]">
              <FaultSimulator
                selectedNode={selectedNode}
                selectedLink={selectedLink}
                onInject={handleInjectFault}
                onReset={handleResetSimulation}
              />
            </div>

            {/* Ticketing crew dispatches */}
            <div className="flex-1 min-h-[240px]">
              <TicketSystem
                tickets={tickets}
                onUpdateStatus={handleUpdateTicketStatus}
                autoVerifyingTicketId={autoVerifyingTicketId}
                verificationProgress={verificationProgress}
                verificationLogs={verificationLogs}
                onRunVerification={handleRunVerification}
                onOpenSummary={(ticket) => setSelectedTicketForSummary(ticket)}
              />
            </div>
          </section>
        </main>
      ) : (
        <RadialDashboard />
      )}

      {/* AI Incident Summary Modal */}
      {selectedTicketForSummary && (
        <AIIncidentSummaryModal
          ticket={selectedTicketForSummary}
          nodes={nodes}
          onClose={() => setSelectedTicketForSummary(null)}
        />
      )}

      {/* FOOTER */}
      <footer className="w-full border-t border-slate-900 bg-slate-950/65 py-4 px-6 text-center text-[10px] text-slate-500 font-mono mt-8">
        © 2026 AETHERIS Grid Systems - Advanced Distribution Management Systems (ADMS). All simulation parameters normalized.
      </footer>
    </div>
  );
}

export default App;
