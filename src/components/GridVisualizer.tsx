import React, { useState, useMemo } from 'react';
import type { GridNode, GridLink } from '../types';
import { Zap, Home, Radio, HelpCircle, Activity, Network, Globe, Loader2, WifiOff, MousePointerClick, RefreshCw } from 'lucide-react';

interface GridVisualizerProps {
  nodes: GridNode[];
  links: GridLink[];
  selectedNode: GridNode | null;
  selectedLink: GridLink | null;
  isLoading?: boolean;
  apiError?: string | null;
  lastUpdated?: Date | null;
  onSelectNode: (node: GridNode | null) => void;
  onSelectLink: (link: GridLink | null) => void;
  onRetry?: () => void;
}

export const NODE_POSITIONS: Record<string, { x: number; y: number }> = {
  SUB_1: { x: 400, y: 50 },
  TR_1: { x: 200, y: 180 },
  TR_2: { x: 400, y: 180 },
  TR_3: { x: 600, y: 180 },
  C_1: { x: 100, y: 380 },
  C_2: { x: 250, y: 380 },
  C_3: { x: 340, y: 400 },
  C_4: { x: 460, y: 400 },
  C_5: { x: 500, y: 300 },
  C_6: { x: 620, y: 380 },
  C_7: { x: 720, y: 380 },
};

export const mapGeoToPos = (latitude: number, longitude: number) => {
  const paddingX = 90;
  const paddingY = 80;
  const svgW = 800;
  const svgH = 480;
  const latMin = 28.5950;
  const latMax = 28.6250;
  const lngMin = 77.1950;
  const lngMax = 77.2280;
  const pctX = (longitude - lngMin) / (lngMax - lngMin);
  const x = paddingX + pctX * (svgW - 2 * paddingX);
  const pctY = (latitude - latMin) / (latMax - latMin);
  const y = svgH - paddingY - pctY * (svgH - 2 * paddingY);
  return { x, y };
};

export const GridVisualizer: React.FC<GridVisualizerProps> = ({
  nodes,
  links,
  selectedNode,
  selectedLink,
  isLoading = false,
  apiError = null,
  lastUpdated = null,
  onSelectNode,
  onSelectLink,
  onRetry,
}) => {
  const [viewMode, setViewMode] = useState<'schematic' | 'geospatial'>('schematic');
  const [hoveredNodeId, setHoveredNodeId] = useState<string | null>(null);
  const [hoveredLinkId, setHoveredLinkId] = useState<string | null>(null);

  const stats = useMemo(() => {
    const nominal = nodes.filter(n => n.status === 'nominal').length;
    const faults = nodes.filter(n => n.status === 'fault').length + links.filter(l => l.status === 'fault').length;
    const tripped = nodes.filter(n => n.status === 'tripped').length;
    const totalLoad = nodes.reduce((sum, n) => sum + (n.status === 'nominal' ? n.current : 0), 0);
    return { nominal, faults, tripped, totalLoad, nodeCount: nodes.length };
  }, [nodes, links]);

  const getPositions = (nodeId: string) => {
    if (viewMode === 'schematic') return NODE_POSITIONS[nodeId];
    const node = nodes.find(n => n.id === nodeId);
    if (!node) return null;
    return mapGeoToPos(node.latitude, node.longitude);
  };

  const getNodeIcon = (type: string, className: string) => {
    switch (type) {
      case 'substation': return <Zap className={className} />;
      case 'transformer': return <Radio className={className} />;
      case 'consumer': return <Home className={className} />;
      default: return <HelpCircle className={className} />;
    }
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'fault': return 'stroke-red-500';
      case 'tripped': return 'stroke-gray-600';
      default: return 'stroke-emerald-500';
    }
  };

  const hoveredNode = nodes.find(n => n.id === hoveredNodeId);
  const hoveredLink = links.find(l => l.id === hoveredLinkId);
  const isEmpty = !isLoading && nodes.length === 0;

  return (
    <div className="relative glass-panel rounded-2xl p-6 overflow-hidden flex flex-col min-h-[520px] select-none">
      {/* Header */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 mb-3">
        <div className="flex items-center gap-2">
          <Activity className="w-5 h-5 text-emerald-400 animate-pulse" />
          <div>
            <h2 className="text-lg font-bold text-white tracking-wide">Live Grid Visualizer</h2>
            {lastUpdated && !isEmpty && (
              <span className="text-[9px] text-slate-500 font-mono">
                Last sync: {lastUpdated.toLocaleTimeString()}
              </span>
            )}
          </div>
        </div>

        <div className="flex items-center gap-1.5 bg-slate-900/80 border border-slate-800 p-1 rounded-xl shadow-inner shrink-0">
          <button
            onClick={() => setViewMode('schematic')}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all flex items-center gap-1.5 cursor-pointer ${
              viewMode === 'schematic' ? 'bg-emerald-600 text-white shadow-md' : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <Network className="w-3.5 h-3.5" /> Schematic
          </button>
          <button
            onClick={() => setViewMode('geospatial')}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all flex items-center gap-1.5 cursor-pointer ${
              viewMode === 'geospatial' ? 'bg-emerald-600 text-white shadow-md' : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <Globe className="w-3.5 h-3.5" /> Geospatial Map
          </button>
        </div>
      </div>

      {/* Live stats bar */}
      {!isEmpty && !isLoading && (
        <div className="grid grid-cols-4 gap-2 mb-3">
          <div className="bg-slate-900/50 border border-slate-800 rounded-lg px-3 py-2 text-center">
            <span className="text-[8px] text-slate-500 uppercase block">Nodes</span>
            <span className="text-sm font-bold font-mono text-slate-200">{stats.nodeCount}</span>
          </div>
          <div className="bg-emerald-950/30 border border-emerald-500/20 rounded-lg px-3 py-2 text-center">
            <span className="text-[8px] text-emerald-600 uppercase block">Live</span>
            <span className="text-sm font-bold font-mono text-emerald-400">{stats.nominal}</span>
          </div>
          <div className={`border rounded-lg px-3 py-2 text-center ${stats.faults > 0 ? 'bg-red-950/30 border-red-500/30 animate-pulse' : 'bg-slate-900/50 border-slate-800'}`}>
            <span className="text-[8px] text-slate-500 uppercase block">Faults</span>
            <span className={`text-sm font-bold font-mono ${stats.faults > 0 ? 'text-red-400' : 'text-slate-400'}`}>{stats.faults}</span>
          </div>
          <div className="bg-sky-950/30 border border-sky-500/20 rounded-lg px-3 py-2 text-center">
            <span className="text-[8px] text-sky-600 uppercase block">Load</span>
            <span className="text-sm font-bold font-mono text-sky-400">{stats.totalLoad.toFixed(0)}A</span>
          </div>
        </div>
      )}

      {/* Legend */}
      <div className="flex gap-4 text-xs mb-3">
        <span className="flex items-center gap-1"><span className="w-2.5 h-2.5 rounded-full bg-emerald-500"></span> Nominal</span>
        <span className="flex items-center gap-1"><span className="w-2.5 h-2.5 rounded-full bg-red-500 animate-ping"></span> Fault</span>
        <span className="flex items-center gap-1"><span className="w-2.5 h-2.5 rounded-full bg-gray-500"></span> Tripped</span>
        <span className="flex items-center gap-1 text-slate-500 ml-auto"><MousePointerClick className="w-3 h-3" /> Click nodes or lines to inspect</span>
      </div>

      {/* Canvas area */}
      <div className="flex-1 bg-slate-950/80 rounded-xl relative border border-slate-800 flex items-center justify-center p-2 min-h-[400px]">
        {/* Loading overlay */}
        {isLoading && (
          <div className="absolute inset-0 z-20 flex flex-col items-center justify-center bg-slate-950/90 rounded-xl">
            <Loader2 className="w-10 h-10 text-emerald-400 animate-spin mb-3" />
            <p className="text-sm text-slate-300 font-medium">Connecting to grid telemetry...</p>
            <p className="text-[10px] text-slate-500 mt-1">Fetching live node topology from backend</p>
          </div>
        )}

        {/* Empty / error state */}
        {isEmpty && !isLoading && (
          <div className="absolute inset-0 z-20 flex flex-col items-center justify-center bg-slate-950/95 rounded-xl p-8 text-center">
            <WifiOff className="w-12 h-12 text-amber-500 mb-4" />
            <h3 className="text-lg font-bold text-white mb-2">
              {apiError ? 'Backend Connection Failed' : 'No Grid Data Available'}
            </h3>
            <p className="text-xs text-slate-400 max-w-sm mb-4 leading-relaxed">
              {apiError
                ? apiError
                : 'The transmission grid returned empty data. Make sure the backend server is running on port 5000.'}
            </p>
            {onRetry && (
              <button
                onClick={onRetry}
                className="bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs px-5 py-2.5 rounded-xl transition-all flex items-center gap-2 cursor-pointer"
              >
                <RefreshCw className="w-4 h-4" /> Retry Connection
              </button>
            )}
            <p className="text-[9px] text-slate-600 font-mono mt-4">cd backend && npm run dev</p>
          </div>
        )}

        <svg
          viewBox="0 0 800 480"
          className="w-full h-full max-h-[440px] text-slate-400"
          onClick={() => { onSelectNode(null); onSelectLink(null); }}
        >
          <defs>
            <linearGradient id="glowGrad" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#10B981" stopOpacity="0.4" />
              <stop offset="100%" stopColor="#059669" stopOpacity="0" />
            </linearGradient>
            <filter id="svgGlow">
              <feGaussianBlur stdDeviation="3" result="coloredBlur" />
              <feMerge><feMergeNode in="coloredBlur" /><feMergeNode in="SourceGraphic" /></feMerge>
            </filter>
            <filter id="svgGlowRed">
              <feGaussianBlur stdDeviation="5" result="coloredBlur" />
              <feMerge><feMergeNode in="coloredBlur" /><feMergeNode in="SourceGraphic" /></feMerge>
            </filter>
          </defs>

          {viewMode === 'geospatial' && (
            <g className="opacity-80 select-none pointer-events-none">
              <line x1="40" y1="120" x2="760" y2="120" stroke="#1e293b" strokeDasharray="3 3" strokeWidth="1" />
              <text x="50" y="115" className="fill-slate-600 text-[8px] font-mono">28.620° N</text>
              <line x1="40" y1="240" x2="760" y2="240" stroke="#1e293b" strokeDasharray="3 3" strokeWidth="1" />
              <text x="50" y="235" className="fill-slate-600 text-[8px] font-mono">28.610° N</text>
              <line x1="40" y1="360" x2="760" y2="360" stroke="#1e293b" strokeDasharray="3 3" strokeWidth="1" />
              <text x="50" y="355" className="fill-slate-600 text-[8px] font-mono">28.600° N</text>
              <line x1="200" y1="40" x2="200" y2="440" stroke="#1e293b" strokeDasharray="3 3" strokeWidth="1" />
              <text x="205" y="430" className="fill-slate-600 text-[8px] font-mono">77.200° E</text>
              <line x1="400" y1="40" x2="400" y2="440" stroke="#1e293b" strokeDasharray="3 3" strokeWidth="1" />
              <text x="405" y="430" className="fill-slate-600 text-[8px] font-mono">77.210° E</text>
              <line x1="600" y1="40" x2="600" y2="440" stroke="#1e293b" strokeDasharray="3 3" strokeWidth="1" />
              <text x="605" y="430" className="fill-slate-600 text-[8px] font-mono">77.220° E</text>
              <path d="M 680,-10 C 690,100 660,200 710,300 C 740,360 760,420 780,500" fill="none" stroke="#38bdf8" strokeWidth="3" className="opacity-20" strokeLinecap="round" />
              <text x="450" y="62" textAnchor="middle" className="fill-slate-600 text-[8px] font-bold">CONNAUGHT PLACE</text>
              <text x="680" y="195" textAnchor="middle" className="fill-slate-600 text-[8px] font-bold">INDIA GATE</text>
            </g>
          )}

          {/* Links */}
          {links.map((link) => {
            const start = getPositions(link.source);
            const end = getPositions(link.target);
            if (!start || !end) return null;

            const isSelected = selectedLink?.id === link.id;
            const isHovered = hoveredLinkId === link.id;
            const isFaulty = link.status === 'fault';
            const isTripped = link.status === 'tripped';

            return (
              <g
                key={link.id}
                className="cursor-pointer"
                onMouseEnter={() => setHoveredLinkId(link.id)}
                onMouseLeave={() => setHoveredLinkId(null)}
                onClick={(e) => { e.stopPropagation(); onSelectLink(link); onSelectNode(null); }}
              >
                <line x1={start.x} y1={start.y} x2={end.x} y2={end.y} stroke="transparent" strokeWidth="18" />
                <line
                  x1={start.x} y1={start.y} x2={end.x} y2={end.y}
                  className={`transition-all duration-200 ${isFaulty ? 'stroke-red-500/30' : isTripped ? 'stroke-gray-800' : 'stroke-emerald-500/20'}`}
                  strokeWidth={isSelected || isHovered ? 7 : 4}
                />
                <line
                  x1={start.x} y1={start.y} x2={end.x} y2={end.y}
                  className={`transition-all duration-200 ${getStatusColor(link.status)}`}
                  strokeWidth={isSelected || isHovered ? 3.5 : 2}
                  filter={isFaulty ? 'url(#svgGlowRed)' : undefined}
                />
                {!isTripped && !isFaulty && link.currentLoad > 0 && (
                  <line
                    x1={start.x} y1={start.y} x2={end.x} y2={end.y}
                    className="stroke-emerald-300 animate-flow pointer-events-none opacity-80"
                    strokeWidth={isSelected ? 2.5 : 1.5}
                    filter="url(#svgGlow)"
                  />
                )}
                {(isSelected || isHovered) && (
                  <text
                    x={(start.x + end.x) / 2}
                    y={(start.y + end.y) / 2 - 8}
                    textAnchor="middle"
                    className="fill-sky-300 text-[8px] font-mono font-bold pointer-events-none"
                  >
                    {link.currentLoad.toFixed(0)}A
                  </text>
                )}
              </g>
            );
          })}

          {/* Nodes */}
          {nodes.map((node) => {
            const pos = getPositions(node.id);
            if (!pos) return null;

            const isSelected = selectedNode?.id === node.id;
            const isHovered = hoveredNodeId === node.id;
            const isFaulty = node.status === 'fault';
            const isTripped = node.status === 'tripped';
            const radius = node.type === 'substation' ? 20 : node.type === 'transformer' ? 15 : 12;

            let colorHex = '#10B981';
            if (isFaulty) colorHex = '#EF4444';
            else if (isTripped) colorHex = '#6B7280';

            return (
              <g
                key={node.id}
                transform={`translate(${pos.x}, ${pos.y})`}
                className="cursor-pointer"
                onMouseEnter={() => setHoveredNodeId(node.id)}
                onMouseLeave={() => setHoveredNodeId(null)}
                onClick={(e) => { e.stopPropagation(); onSelectNode(node); onSelectLink(null); }}
              >
                {(isFaulty || isHovered || isSelected) && (
                  <circle
                    r={radius + 6}
                    fill="none"
                    stroke={colorHex}
                    strokeWidth="1.5"
                    className={isFaulty ? 'animate-ping opacity-60' : 'opacity-30'}
                  />
                )}
                <circle
                  r={radius}
                  className="fill-slate-900 transition-all duration-200"
                  stroke={isSelected ? '#FFFFFF' : isHovered ? '#38bdf8' : colorHex}
                  strokeWidth={isSelected ? 3 : isHovered ? 2.5 : 1.5}
                  style={{ filter: isSelected || isFaulty ? `drop-shadow(0 0 8px ${colorHex})` : isHovered ? 'drop-shadow(0 0 6px #38bdf8)' : '' }}
                />
                <foreignObject x={-10} y={-12} width={20} height={20} className="pointer-events-none">
                  <div className="flex items-center justify-center w-full h-full">
                    {getNodeIcon(node.type, `w-4 h-4 ${isFaulty ? 'text-red-400' : isTripped ? 'text-slate-500' : 'text-emerald-400'}`)}
                  </div>
                </foreignObject>
                <text
                  y={radius + 14}
                  textAnchor="middle"
                  className={`text-[9px] font-semibold font-mono transition-colors ${isSelected ? 'fill-white font-bold' : isHovered ? 'fill-sky-300' : 'fill-slate-400'}`}
                >
                  {node.id}
                </text>
                {node.type !== 'consumer' && !isTripped && (
                  <text y={-radius - 8} textAnchor="middle" className="text-[8px] fill-slate-500 font-mono">
                    {node.type === 'substation' ? `${(node.voltage / 1000).toFixed(1)}kV` : `${node.voltage.toFixed(0)}V`}
                  </text>
                )}
              </g>
            );
          })}
        </svg>

        {/* Hover tooltip */}
        {(hoveredNode || hoveredLink) && !selectedNode && !selectedLink && (
          <div className="absolute bottom-3 left-3 right-3 z-10 bg-slate-900/95 border border-slate-700 rounded-xl p-3 backdrop-blur-sm animate-fade-in pointer-events-none">
            {hoveredNode && (
              <div className="flex items-center justify-between">
                <div>
                  <span className="text-[9px] text-slate-500 uppercase">{hoveredNode.type}</span>
                  <p className="text-xs font-bold text-white">{hoveredNode.name}</p>
                </div>
                <div className="text-right font-mono text-[10px]">
                  <span className={hoveredNode.status === 'fault' ? 'text-red-400' : 'text-emerald-400'}>{hoveredNode.status.toUpperCase()}</span>
                  <p className="text-slate-400">{hoveredNode.voltage.toFixed(0)}V · {hoveredNode.current.toFixed(1)}A</p>
                </div>
              </div>
            )}
            {hoveredLink && !hoveredNode && (
              <div className="flex items-center justify-between">
                <p className="text-xs font-bold text-white font-mono">{hoveredLink.id}</p>
                <p className="text-[10px] text-slate-400">{hoveredLink.currentLoad.toFixed(1)}A · {hoveredLink.status}</p>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Selected element detail strip */}
      {(selectedNode || selectedLink) && (
        <div className="mt-3 bg-emerald-950/20 border border-emerald-500/20 rounded-xl p-3 flex items-center justify-between animate-fade-in">
          {selectedNode && (
            <>
              <div>
                <span className="text-[9px] text-emerald-500 uppercase font-bold">Selected Node</span>
                <p className="text-sm font-bold text-white">{selectedNode.name}</p>
              </div>
              <div className="text-right font-mono text-xs">
                <span className={`font-bold ${selectedNode.status === 'fault' ? 'text-red-400' : 'text-emerald-400'}`}>{selectedNode.status}</span>
                <p className="text-slate-400">{selectedNode.voltage.toFixed(1)}V · {selectedNode.current.toFixed(1)}A · {selectedNode.temperature.toFixed(0)}°C</p>
              </div>
            </>
          )}
          {selectedLink && !selectedNode && (
            <>
              <div>
                <span className="text-[9px] text-sky-500 uppercase font-bold">Selected Line</span>
                <p className="text-sm font-bold text-white font-mono">{selectedLink.id}</p>
              </div>
              <div className="text-right font-mono text-xs">
                <span className={`font-bold ${selectedLink.status === 'fault' ? 'text-red-400' : 'text-emerald-400'}`}>{selectedLink.status}</span>
                <p className="text-slate-400">{selectedLink.currentLoad.toFixed(1)}A load</p>
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
};
