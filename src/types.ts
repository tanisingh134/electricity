export interface GridNode {
  id: string;
  name: string;
  type: 'substation' | 'transformer' | 'consumer';
  status: 'nominal' | 'fault' | 'tripped';
  voltage: number;
  current: number;
  frequency: number;
  powerFactor: number;
  temperature: number;
  latitude: number;
  longitude: number;
  lastUpdated: string;
}

export interface GridLink {
  id: string;
  source: string;
  target: string;
  status: 'nominal' | 'fault' | 'tripped';
  resistance: number;
  currentLoad: number;
}

export interface TelemetryReading {
  id: number;
  nodeId: string;
  timestamp: string;
  voltage: number;
  current: number;
  frequency: number;
  powerFactor: number;
  temperature: number;
  anomalyScore: number;
}

export interface Ticket {
  id: string;
  title: string;
  description: string;
  severity: 'low' | 'medium' | 'high' | 'critical';
  location: string;
  nodeId: string | null;
  linkId: string | null;
  status: 'open' | 'dispatched' | 'resolved';
  createdAt: string;
  resolvedAt: string | null;
}

export interface Fault {
  id: string;
  type: string;
  location: string;
  severity: 'low' | 'medium' | 'high' | 'critical';
  status: 'active' | 'cleared';
  detectedAt: string;
  clearedAt: string | null;
}
