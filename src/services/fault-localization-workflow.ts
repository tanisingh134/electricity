import * as repo from '../db/repository.js';
import type { RadialIncident } from './radial-localization.js';
import { getPincodeFromCoords } from './pole-registry.js';

const incidentTicketMap = new Map<string, string>(); // incidentId -> ticketId

function incidentSeverity(type: RadialIncident['type']): string {
  switch (type) {
    case 'feeder_failure':
      return 'critical';
    case 'dt_failure':
    case 'span_fault':
      return 'high';
    case 'sensor_malfunction':
      return 'medium';
    default:
      return 'medium';
  }
}

function formatIncidentTitle(inc: RadialIncident): string {
  switch (inc.type) {
    case 'span_fault':
      return `Span Fault Localized: ${inc.faultSpan}`;
    case 'dt_failure':
      return `DT Failure: ${inc.faultSpan}`;
    case 'feeder_failure':
      return `Feeder Failure: ${inc.faultSpan}`;
    case 'sensor_malfunction':
      return `Sensor Malfunction: ${inc.faultSpan}`;
    default:
      return `Grid Incident: ${inc.faultSpan}`;
  }
}

function extractNodeId(inc: RadialIncident): string | undefined {
  if (inc.type === 'span_fault') {
    return inc.faultSpan.split('-')[0];
  }
  if (inc.type === 'sensor_malfunction') {
    return inc.faultSpan.split(' ')[0];
  }
  if (inc.type === 'dt_failure') {
    return inc.faultSpan;
  }
  return undefined;
}

/** Create maintenance tickets for newly detected radial incidents */
export async function processNewIncidents(incidents: RadialIncident[]): Promise<void> {
  for (const inc of incidents) {
    if (inc.status !== 'active' || incidentTicketMap.has(inc.id)) continue;

    const pincode = getPincodeFromCoords(inc.coordinates.lat, inc.coordinates.lng);
    const nodeId = extractNodeId(inc);
    const ticketId = `TCK_RAD_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;

    await repo.createTicket({
      id: ticketId,
      title: formatIncidentTitle(inc),
      description:
        `Automatic fault localization detected a ${inc.type.replace(/_/g, ' ')} ` +
        `at span "${inc.faultSpan}" with ${inc.confidence}% confidence. ` +
        `Affected poles: ${inc.affectedPoles}. Pincode: ${pincode}. ` +
        `Coordinates: ${inc.coordinates.lat.toFixed(4)}, ${inc.coordinates.lng.toFixed(4)}.`,
      severity: incidentSeverity(inc.type),
      location: `${inc.faultSpan} (${inc.coordinates.lat.toFixed(4)}, ${inc.coordinates.lng.toFixed(4)})`,
      nodeId,
      status: 'open',
    });

    incidentTicketMap.set(inc.id, ticketId);
    console.log(`🎫 Auto-dispatched ticket ${ticketId} for incident ${inc.id} (${inc.type})`);
  }
}

/** Resolve tickets when radial incidents are auto-verified as restored */
export async function processResolvedIncidents(incidents: RadialIncident[]): Promise<void> {
  for (const inc of incidents) {
    if (inc.status !== 'resolved') continue;

    const ticketId = incidentTicketMap.get(inc.id);
    if (!ticketId) continue;

    await repo.updateTicket(ticketId, 'resolved');
    incidentTicketMap.delete(inc.id);
    console.log(`✅ Auto-resolved ticket ${ticketId} for incident ${inc.id}`);
  }
}

export function clearWorkflowState(): void {
  incidentTicketMap.clear();
}

export function getIncidentTicketMap(): Map<string, string> {
  return incidentTicketMap;
}
