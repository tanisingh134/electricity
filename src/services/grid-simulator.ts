import * as repo from '../db/repository.js';
import { runFaultDetection } from './fault-detection.js';

let intervalId: NodeJS.Timeout | null = null;
let activeInjectedFaults: Map<string, string> = new Map(); // targetId -> faultType

// Get normal noise
function noise(percent: number = 0.01): number {
  return 1 + (Math.random() - 0.5) * 2 * percent;
}

export function startSimulator() {
  if (intervalId) return;

  console.log('⚡ Starting power grid telemetry simulator loop...');
  intervalId = setInterval(async () => {
    try {
      const nodes = await repo.getNodes();
      const links = await repo.getLinks();

      // Track tripped nodes
      const trippedNodes = new Set<string>();

      // Apply cascade calculations based on active faults
      // First, scan for injected faults on links
      for (const link of links) {
        const injectedFault = activeInjectedFaults.get(link.id);
        if (injectedFault) {
          link.status = 'fault';
          if (injectedFault === 'short_circuit') {
            // A short circuit will trip upstream protective devices (the source transformer or substation)
            trippedNodes.add(link.target); // Downstream goes dead
            // Source node current will spike before it trips. Let's keep it under load stress
          } else if (injectedFault === 'open_circuit') {
            trippedNodes.add(link.target); // Downstream goes dead
          }
        } else {
          // If the source of a link is tripped, downstream node becomes tripped
          if (trippedNodes.has(link.source)) {
            trippedNodes.add(link.target);
          }
        }
      }

      // Check if nodes are directly faulted or tripped
      for (const node of nodes) {
        const injectedFault = activeInjectedFaults.get(node.id);
        if (injectedFault) {
          node.status = 'fault';
        } else if (trippedNodes.has(node.id)) {
          node.status = 'tripped';
        } else {
          node.status = 'nominal';
        }
      }

      // Generate telemetry for each node
      for (const node of nodes) {
        let voltage = 0;
        let current = 0;
        let frequency = 50.0;
        let powerFactor = 0.95;
        let temperature = 30.0;

        const baseVoltage = node.type === 'substation' ? 11000 : (node.type === 'transformer' ? 415 : 230);
        const baseCurrent = node.type === 'substation' ? 380 : (node.type === 'transformer' ? 120 : 50);
        const baseTemp = node.type === 'substation' ? 28 : (node.type === 'transformer' ? 40 : 30);

        if (node.status === 'nominal') {
          voltage = baseVoltage * noise(0.005);
          current = baseCurrent * noise(0.05); // Current varies more
          frequency = 50.0 + (Math.random() - 0.5) * 0.05; // High stability
          powerFactor = 0.93 + Math.random() * 0.05;
          temperature = baseTemp + noise(0.02) * 5;
        } else if (node.status === 'tripped') {
          voltage = 0.0;
          current = 0.0;
          frequency = 0.0;
          powerFactor = 0.0;
          temperature = baseTemp * noise(0.01); // Slowly cools to ambient
        } else if (node.status === 'fault') {
          const faultType = activeInjectedFaults.get(node.id) || 'unknown';
          voltage = baseVoltage * noise(0.005);
          current = baseCurrent * noise(0.05);
          frequency = 50.0 + (Math.random() - 0.5) * 0.1;
          powerFactor = 0.95;
          temperature = baseTemp;

          if (faultType === 'transformer_overheat') {
            temperature = 95.0 + Math.random() * 10.0; // Dangerous temp
            voltage = baseVoltage * 0.92; // Slight voltage sag
            current = baseCurrent * 1.25; // Overcurrent driving overheat
          } else if (faultType === 'phase_imbalance') {
            powerFactor = 0.60 + Math.random() * 0.08; // Severe drop in PF
            current = baseCurrent * 1.1;
            temperature = baseTemp + 10;
          } else if (faultType === 'short_circuit') {
            voltage = baseVoltage * 0.1; // Voltage collapses
            current = baseCurrent * 6.5; // Current surges
            temperature = baseTemp + 25; // Immediate heating
          }
        }

        // What if node is nominal but drawing from a link that is short circuited/open?
        // E.g., consumer nodes whose upstream link is faulted
        const upstreamLink = links.find((l: any) => l.target === node.id);
        if (upstreamLink && activeInjectedFaults.has(upstreamLink.id)) {
          const faultOnLink = activeInjectedFaults.get(upstreamLink.id);
          if (faultOnLink === 'short_circuit') {
            voltage = baseVoltage * 0.05; // Collapse
            current = 0.0; // Breaker tripped downstream
          } else if (faultOnLink === 'open_circuit') {
            voltage = 0.0;
            current = 0.0;
          }
        }

        // Apply load cascading - if downstream consumer node draws more, upstream transformer current increases
        // Let's keep it simple for now and write readings directly
        const updatedNode = await repo.updateNode(node.id, {
          status: node.status,
          voltage,
          current,
          frequency,
          powerFactor,
          temperature
        });

        if (updatedNode) {
          // Log telemetry reading
          const reading = await repo.addTelemetryReading({
            nodeId: node.id,
            voltage,
            current,
            frequency,
            powerFactor,
            temperature,
            anomalyScore: 0.0 // Will be computed by detection engine
          });

          // Run real-time detection on the node
          await runFaultDetection(updatedNode, {
            ...reading,
            anomalyScore: reading.anomalyScore ?? 0,
          });
        }
      }

      // Update link current load based on target node current draw
      for (const link of links) {
        const targetNode = nodes.find((n: any) => n.id === link.target);
        if (targetNode) {
          const linkStatus = activeInjectedFaults.get(link.id) ? 'fault' : 
                             (trippedNodes.has(link.source) ? 'tripped' : 'nominal');
          
          await repo.updateLink(link.id, {
            status: linkStatus,
            currentLoad: targetNode.current
          });
        }
      }

    } catch (error) {
      console.error('❌ Error in simulator loop:', error);
    }
  }, 2000);
}

export function stopSimulator() {
  if (intervalId) {
    clearInterval(intervalId);
    intervalId = null;
    console.log('🛑 Simulator loop stopped.');
  }
}

export async function injectFault(targetId: string, faultType: string) {
  activeInjectedFaults.set(targetId, faultType);
  console.log(`🔌 Injected fault: "${faultType}" on target "${targetId}"`);
  
  // Set node or link status to fault immediately
  const nodes = await repo.getNodes();
  const node = nodes.find((n: any) => n.id === targetId);
  if (node) {
    await repo.updateNode(targetId, { status: 'fault' });
  } else {
    await repo.updateLink(targetId, { status: 'fault' });
  }
}

export async function resetSimulation() {
  activeInjectedFaults.clear();
  await repo.resetGrid();
  console.log('🔄 Grid simulation has been reset to nominal conditions.');
}

export async function clearInjectedFault(targetId: string) {
  activeInjectedFaults.delete(targetId);
  console.log(`🔌 Cleared fault for target "${targetId}"`);
  
  const nodes = await repo.getNodes();
  const node = nodes.find((n: any) => n.id === targetId);
  if (node) {
    await repo.updateNode(targetId, { status: 'nominal' });
    // Also clear associated faults in DB
    const faultsList = await repo.getFaults();
    const activeFaults = faultsList.filter((f: any) => f.location === node.name && f.status === 'active');
    for (const f of activeFaults) {
      await repo.clearFault(f.id);
    }
  } else {
    await repo.updateLink(targetId, { status: 'nominal' });
  }
}

