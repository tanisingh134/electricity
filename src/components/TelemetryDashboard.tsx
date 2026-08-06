import React from 'react';
import type { GridNode, GridLink, TelemetryReading } from '../types';
import { ResponsiveContainer, LineChart, Line, XAxis, YAxis, Tooltip, Legend } from 'recharts';
import { Activity, Thermometer, ShieldAlert, Cpu, Heart, CheckCircle } from 'lucide-react';

interface TelemetryDashboardProps {
  nodes: GridNode[];
  links: GridLink[];
  selectedNode: GridNode | null;
  history: TelemetryReading[];
}

export const TelemetryDashboard: React.FC<TelemetryDashboardProps> = ({
  nodes,
  links,
  selectedNode,
  history,
}) => {
  // Aggregate global stats if no node selected
  const activeFaultsCount = nodes.filter(n => n.status === 'fault').length + links.filter(l => l.status === 'fault').length;
  const trippedCount = nodes.filter(n => n.status === 'tripped').length;
  const totalLoad = nodes.reduce((sum, n) => sum + (n.status === 'nominal' ? n.current : 0), 0);
  const avgPowerFactor = nodes.length > 0
    ? nodes.reduce((sum, n) => sum + n.powerFactor, 0) / nodes.length
    : 0;

  const chartData = history
    .slice()
    .reverse()
    .map(r => ({
      time: new Date(r.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
      Voltage: parseFloat(r.voltage.toFixed(1)),
      Current: parseFloat(r.current.toFixed(1)),
      Temperature: parseFloat(r.temperature.toFixed(1)),
      anomalyScore: parseFloat((r.anomalyScore * 100).toFixed(0)),
    }));

  if (!selectedNode) {
    return (
      <div className="glass-panel rounded-2xl p-6 flex flex-col h-full">
        <h3 className="text-lg font-bold text-white mb-4 flex items-center gap-2">
          <Activity className="w-5 h-5 text-emerald-400" />
          Grid Control Center
        </h3>

        {/* Global Grid Statistics Grid */}
        <div className="grid grid-cols-2 gap-4 mb-6">
          <div className="bg-slate-900/60 p-4 rounded-xl border border-slate-800">
            <span className="text-xs text-slate-400 block mb-1">Total System Draw</span>
            <span className="text-2xl font-mono font-bold text-emerald-400">{totalLoad.toFixed(1)} A</span>
          </div>
          <div className="bg-slate-900/60 p-4 rounded-xl border border-slate-800">
            <span className="text-xs text-slate-400 block mb-1">Avg Power Factor</span>
            <span className="text-2xl font-mono font-bold text-sky-400">{(avgPowerFactor * 100).toFixed(1)}%</span>
          </div>
          <div className="bg-slate-900/60 p-4 rounded-xl border border-slate-800">
            <span className="text-xs text-slate-400 block mb-1">Active Grid Faults</span>
            <span className={`text-2xl font-mono font-bold ${activeFaultsCount > 0 ? 'text-red-500 animate-pulse' : 'text-slate-300'}`}>
              {activeFaultsCount}
            </span>
          </div>
          <div className="bg-slate-900/60 p-4 rounded-xl border border-slate-800">
            <span className="text-xs text-slate-400 block mb-1">Tripped Breakers</span>
            <span className={`text-2xl font-mono font-bold ${trippedCount > 0 ? 'text-amber-500' : 'text-slate-300'}`}>
              {trippedCount}
            </span>
          </div>
        </div>

        {/* AI Health Summary */}
        <div className="flex-1 bg-slate-950/60 border border-slate-800/80 rounded-xl p-4 flex flex-col justify-center items-center text-center">
          {activeFaultsCount > 0 ? (
            <>
              <ShieldAlert className="w-12 h-12 text-red-500 mb-3 animate-bounce" />
              <h4 className="text-sm font-bold text-white mb-1">AI Diagnostic Warning</h4>
              <p className="text-xs text-slate-400 max-w-[280px]">
                Localized anomalies detected in the network telemetry stream. Select red highlighted nodes on the map to review localization diagnostics.
              </p>
            </>
          ) : (
            <>
              <CheckCircle className="w-12 h-12 text-emerald-400 mb-3" />
              <h4 className="text-sm font-bold text-white mb-1">System Health Nominal</h4>
              <p className="text-xs text-slate-400 max-w-[280px]">
                AI-powered grid diagnostic models reporting 100% telemetry correlation. No faults detected.
              </p>
            </>
          )}
        </div>
      </div>
    );
  }

  // Node Selected Detail Mode
  const getStatusBadge = (status: string) => {
    switch (status) {
      case 'fault': return 'bg-red-500/20 text-red-400 border-red-500/30';
      case 'tripped': return 'bg-gray-500/20 text-gray-400 border-gray-500/30';
      default: return 'bg-emerald-500/20 text-emerald-400 border-emerald-500/30';
    }
  };

  const isAnomalous = selectedNode.status === 'fault';

  return (
    <div className="glass-panel rounded-2xl p-6 flex flex-col h-full">
      {/* Node Info Header */}
      <div className="flex justify-between items-start mb-4">
        <div>
          <span className="text-[10px] bg-slate-800 text-slate-300 font-semibold px-2 py-0.5 rounded-full uppercase tracking-wider mb-1 inline-block">
            {selectedNode.type} Node
          </span>
          <h3 className="text-lg font-bold text-white leading-snug">{selectedNode.name}</h3>
          <span className="text-xs text-slate-400 font-mono">ID: {selectedNode.id}</span>
        </div>
        <span className={`text-xs px-2.5 py-1 rounded-full font-bold border ${getStatusBadge(selectedNode.status)}`}>
          {selectedNode.status.toUpperCase()}
        </span>
      </div>

      {/* Grid of Micro-readings */}
      <div className="grid grid-cols-3 gap-2 mb-4">
        <div className="bg-slate-900/60 p-2.5 rounded-xl border border-slate-800 text-center">
          <span className="text-[10px] text-slate-500 uppercase block">Voltage</span>
          <span className="text-sm font-mono font-bold text-slate-200">{selectedNode.voltage.toFixed(1)}V</span>
        </div>
        <div className="bg-slate-900/60 p-2.5 rounded-xl border border-slate-800 text-center">
          <span className="text-[10px] text-slate-500 uppercase block">Current</span>
          <span className="text-sm font-mono font-bold text-slate-200">{selectedNode.current.toFixed(1)}A</span>
        </div>
        <div className="bg-slate-900/60 p-2.5 rounded-xl border border-slate-800 text-center">
          <span className="text-[10px] text-slate-500 uppercase block">Power Factor</span>
          <span className="text-sm font-mono font-bold text-slate-200">{(selectedNode.powerFactor * 100).toFixed(0)}%</span>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-2 mb-6">
        <div className="bg-slate-900/60 p-2.5 rounded-xl border border-slate-800 flex items-center justify-center gap-2">
          <Thermometer className={`w-4 h-4 ${selectedNode.temperature > 80 ? 'text-red-500 animate-pulse' : 'text-slate-400'}`} />
          <div className="text-left">
            <span className="text-[10px] text-slate-500 block">Temperature</span>
            <span className="text-xs font-mono font-bold text-slate-200">{selectedNode.temperature.toFixed(1)} °C</span>
          </div>
        </div>
        <div className="bg-slate-900/60 p-2.5 rounded-xl border border-slate-800 flex items-center justify-center gap-2">
          <Cpu className="w-4 h-4 text-sky-400" />
          <div className="text-left">
            <span className="text-[10px] text-slate-500 block">Frequency</span>
            <span className="text-xs font-mono font-bold text-slate-200">{selectedNode.frequency.toFixed(2)} Hz</span>
          </div>
        </div>
      </div>

      {/* Real-time Graph Visual */}
      <div className="flex-1 min-h-[160px] bg-slate-950/60 border border-slate-800 rounded-xl p-3 flex flex-col justify-between">
        <span className="text-xs font-bold text-slate-400 mb-2 flex items-center gap-1.5">
          <Heart className="w-3.5 h-3.5 text-emerald-400" /> Telemetry Stream (Live)
        </span>
        
        {chartData.length > 0 ? (
          <div className="w-full h-[150px] text-[10px]">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={chartData}>
                <XAxis dataKey="time" stroke="#475569" tickLine={false} />
                <YAxis stroke="#475569" tickLine={false} domain={['auto', 'auto']} />
                <Tooltip 
                  contentStyle={{ backgroundColor: '#0f172a', border: '1px solid #334155', borderRadius: '8px' }}
                  labelStyle={{ color: '#94a3b8' }}
                />
                <Legend iconType="circle" />
                <Line type="monotone" dataKey="Voltage" stroke="#38bdf8" strokeWidth={1.5} dot={false} />
                <Line type="monotone" dataKey="Current" stroke="#34d399" strokeWidth={1.5} dot={false} />
                {isAnomalous && (
                  <Line type="monotone" dataKey="anomalyScore" name="Anomaly %" stroke="#f43f5e" strokeWidth={2} dot={false} strokeDasharray="3 3" />
                )}
              </LineChart>
            </ResponsiveContainer>
          </div>
        ) : (
          <div className="flex-1 flex items-center justify-center">
            <span className="text-xs text-slate-600 font-mono">Initializing Telemetry Stream...</span>
          </div>
        )}
      </div>
    </div>
  );
};
