import React, { useState, useEffect } from 'react';
import type { Ticket, GridNode } from '../types';
import { X, Brain, AlertTriangle, Users, Clock, ShieldCheck, Sparkles, Activity, FileText } from 'lucide-react';

interface AIIncidentSummaryModalProps {
  ticket: Ticket;
  nodes: GridNode[];
  onClose: () => void;
}

export const AIIncidentSummaryModal: React.FC<AIIncidentSummaryModalProps> = ({
  ticket,
  nodes,
  onClose,
}) => {
  const [isGenerating, setIsGenerating] = useState(true);
  const [generationLogs, setGenerationLogs] = useState<string[]>([]);
  const [progress, setProgress] = useState(0);

  // Find the associated node telemetry
  const associatedNode = nodes.find(n => n.id === ticket.nodeId);

  // Generate dynamic parameters based on ticket and node details
  const getSummaryContent = () => {
    const assetName = associatedNode?.name || ticket.location;
    const severity = ticket.severity.toUpperCase();
    const isWindingIssue = ticket.title.toLowerCase().includes('overheat') || ticket.description.toLowerCase().includes('temperature');
    const isShortCircuit = ticket.title.toLowerCase().includes('short circuit') || ticket.description.toLowerCase().includes('short_circuit');
    const isOpenCircuit = ticket.title.toLowerCase().includes('open circuit') || ticket.description.toLowerCase().includes('open_circuit');
    const isPhaseIssue = ticket.title.toLowerCase().includes('phase') || ticket.description.toLowerCase().includes('imbalance');

    let physicsSummary = '';
    let impactText = '';
    let recoveryPlan = [];

    if (isWindingIssue) {
      physicsSummary = `Winding temperatures exceeded critical thermal limits (peaking at ${associatedNode?.temperature.toFixed(1) || '98'}°C). Winding resistance has degraded due to current loads reaching ${(associatedNode?.current || 150).toFixed(0)}A. Thermal signatures show imminent winding insulation breakdown.`;
      impactText = `High thermal footprint restricts capacity. Downstream consumer grid nodes experiencing voltage sags. Approximately 12,000 commercial and residential customers at risk of cascading blackout.`;
      recoveryPlan = [
        'Initiate auxiliary active cooling systems on the transformer housing.',
        'Shed secondary loads on downstream links L_TR1_C1/C2 to reduce thermal stress.',
        'Measure winding resistance and oil insulation breakdown voltage.',
        'Run telemetry auto-verification sweep before returning to standard load.'
      ];
    } else if (isShortCircuit) {
      physicsSummary = `Telemetry indicates a massive Phase-to-Ground current spike of ${(associatedNode?.current || 450).toFixed(0)}A (approx 6.5x nominal load) coinciding with a near-total voltage collapse to ${(associatedNode?.voltage || 12).toFixed(1)}V. Wavelength signature matches a low-impedance short circuit.`;
      impactText = `Primary safety relays tripped. Complete power cut to Connaught Place and surrounding business districts. Estimated customer impact: 45,000 consumers blacked out, including critical infrastructure.`;
      recoveryPlan = [
        'Confirm isolation of faulted line segment by verifying breaker feedback.',
        'Inspect physical terminal bushings and busbar connectors for arc damage.',
        'Deploy crew to replace shorted cable segment and test grounding lines.',
        'Execute closed-loop auto-verification sequence to safely re-energize.'
      ];
    } else if (isOpenCircuit) {
      physicsSummary = `Recorded zero voltage (0.0V) and zero current (0.0A) feedback. Phase angle measurements confirm an open-circuit state, indicating a physical cable snap or primary connector failure.`;
      impactText = `Loss of line continuity resulted in immediate downstream isolation. Total blackout of consumer nodes. Estimated customer impact: 8,500 residential households.`;
      recoveryPlan = [
        'Pinpoint cable break coordinates using geospatial radar distance estimation.',
        'Dispatch crew equipped with aerial utility platform and line tensioning gear.',
        'Splicing/repair of physical phase conductor lines.',
        'Verify line tension, insulation resistance, and perform system telemetry ping.'
      ];
    } else if (isPhaseIssue) {
      physicsSummary = `Power factor degraded to ${(associatedNode?.powerFactor || 0.65).toFixed(2)}, indicating significant reactive power load. Feedback from neutral lines indicates critical imbalance (current load imbalance >35%).`;
      impactText = `Generates excessive heat in neutral lines, threatening terminal lifespan and efficiency. Mild power quality disturbances reported by commercial consumers.`;
      recoveryPlan = [
        'Analyze phase current distribution logs on Delhi Central Substation.',
        'Manually re-route consumer feeds to re-balance active power loading.',
        'Verify power factor correction capacitor banks are operational.',
        'Re-measure phase voltages and verify power factor return to >0.90.'
      ];
    } else {
      physicsSummary = `Telemetry indicates abnormal fluctuations of ${((associatedNode?.voltage || 230) / 230 * 10 - 10).toFixed(1)}% outside nominal utility bounds. Anomaly score peaked at 78%.`;
      impactText = `Voltage instability affects sensitive industrial machinery. No active blackout, but high warning threshold.`;
      recoveryPlan = [
        'Log line harmonics and check tap-changer positions.',
        'Isolate line transient suppressors.',
        'Verify voltage levels under shifting peak loads.'
      ];
    }

    return {
      id: ticket.id.replace('TCK_', 'INC-'),
      severity,
      assetName,
      type: associatedNode?.type || 'Grid Asset',
      lat: associatedNode?.latitude || 28.6139,
      lng: associatedNode?.longitude || 77.2090,
      detectedAt: new Date(ticket.createdAt).toLocaleString(),
      physicsSummary,
      impactText,
      recoveryPlan,
    };
  };

  const info = getSummaryContent();

  useEffect(() => {
    // Phase 1: Simulate AI Reasoning & Logs
    const logSteps = [
      'Initializing Neural Diagnostic Model (Aetheris AI)...',
      'Ingesting telemetry history stream for node: ' + ticket.nodeId + '...',
      'Running anomaly signature cross-correlation search...',
      'Diagnostic complete. Classification: ' + ticket.title.split(':')[1]?.trim() + '.',
      'Calculating spatial grid impact & consumer metrics...',
      'Synthesizing root cause and mitigation steps...'
    ];

    let currentLogIdx = 0;
    const logInterval = setInterval(() => {
      if (currentLogIdx < logSteps.length) {
        setGenerationLogs(prev => [...prev, `[AI-LOG] ${logSteps[currentLogIdx]}`]);
        setProgress(Math.round(((currentLogIdx + 1) / logSteps.length) * 100));
        currentLogIdx++;
      } else {
        clearInterval(logInterval);
        setIsGenerating(false);
      }
    }, 400); // Quick generation phase (~2.4s)

    return () => clearInterval(logInterval);
  }, [ticket]);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#030712]/80 backdrop-blur-sm animate-fade-in">
      <div className="relative w-full max-w-2xl bg-slate-950/90 border border-slate-800 rounded-2xl shadow-2xl overflow-hidden glass-panel max-h-[90vh] flex flex-col">
        {/* Glow accent */}
        <div className="absolute top-0 left-1/2 -translate-x-1/2 w-[350px] h-[150px] bg-emerald-500/10 rounded-full blur-[80px] pointer-events-none"></div>

        {/* Modal Header */}
        <div className="relative px-6 py-4 border-b border-slate-800/80 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="p-1.5 bg-emerald-500/10 border border-emerald-500/30 rounded-lg text-emerald-400">
              <Brain className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-md font-bold text-white flex items-center gap-2">
                AI Incident Diagnostics
                <span className="text-[10px] bg-emerald-500/20 text-emerald-400 font-mono px-2 py-0.5 rounded border border-emerald-500/30 uppercase font-bold">
                  Resolved by AI
                </span>
              </h2>
              <p className="text-[10px] text-slate-400">Incident Code: {info.id} | Asset: {info.assetName}</p>
            </div>
          </div>
          <button 
            onClick={onClose}
            className="p-1 text-slate-400 hover:text-white bg-slate-900 border border-slate-800 hover:border-slate-700 rounded-lg transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Modal Body */}
        <div className="flex-1 overflow-y-auto p-6 relative">
          {isGenerating ? (
            /* AI GENERATION SCREEN */
            <div className="flex flex-col justify-center items-center py-12 text-center h-[350px]">
              <div className="relative mb-6">
                <div className="w-16 h-16 rounded-full border-4 border-emerald-500/20 border-t-emerald-400 animate-spin"></div>
                <Brain className="w-6 h-6 text-emerald-400 absolute inset-0 m-auto animate-pulse" />
              </div>
              <h3 className="text-sm font-bold text-white mb-2 flex items-center gap-1.5 justify-center">
                <Sparkles className="w-4 h-4 text-emerald-400 animate-bounce" /> Synthesizing AI Report...
              </h3>
              
              {/* Progress bar */}
              <div className="w-64 h-1.5 bg-slate-900 rounded-full overflow-hidden mb-6 border border-slate-800">
                <div className="h-full bg-emerald-500 transition-all duration-300" style={{ width: `${progress}%` }}></div>
              </div>

              {/* Console log window */}
              <div className="w-full max-w-md bg-slate-950/80 border border-slate-900 rounded-lg p-3 text-left font-mono text-[10px] text-emerald-500/80 h-32 overflow-y-auto shadow-inner">
                {generationLogs.map((log, i) => (
                  <div key={i} className="mb-1 leading-normal select-none">
                    <span className="text-slate-600">&gt;</span> {log}
                  </div>
                ))}
                <div className="animate-pulse w-1.5 h-3 bg-emerald-400 inline-block ml-1"></div>
              </div>
            </div>
          ) : (
            /* COMPLETED REPORT SCREEN */
            <div className="space-y-6 text-left">
              
              {/* Severity & Timeline Banner */}
              <div className="grid grid-cols-2 gap-4">
                <div className="bg-slate-900/60 border border-slate-800 rounded-xl p-3.5 flex items-center gap-3">
                  <AlertTriangle className={`w-8 h-8 ${info.severity === 'CRITICAL' ? 'text-rose-500' : 'text-amber-500'}`} />
                  <div>
                    <span className="text-[9px] text-slate-500 uppercase block">Severity Rating</span>
                    <span className="text-xs font-mono font-bold text-slate-200">{info.severity}</span>
                  </div>
                </div>
                
                <div className="bg-slate-900/60 border border-slate-800 rounded-xl p-3.5 flex items-center gap-3">
                  <Clock className="w-8 h-8 text-sky-400" />
                  <div>
                    <span className="text-[9px] text-slate-500 uppercase block">Alert Detected At</span>
                    <span className="text-xs font-mono font-bold text-slate-200">{info.detectedAt}</span>
                  </div>
                </div>
              </div>

              {/* SECTION: ROOT CAUSE ANALYSIS */}
              <div>
                <h4 className="text-xs font-bold text-slate-300 uppercase tracking-wider mb-2 flex items-center gap-1.5">
                  <Activity className="w-4 h-4 text-emerald-400" /> Wavelength & Physical Diagnostics
                </h4>
                <div className="bg-slate-900/40 border border-slate-800 rounded-xl p-4">
                  <p className="text-[11px] text-slate-300 leading-relaxed font-sans">
                    {info.physicsSummary}
                  </p>
                </div>
              </div>

              {/* SECTION: GRID IMPACT */}
              <div>
                <h4 className="text-xs font-bold text-slate-300 uppercase tracking-wider mb-2 flex items-center gap-1.5">
                  <Users className="w-4 h-4 text-sky-400" /> Customer Outage & Load Impact
                </h4>
                <div className="bg-slate-900/40 border border-slate-800 rounded-xl p-4">
                  <p className="text-[11px] text-slate-300 leading-relaxed">
                    {info.impactText}
                  </p>
                  <div className="flex gap-4 mt-3 pt-3 border-t border-slate-800/60 text-[10px] text-slate-400 font-mono">
                    <span>Lat: {info.lat.toFixed(4)}</span>
                    <span>Lng: {info.lng.toFixed(4)}</span>
                    <span>System Impact: {info.severity === 'CRITICAL' ? 'SEVERE' : 'MODERATE'}</span>
                  </div>
                </div>
              </div>

              {/* SECTION: REMEDIAL PLAN */}
              <div>
                <h4 className="text-xs font-bold text-slate-300 uppercase tracking-wider mb-2 flex items-center gap-1.5">
                  <FileText className="w-4 h-4 text-amber-400" /> AI-Recommended Restoration Sequence
                </h4>
                <div className="bg-slate-900/40 border border-slate-800 rounded-xl p-4 space-y-2.5">
                  {info.recoveryPlan.map((step, idx) => (
                    <div key={idx} className="flex gap-2.5 items-start text-[10px] text-slate-300">
                      <span className="w-5 h-5 rounded-full bg-emerald-500/10 border border-emerald-500/30 text-emerald-400 flex items-center justify-center shrink-0 font-mono font-bold text-[9px]">
                        {idx + 1}
                      </span>
                      <p className="leading-normal pt-0.5">{step}</p>
                    </div>
                  ))}
                </div>
              </div>

              {/* INCIDENT STATUS & TIMELINE */}
              <div className="p-4 bg-emerald-500/5 border border-emerald-500/20 rounded-xl flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <ShieldCheck className="w-5 h-5 text-emerald-400" />
                  <div>
                    <h5 className="text-[11px] font-bold text-emerald-400">Restoration Verified</h5>
                    <p className="text-[9px] text-slate-400">All diagnostic pings returning within nominal tolerances.</p>
                  </div>
                </div>
                <span className="text-[9px] font-mono bg-emerald-950/80 text-emerald-400 px-2 py-1 rounded border border-emerald-500/30 font-bold">
                  STATUS: CLOSED
                </span>
              </div>

            </div>
          )}
        </div>

        {/* Modal Footer */}
        {!isGenerating && (
          <div className="px-6 py-4 border-t border-slate-800/80 bg-slate-950 flex justify-end">
            <button
              onClick={onClose}
              className="bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs px-5 py-2.5 rounded-xl transition-all shadow-lg hover:shadow-emerald-500/10"
            >
              Acknowledge & Close Report
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
