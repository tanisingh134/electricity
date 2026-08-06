import React from 'react';
import type { Ticket } from '../types';
import { ClipboardList, Navigation, UserCheck, Wrench, ShieldCheck, Brain, Activity } from 'lucide-react';

interface TicketSystemProps {
  tickets: Ticket[];
  onUpdateStatus: (ticketId: string, status: 'dispatched' | 'resolved') => Promise<void>;
  autoVerifyingTicketId: string | null;
  verificationProgress: number;
  verificationLogs: string[];
  onRunVerification: (ticketId: string) => void;
  onOpenSummary: (ticket: Ticket) => void;
}

export const TicketSystem: React.FC<TicketSystemProps> = ({ 
  tickets, 
  onUpdateStatus,
  autoVerifyingTicketId,
  verificationProgress,
  verificationLogs,
  onRunVerification,
  onOpenSummary,
}) => {
  
  const getSeverityStyle = (severity: string) => {
    switch (severity) {
      case 'critical': return 'bg-rose-500/20 text-rose-400 border-rose-500/30';
      case 'high': return 'bg-amber-500/20 text-amber-400 border-amber-500/30';
      case 'medium': return 'bg-yellow-500/20 text-yellow-400 border-yellow-500/30';
      default: return 'bg-blue-500/20 text-blue-400 border-blue-500/30';
    }
  };

  const getStatusStyle = (status: string) => {
    switch (status) {
      case 'resolved': return 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20';
      case 'dispatched': return 'bg-amber-500/10 text-amber-400 border-amber-500/20';
      default: return 'bg-rose-500/10 text-rose-400 border-rose-500/20';
    }
  };

  return (
    <div className="glass-panel rounded-2xl p-6 flex flex-col h-full">
      <h3 className="text-lg font-bold text-white mb-4 flex items-center gap-2">
        <ClipboardList className="text-emerald-400 w-5 h-5" />
        Automated Work Order Tickets
      </h3>

      <div className="flex-1 overflow-y-auto max-h-[360px] pr-2 flex flex-col gap-3">
        {tickets.length > 0 ? (
          tickets.map((t) => {
            const isCurrentlyVerifying = autoVerifyingTicketId === t.id;
            
            return (
              <div 
                key={t.id} 
                className={`p-4 rounded-xl border transition-all duration-300 ${
                  t.status === 'resolved' 
                    ? 'bg-slate-900/25 border-slate-800/60 opacity-60' 
                    : 'bg-slate-900/60 border-slate-800 hover:border-slate-700'
                }`}
              >
                {/* Ticket Title & Status */}
                <div className="flex justify-between items-start gap-2 mb-2">
                  <span className="text-xs font-bold text-slate-200">{t.title}</span>
                  <div className="flex gap-1.5 shrink-0">
                    <span className={`text-[9px] px-2 py-0.5 rounded border uppercase font-bold ${getSeverityStyle(t.severity)}`}>
                      {t.severity}
                    </span>
                    <span className={`text-[9px] px-2 py-0.5 rounded border uppercase font-bold ${getStatusStyle(t.status)}`}>
                      {t.status}
                    </span>
                  </div>
                </div>

                <p className="text-[10px] text-slate-400 leading-relaxed mb-3">{t.description}</p>

                {/* Live Diagnostic Logs (When auto-verifying) */}
                {isCurrentlyVerifying && (
                  <div className="mb-3 bg-slate-950/90 border border-slate-800 rounded-xl p-3 font-mono text-[9px] text-emerald-400 shadow-inner">
                    <div className="flex justify-between items-center mb-1 text-[8px] font-bold text-slate-400">
                      <span>AUTO-VERIFYING GRID STATUS...</span>
                      <span>{verificationProgress}%</span>
                    </div>
                    <div className="w-full h-1 bg-slate-900 rounded-full overflow-hidden mb-2.5">
                      <div className="h-full bg-emerald-500 transition-all duration-300" style={{ width: `${verificationProgress}%` }}></div>
                    </div>
                    <div className="max-h-24 overflow-y-auto space-y-1 pr-1 font-mono text-[8px] opacity-90 select-none">
                      {verificationLogs.map((log, index) => (
                        <div key={index} className="leading-normal">&gt; {log}</div>
                      ))}
                      <div className="animate-pulse w-1 h-2 bg-emerald-400 inline-block"></div>
                    </div>
                  </div>
                )}

                {/* Action Buttons footer */}
                <div className="flex items-center justify-between mt-2 pt-2 border-t border-slate-800/80 gap-2">
                  <span className="text-[9px] text-slate-500 font-mono flex items-center gap-1 min-w-0 truncate">
                    <Navigation className="w-3 h-3 shrink-0" /> {t.location}
                  </span>

                  <div className="flex gap-1.5 shrink-0 items-center">
                    {/* AI Incident Summary - accessible for dispatched/resolved tickets, or open tickets */}
                    <button
                      onClick={() => onOpenSummary(t)}
                      className="bg-emerald-950 hover:bg-emerald-900 border border-emerald-500/30 text-emerald-400 font-bold text-[9px] px-2.5 py-1.5 rounded-lg transition-all flex items-center gap-1 cursor-pointer"
                      title="Generate AI Incident Summary"
                    >
                      <Brain className="w-3.5 h-3.5" /> AI Summary
                    </button>

                    {/* Dispatch Crew Button */}
                    {!isCurrentlyVerifying && t.status === 'open' && (
                      <button
                        onClick={() => onUpdateStatus(t.id, 'dispatched')}
                        className="bg-amber-600 hover:bg-amber-500 text-white font-bold text-[9px] px-2.5 py-1.5 rounded-lg transition-all flex items-center gap-1 cursor-pointer"
                      >
                        <Wrench className="w-3 h-3" /> Dispatch Crew
                      </button>
                    )}

                    {/* Verification Actions (When dispatched manually) */}
                    {!isCurrentlyVerifying && t.status === 'dispatched' && (
                      <div className="flex gap-1">
                        <button
                          onClick={() => onRunVerification(t.id)}
                          className="bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-[9px] px-2.5 py-1.5 rounded-lg transition-all flex items-center gap-1 cursor-pointer"
                          title="Run Diagnostics & Verify"
                        >
                          <Activity className="w-3 h-3" /> Verify
                        </button>
                        <button
                          onClick={() => onUpdateStatus(t.id, 'resolved')}
                          className="bg-slate-800 hover:bg-slate-700 text-slate-300 font-bold text-[9px] px-2.5 py-1.5 rounded-lg transition-all flex items-center gap-1 cursor-pointer"
                        >
                          <UserCheck className="w-3 h-3" /> Resolve
                        </button>
                      </div>
                    )}

                    {/* Resolved State indicator */}
                    {t.status === 'resolved' && (
                      <span className="text-[10px] text-emerald-400 font-bold flex items-center gap-1">
                        <ShieldCheck className="w-3.5 h-3.5" /> Handled
                      </span>
                    )}
                  </div>
                </div>
              </div>
            );
          })
        ) : (
          <div className="flex-1 flex flex-col items-center justify-center text-center py-12 border border-dashed border-slate-800 rounded-xl bg-slate-900/10">
            <ClipboardList className="w-10 h-10 text-slate-700 mb-2" />
            <p className="text-xs text-slate-400">No active dispatch orders.</p>
            <p className="text-[10px] text-slate-500 mt-1">Grid is nominal. Crews are on standby.</p>
          </div>
        )}
      </div>
    </div>
  );
};
