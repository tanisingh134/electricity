import React, { useState } from 'react';
import type { GridNode, GridLink } from '../types';
import { AlertOctagon, HelpCircle, RefreshCw, ZapOff } from 'lucide-react';

interface FaultSimulatorProps {
  selectedNode: GridNode | null;
  selectedLink: GridLink | null;
  onInject: (targetId: string, faultType: string) => Promise<void>;
  onReset: () => Promise<void>;
}

export const FaultSimulator: React.FC<FaultSimulatorProps> = ({
  selectedNode,
  selectedLink,
  onInject,
  onReset,
}) => {
  const [selectedFault, setSelectedFault] = useState<string>('');
  const [loading, setLoading] = useState<boolean>(false);

  const getAvailableFaults = () => {
    if (selectedNode) {
      if (selectedNode.type === 'transformer') {
        return [
          { value: 'transformer_overheat', label: 'Transformer Overheating (Thermal Runaway)' },
          { value: 'short_circuit', label: 'Grid Node Short Circuit (Phase-to-Ground)' },
          { value: 'phase_imbalance', label: 'Phase Loading Imbalance' }
        ];
      }
      if (selectedNode.type === 'consumer') {
        return [
          { value: 'short_circuit', label: 'Consumer Short Circuit' },
          { value: 'phase_imbalance', label: 'Phase Loading Imbalance' }
        ];
      }
      return [
        { value: 'short_circuit', label: 'Substation Busbar Short Circuit' }
      ];
    }

    if (selectedLink) {
      return [
        { value: 'short_circuit', label: 'Transmission Line Short Circuit' },
        { value: 'open_circuit', label: 'Broken Transmission Line (Open Circuit)' }
      ];
    }

    return [];
  };

  const getFaultDescription = (type: string) => {
    switch (type) {
      case 'transformer_overheat':
        return 'Increases core temperature to >95°C. Causes oil degradation, insulation breakdown, and voltage sag on downstream links.';
      case 'short_circuit':
        return 'Causes instantaneous voltage collapse to near-zero and spikes drawing currents up to 600%. Upstream protective breakers will trip.';
      case 'open_circuit':
        return 'Physical severing of line. Immediate zero current and zero voltage delivery downstream. Complete customer blackout.';
      case 'phase_imbalance':
        return 'Forces unequal phase loading. Induces severe power factor drops (<0.70) and neutral line heating.';
      default:
        return 'Inject an electrical fault anomaly to test the real-time AI classification models and automated dispatching engine.';
    }
  };

  const handleInject = async () => {
    const targetId = selectedNode?.id || selectedLink?.id;
    if (!targetId || !selectedFault) return;

    setLoading(true);
    try {
      await onInject(targetId, selectedFault);
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  };

  const handleReset = async () => {
    setLoading(true);
    try {
      await onReset();
      setSelectedFault('');
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  };

  const faults = getAvailableFaults();
  const targetName = selectedNode ? selectedNode.name : (selectedLink ? `Transmission Line (${selectedLink.id})` : null);

  return (
    <div className="glass-panel rounded-2xl p-6 flex flex-col h-full justify-between">
      <div>
        <h3 className="text-lg font-bold text-white mb-4 flex items-center gap-2">
          <AlertOctagon className="text-rose-500 w-5 h-5" />
          Grid Fault Simulator Console
        </h3>

        {targetName ? (
          <div className="bg-slate-900/60 p-4 rounded-xl border border-slate-800 mb-4">
            <span className="text-[10px] text-slate-500 block">Selected Target</span>
            <span className="text-sm font-semibold text-slate-200">{targetName}</span>

            {/* Select Fault Dropdown */}
            <label className="text-xs text-slate-400 mt-4 block mb-1">Select Fault Signature</label>
            <select
              value={selectedFault}
              onChange={(e) => setSelectedFault(e.target.value)}
              className="w-full bg-slate-950 border border-slate-800 text-slate-300 text-xs rounded-lg p-2.5 outline-none focus:border-rose-500/50 transition-colors"
            >
              <option value="">-- Choose Failure Vector --</option>
              {faults.map(f => (
                <option key={f.value} value={f.value}>{f.label}</option>
              ))}
            </select>

            {/* Explanation box */}
            <div className="mt-4 p-3 bg-slate-950/80 border border-slate-900 rounded-lg flex gap-2.5">
              <HelpCircle className="w-4 h-4 text-slate-500 shrink-0 mt-0.5" />
              <p className="text-[10px] text-slate-400 leading-relaxed">
                {selectedFault ? getFaultDescription(selectedFault) : 'Select a fault type to view its physics signature and grid impact.'}
              </p>
            </div>
          </div>
        ) : (
          <div className="bg-slate-900/40 border border-dashed border-slate-800/80 p-6 rounded-xl text-center flex flex-col items-center justify-center min-h-[140px] mb-4">
            <ZapOff className="w-8 h-8 text-slate-600 mb-2" />
            <p className="text-xs text-slate-400">
              Click a grid node or transmission line on the visualizer map to arm the simulator injection system.
            </p>
          </div>
        )}
      </div>

      <div className="flex gap-2">
        <button
          onClick={handleInject}
          disabled={!selectedFault || loading}
          className="flex-1 bg-rose-600 hover:bg-rose-500 disabled:bg-rose-950 disabled:text-rose-800 font-bold text-xs text-white py-3 px-4 rounded-xl transition-all shadow-lg hover:shadow-rose-500/10 flex items-center justify-center gap-1.5"
        >
          {loading ? 'Injecting...' : 'Inject Fault Vector'}
        </button>
        <button
          onClick={handleReset}
          disabled={loading}
          className="bg-slate-800 hover:bg-slate-700 text-slate-300 py-3 px-4 rounded-xl transition-all flex items-center justify-center"
          title="Reset Grid to Nominal"
        >
          <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
        </button>
      </div>
    </div>
  );
};
