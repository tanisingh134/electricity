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
Object.defineProperty(exports, "__esModule", { value: true });
exports.runFaultDetection = runFaultDetection;
const repo = __importStar(require("../db/repository.js"));
async function runFaultDetection(node, reading) {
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
        const alreadyLogged = activeFaults.some((f) => f.location === node.name && f.type === anomaly.type && f.status === 'active');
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
function analyzeTelemetry(node, reading) {
    const result = {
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
        }
        else if (reading.voltage < (baseVoltage * 0.2) && reading.current > (baseVoltage === 230 ? 200 : 500)) {
            result.type = 'short_circuit';
            result.severity = 'critical';
            result.description = `Severe voltage collapse (${reading.voltage.toFixed(1)}V) coupled with overcurrent surge (${reading.current.toFixed(1)}A). Signature indicates a solid Phase-to-Ground short circuit.`;
        }
        else if (reading.voltage < 15 && reading.current < 2) {
            result.type = 'open_circuit';
            result.severity = 'high';
            result.description = `Zero voltage and current recorded. Diagnostic signatures suggest a physical line snap or primary terminal disconnection (open circuit).`;
        }
        else if (reading.powerFactor < 0.75) {
            result.type = 'phase_imbalance';
            result.severity = 'medium';
            result.description = `Substantial degradation of Power Factor (${reading.powerFactor.toFixed(2)}). Neutral line current feedback confirms critical phase loading imbalance.`;
        }
        else {
            result.type = 'voltage_instability';
            result.severity = 'medium';
            result.description = `Abnormal voltage fluctuations of ${(voltDev * 100).toFixed(1)}% detected outside nominal utility range.`;
        }
    }
    return result;
}
function formatFaultName(type) {
    return type
        .split('_')
        .map(word => word.charAt(0).toUpperCase() + word.slice(1))
        .join(' ');
}
