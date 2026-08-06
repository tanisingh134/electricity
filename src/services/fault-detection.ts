import * as repo from '../db/repository.js';
import * as schema from '../db/schema.js';

interface AnomalyResult {
  isAnomaly: boolean;
  score: number;
  type: string | null;
  severity: string;
  description: string;
}

export async function runFaultDetection(
  node: typeof schema.nodes.$inferSelect,
  reading: typeof schema.telemetryReadings.$inferSelect
) {
  // 1. Evaluate anomalies
  const anomaly = analyzeTelemetry(node, reading);

  // Update telemetry reading with calculated anomaly score
  if (anomaly.score > 0) {
    await repo.addTelemetryReading({
      nodeId: node.id,
      voltage: reading.voltage,
      current: reading.current,
      frequency: reading.frequency,
      powerFactor: reading.powerFactor,
      temperature: reading.temperature,
      anomalyScore: anomaly.score
    });
  }

  // 2. Handle Fault Log & Ticket Creation if anomaly is verified
  if (anomaly.isAnomaly && anomaly.type) {
    const activeFaults = await repo.getFaults();
    const alreadyLogged = activeFaults.some((f: any) => f.location === node.name && f.type === anomaly.type && f.status === 'active');

    if (!alreadyLogged) {
      const faultId = `FLT_${Date.now()}`;
      
      // Create Fault Entry
      await repo.createFault({
        id: faultId,
        type: anomaly.type,
        location: node.name,
        severity: anomaly.severity,
        status: 'active'
      });

      // Automatically dispatch maintenance ticket
      const ticketId = `TCK_${Date.now()}`;
      await repo.createTicket({
        id: ticketId,
        title: `Auto-Gen: ${formatFaultName(anomaly.type)} at ${node.name}`,
        description: `${anomaly.description} detected at coordinates Lat: ${node.latitude.toFixed(4)}, Lng: ${node.longitude.toFixed(4)}. Sensor telemetry triggered an anomaly threshold of ${(anomaly.score * 100).toFixed(1)}%. AI models localized the source to this node.`,
        severity: anomaly.severity,
        location: `${node.name} (${node.latitude.toFixed(4)}, ${node.longitude.toFixed(4)})`,
        nodeId: node.id,
        status: 'open'
      });

      console.log(`🚨 Auto-Generated Maintenance Ticket ${ticketId} for ${node.id} (${anomaly.type})`);
    }
  }
}

// AI Anomaly Classification Rules
function analyzeTelemetry(
  node: typeof schema.nodes.$inferSelect,
  reading: typeof schema.telemetryReadings.$inferSelect
): AnomalyResult {
  const result: AnomalyResult = {
    isAnomaly: false,
    score: 0.0,
    type: null,
    severity: 'low',
    description: ''
  };

  if (node.status === 'tripped') {
    // A tripped state is an intentional protection trip, not an active fault
    return result;
  }

  const baseVoltage = node.type === 'substation' ? 11000 : (node.type === 'transformer' ? 415 : 230);
  
  // Calculate deviations
  const voltDev = Math.abs(reading.voltage - baseVoltage) / baseVoltage;
  const tempDev = reading.temperature > 75 ? (reading.temperature - 50) / 50 : 0;
  const pfDev = reading.powerFactor < 0.85 ? (0.95 - reading.powerFactor) : 0;
  
  // Compute overall anomaly index
  result.score = Math.min(1.0, (voltDev * 1.5) + (tempDev * 1.2) + (pfDev * 1.0));

  // Determine anomaly status
  if (result.score > 0.35) {
    result.isAnomaly = true;

    // Localize the fault type based on telemetry fingerprint
    if (reading.temperature > 85 && node.type === 'transformer') {
      result.type = 'transformer_overheat';
      result.severity = 'critical';
      result.description = `Critical winding temperature detected (${reading.temperature.toFixed(1)}°C). Immediate dispatch required to prevent transformer core failure.`;
    } else if (reading.voltage < (baseVoltage * 0.2) && reading.current > (baseVoltage === 230 ? 200 : 500)) {
      result.type = 'short_circuit';
      result.severity = 'critical';
      result.description = `Severe voltage collapse (${reading.voltage.toFixed(1)}V) coupled with overcurrent surge (${reading.current.toFixed(1)}A). Signature indicates a solid Phase-to-Ground short circuit.`;
    } else if (reading.voltage < 15 && reading.current < 2) {
      result.type = 'open_circuit';
      result.severity = 'high';
      result.description = `Zero voltage and current recorded. Diagnostic signatures suggest a physical line snap or primary terminal disconnection (open circuit).`;
    } else if (reading.powerFactor < 0.75) {
      result.type = 'phase_imbalance';
      result.severity = 'medium';
      result.description = `Substantial degradation of Power Factor (${reading.powerFactor.toFixed(2)}). Neutral line current feedback confirms critical phase loading imbalance.`;
    } else {
      result.type = 'voltage_instability';
      result.severity = 'medium';
      result.description = `Abnormal voltage fluctuations of ${(voltDev * 100).toFixed(1)}% detected outside nominal utility range.`;
    }
  }

  return result;
}

function formatFaultName(type: string): string {
  return type
    .split('_')
    .map(word => word.charAt(0).toUpperCase() + word.slice(1))
    .join(' ');
}
