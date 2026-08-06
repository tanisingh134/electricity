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
exports.processNewIncidents = processNewIncidents;
exports.processResolvedIncidents = processResolvedIncidents;
exports.clearWorkflowState = clearWorkflowState;
exports.getIncidentTicketMap = getIncidentTicketMap;
const repo = __importStar(require("../db/repository.js"));
const pole_registry_js_1 = require("./pole-registry.js");
const incidentTicketMap = new Map(); // incidentId -> ticketId
function incidentSeverity(type) {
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
function formatIncidentTitle(inc) {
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
function extractNodeId(inc) {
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
async function processNewIncidents(incidents) {
    for (const inc of incidents) {
        if (inc.status !== 'active' || incidentTicketMap.has(inc.id))
            continue;
        const pincode = (0, pole_registry_js_1.getPincodeFromCoords)(inc.coordinates.lat, inc.coordinates.lng);
        const nodeId = extractNodeId(inc);
        const ticketId = `TCK_RAD_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
        await repo.createTicket({
            id: ticketId,
            title: formatIncidentTitle(inc),
            description: `Automatic fault localization detected a ${inc.type.replace(/_/g, ' ')} ` +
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
async function processResolvedIncidents(incidents) {
    for (const inc of incidents) {
        if (inc.status !== 'resolved')
            continue;
        const ticketId = incidentTicketMap.get(inc.id);
        if (!ticketId)
            continue;
        await repo.updateTicket(ticketId, 'resolved');
        incidentTicketMap.delete(inc.id);
        console.log(`✅ Auto-resolved ticket ${ticketId} for incident ${inc.id}`);
    }
}
function clearWorkflowState() {
    incidentTicketMap.clear();
}
function getIncidentTicketMap() {
    return incidentTicketMap;
}
