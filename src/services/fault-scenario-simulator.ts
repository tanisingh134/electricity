import { Express } from 'express';
import {
  getRadialNodes,
  getRadialLinks,
  getRadialIncidents,
  triggerLoadShedding,
  simulateRadialFlow,
} from './radial-localization.js';

export type ScenarioType =
  | 'span_cut'
  | 'dt_failure'
  | 'feeder_failure'
  | 'sensor_malfunction'
  | 'planned_outage'
  | 'restoration';

export interface ScenarioStep {
  delayMs: number;
  action: ScenarioType;
  targetId: string;
  description: string;
}

export interface ScenarioDefinition {
  id: string;
  name: string;
  description: string;
  steps: ScenarioStep[];
}

export interface ActiveScenario {
  id: string;
  name: string;
  status: 'running' | 'completed' | 'cancelled';
  currentStep: number;
  totalSteps: number;
  startedAt: string;
  completedAt: string | null;
  log: string[];
}

/** Pre-built realistic fault scenarios */
const SCENARIO_LIBRARY: ScenarioDefinition[] = [
  {
    id: 'SCN_SPAN_KANAKAPURA',
    name: 'Kanakapura Span Fault (P2211-P2212)',
    description:
      'Simulates a wire break between P2211 and P2212 on the DT-2 Kanakapura branch. ' +
      'P2212 has no IoT sensor — localization must infer span from adjacent pole telemetry.',
    steps: [
      { delayMs: 0, action: 'span_cut', targetId: 'P2211-P2212', description: 'Wire span severed between P2211 and P2212' },
      { delayMs: 15000, action: 'restoration', targetId: 'P2211-P2212', description: 'Crew repairs span, power restored' },
    ],
  },
  {
    id: 'SCN_DT_FAILURE',
    name: 'DT-2 Transformer Failure',
    description: 'Distribution transformer DT-2 fails, darkening all downstream poles on Kanakapura branch.',
    steps: [
      { delayMs: 0, action: 'dt_failure', targetId: 'DT_2', description: 'DT-2 transformer trips offline' },
      { delayMs: 20000, action: 'restoration', targetId: 'DT_2', description: 'Replacement DT commissioned' },
    ],
  },
  {
    id: 'SCN_SENSOR_GHOST',
    name: 'Ghost Outage (Sensor Malfunction)',
    description:
      'P2213 sensor reports dark while downstream poles remain live. ' +
      'Localization must classify as sensor malfunction, not wire fault.',
    steps: [
      { delayMs: 0, action: 'sensor_malfunction', targetId: 'P2213', description: 'P2213 IoT sensor begins reporting false dark' },
      { delayMs: 12000, action: 'restoration', targetId: 'P2213', description: 'Sensor replaced, readings normalized' },
    ],
  },
  {
    id: 'SCN_PLANNED_OUTAGE',
    name: 'Scheduled Maintenance (Pincode 560078)',
    description: 'Planned load shedding on Kanakapura pincode area — must NOT generate fault incidents.',
    steps: [
      { delayMs: 0, action: 'planned_outage', targetId: 'DT_2', description: 'Scheduled maintenance on DT-2 branch' },
      { delayMs: 10000, action: 'restoration', targetId: 'DT_2', description: 'Maintenance complete, load restored' },
    ],
  },
  {
    id: 'SCN_CASCADE',
    name: 'Cascade: Outage → Fault → Restoration',
    description: 'Full lifecycle: planned outage ends, immediate span fault occurs, then crew restoration.',
    steps: [
      { delayMs: 0, action: 'planned_outage', targetId: 'DT_1', description: 'Planned outage on DT-1 MG Road branch' },
      { delayMs: 8000, action: 'restoration', targetId: 'DT_1', description: 'Planned outage ends' },
      { delayMs: 3000, action: 'span_cut', targetId: 'P11-P12', description: 'Unexpected span fault on MG Road branch' },
      { delayMs: 15000, action: 'restoration', targetId: 'P11-P12', description: 'Emergency crew repairs span' },
    ],
  },
];

let activeScenario: ActiveScenario | null = null;
let scenarioTimers: NodeJS.Timeout[] = [];

function clearScenarioTimers(): void {
  for (const t of scenarioTimers) clearTimeout(t);
  scenarioTimers = [];
}

function executeStep(step: ScenarioStep): void {
  const nodes = getRadialNodes();
  const links = getRadialLinks();

  switch (step.action) {
    case 'span_cut': {
      const link = links.find(l => l.id === step.targetId);
      if (link) link.status = 'fault';
      break;
    }
    case 'dt_failure': {
      const node = nodes.find(n => n.id === step.targetId);
      if (node) {
        node.sensorFailed = true;
        const link = links.find(l => l.target === step.targetId);
        if (link) link.status = 'fault';
      }
      break;
    }
    case 'feeder_failure': {
      links.forEach(l => {
        if (l.source === 'BGL_SUB_1') l.status = 'fault';
      });
      break;
    }
    case 'sensor_malfunction': {
      const node = nodes.find(n => n.id === step.targetId);
      if (node) node.sensorFailed = true;
      break;
    }
    case 'planned_outage':
      triggerLoadShedding(step.targetId, true);
      return; // simulateRadialFlow called inside triggerLoadShedding
    case 'restoration': {
      const node = nodes.find(n => n.id === step.targetId);
      if (node) {
        node.sensorFailed = false;
        const link = links.find(l => l.target === step.targetId);
        if (link) link.status = 'nominal';
      }
      const link = links.find(l => l.id === step.targetId);
      if (link) link.status = 'nominal';
      // Special case: P2211-P2212 span with missing sensor P2212
      if (step.targetId === 'P2211-P2212') {
        const l1 = links.find(l => l.id === 'P2211-P2212');
        const l2 = links.find(l => l.id === 'P2212-P2213');
        if (l1) l1.status = 'nominal';
        if (l2) l2.status = 'nominal';
      }
      activeLoadsSheddingOff(step.targetId);
      break;
    }
  }

  simulateRadialFlow();
}

function activeLoadsSheddingOff(targetId: string): void {
  triggerLoadShedding(targetId, false);
}

export function getScenarioLibrary(): ScenarioDefinition[] {
  return SCENARIO_LIBRARY;
}

export function getActiveScenario(): ActiveScenario | null {
  return activeScenario;
}

export function runScenario(scenarioId: string): ActiveScenario | null {
  const definition = SCENARIO_LIBRARY.find(s => s.id === scenarioId);
  if (!definition) return null;

  if (activeScenario?.status === 'running') {
    cancelScenario();
  }

  activeScenario = {
    id: definition.id,
    name: definition.name,
    status: 'running',
    currentStep: 0,
    totalSteps: definition.steps.length,
    startedAt: new Date().toISOString(),
    completedAt: null,
    log: [`[${new Date().toISOString()}] Scenario started: ${definition.name}`],
  };

  let cumulativeDelay = 0;
  definition.steps.forEach((step, index) => {
    cumulativeDelay += step.delayMs;
    const timer = setTimeout(() => {
      if (!activeScenario || activeScenario.status !== 'running') return;

      executeStep(step);
      activeScenario.currentStep = index + 1;
      activeScenario.log.push(
        `[${new Date().toISOString()}] Step ${index + 1}/${definition.steps.length}: ${step.description}`
      );

      if (index === definition.steps.length - 1) {
        activeScenario.status = 'completed';
        activeScenario.completedAt = new Date().toISOString();
        activeScenario.log.push(`[${new Date().toISOString()}] Scenario completed successfully.`);
      }
    }, cumulativeDelay);
    scenarioTimers.push(timer);
  });

  return activeScenario;
}

export function cancelScenario(): void {
  clearScenarioTimers();
  if (activeScenario) {
    activeScenario.status = 'cancelled';
    activeScenario.completedAt = new Date().toISOString();
    activeScenario.log.push(`[${new Date().toISOString()}] Scenario cancelled by operator.`);
  }
}

export function registerScenarioRoutes(app: Express): void {
  app.get('/api/simulator/scenarios', (_req, res) => {
    res.json({
      library: getScenarioLibrary(),
      active: getActiveScenario(),
    });
  });

  app.post('/api/simulator/scenarios/run', (req, res) => {
    const { scenarioId } = req.body;
    if (!scenarioId) return res.status(400).json({ error: 'Missing scenarioId' });

    const scenario = runScenario(scenarioId);
    if (!scenario) return res.status(404).json({ error: 'Scenario not found' });

    res.json({ success: true, scenario });
  });

  app.post('/api/simulator/scenarios/cancel', (_req, res) => {
    cancelScenario();
    res.json({ success: true, message: 'Active scenario cancelled.' });
  });

  app.get('/api/simulator/scenarios/status', (_req, res) => {
    res.json({
      active: getActiveScenario(),
      incidents: getRadialIncidents().filter(i => i.status === 'active'),
    });
  });
}
