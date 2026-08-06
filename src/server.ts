import express from 'express';
import cors from 'cors';
import * as dotenv from 'dotenv';
import * as repo from './db/repository.js';
import { startSimulator, injectFault, resetSimulation } from './services/grid-simulator.js';
import { registerRadialRoutes } from './services/radial-localization.js';
import { registerIngestionRoutes } from './services/telemetry-ingestion.js';
import { registerScenarioRoutes } from './services/fault-scenario-simulator.js';

dotenv.config();

const app = express();
const PORT = process.env.PORT || 5000;

app.use(cors());
app.use(express.json());

// Log incoming requests
app.use((req, res, next) => {
  console.log(`[${new Date().toISOString()}] ${req.method} ${req.url}`);
  next();
});

// --- API ROUTES ---

// 1. Get entire grid topology (nodes + links)
app.get('/api/grid', async (req, res) => {
  try {
    const nodes = await repo.getNodes();
    const links = await repo.getLinks();
    res.json({ nodes, links });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// 2. Get latest telemetry readings for a specific node
app.get('/api/telemetry/:nodeId', async (req, res) => {
  try {
    const { nodeId } = req.params;
    const limit = req.query.limit ? parseInt(req.query.limit as string) : 20;
    const readings = await repo.getTelemetryReadings(nodeId, limit);
    res.json({ nodeId, readings });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// 3. Get all faults
app.get('/api/faults', async (req, res) => {
  try {
    const faults = await repo.getFaults();
    res.json(faults);
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// 4. Get all tickets
app.get('/api/tickets', async (req, res) => {
  try {
    const tickets = await repo.getTickets();
    res.json(tickets);
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// 5. Inject a fault at a node or link
app.post('/api/simulator/inject', async (req, res) => {
  try {
    const { targetId, faultType } = req.body;
    if (!targetId || !faultType) {
      return res.status(400).json({ error: 'Missing targetId or faultType' });
    }
    await injectFault(targetId, faultType);
    res.json({ success: true, message: `Fault ${faultType} injected successfully on ${targetId}` });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// 6. Reset simulation
app.post('/api/simulator/reset', async (req, res) => {
  try {
    await resetSimulation();
    res.json({ success: true, message: 'Simulation grid has been reset' });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// 7. Update ticket status
app.post('/api/tickets/:id/status', async (req, res) => {
  try {
    const { id } = req.params;
    const { status } = req.body; // 'dispatched', 'resolved'
    
    if (!status) {
      return res.status(400).json({ error: 'Missing status parameter' });
    }

    const updatedTicket = await repo.updateTicket(id, status);
    
    // If ticket is resolved, we want to clear any active faults on the associated node/link!
    if (status === 'resolved' && updatedTicket && updatedTicket.nodeId) {
      const simulator = await import('./services/grid-simulator.js');
      await simulator.clearInjectedFault(updatedTicket.nodeId);
    }

    res.json({ success: true, ticket: updatedTicket });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// Register Radial Network routes
registerRadialRoutes(app);

// Register Telemetry Ingestion routes
registerIngestionRoutes(app);

// Register Fault Scenario Simulator routes
registerScenarioRoutes(app);

async function bootstrap() {
  await repo.seedDatabase();
  startSimulator();

  app.listen(PORT, () => {
    console.log(`⚡ Power Grid System API Server running on port ${PORT}`);
    console.log(`📡 Telemetry API endpoints active.`);
  });
}

bootstrap().catch(err => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
