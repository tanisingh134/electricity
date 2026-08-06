"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = __importDefault(require("express"));
const cors_1 = __importDefault(require("cors"));
const dotenv = __importStar(require("dotenv"));
const repo = __importStar(require("./db/repository.js"));
const grid_simulator_js_1 = require("./services/grid-simulator.js");
const radial_localization_js_1 = require("./services/radial-localization.js");
const telemetry_ingestion_js_1 = require("./services/telemetry-ingestion.js");
const fault_scenario_simulator_js_1 = require("./services/fault-scenario-simulator.js");
dotenv.config();
const app = (0, express_1.default)();
const PORT = process.env.PORT || 5000;
app.use((0, cors_1.default)());
app.use(express_1.default.json());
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
    }
    catch (error) {
        res.status(500).json({ error: error.message });
    }
});
// 2. Get latest telemetry readings for a specific node
app.get('/api/telemetry/:nodeId', async (req, res) => {
    try {
        const { nodeId } = req.params;
        const limit = req.query.limit ? parseInt(req.query.limit) : 20;
        const readings = await repo.getTelemetryReadings(nodeId, limit);
        res.json({ nodeId, readings });
    }
    catch (error) {
        res.status(500).json({ error: error.message });
    }
});
// 3. Get all faults
app.get('/api/faults', async (req, res) => {
    try {
        const faults = await repo.getFaults();
        res.json(faults);
    }
    catch (error) {
        res.status(500).json({ error: error.message });
    }
});
// 4. Get all tickets
app.get('/api/tickets', async (req, res) => {
    try {
        const tickets = await repo.getTickets();
        res.json(tickets);
    }
    catch (error) {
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
        await (0, grid_simulator_js_1.injectFault)(targetId, faultType);
        res.json({ success: true, message: `Fault ${faultType} injected successfully on ${targetId}` });
    }
    catch (error) {
        res.status(500).json({ error: error.message });
    }
});
// 6. Reset simulation
app.post('/api/simulator/reset', async (req, res) => {
    try {
        await (0, grid_simulator_js_1.resetSimulation)();
        res.json({ success: true, message: 'Simulation grid has been reset' });
    }
    catch (error) {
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
    }
    catch (error) {
        res.status(500).json({ error: error.message });
    }
});
// Register Radial Network routes
(0, radial_localization_js_1.registerRadialRoutes)(app);
// Register Telemetry Ingestion routes
(0, telemetry_ingestion_js_1.registerIngestionRoutes)(app);
// Register Fault Scenario Simulator routes
(0, fault_scenario_simulator_js_1.registerScenarioRoutes)(app);
async function bootstrap() {
    await repo.seedDatabase();
    (0, grid_simulator_js_1.startSimulator)();
    app.listen(PORT, () => {
        console.log(`⚡ Power Grid System API Server running on port ${PORT}`);
        console.log(`📡 Telemetry API endpoints active.`);
    });
}
bootstrap().catch(err => {
    console.error('Failed to start server:', err);
    process.exit(1);
});
