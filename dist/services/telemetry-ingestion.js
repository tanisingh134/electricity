"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.getPincodeFromCoords = void 0;
exports.queueTelemetry = queueTelemetry;
exports.queueTelemetryBulk = queueTelemetryBulk;
exports.processTelemetryBatch = processTelemetryBatch;
exports.startLoadSimulator = startLoadSimulator;
exports.stopLoadSimulator = stopLoadSimulator;
exports.getIngestionStats = getIngestionStats;
exports.getPlannedOutages = getPlannedOutages;
exports.registerIngestionRoutes = registerIngestionRoutes;
const radial_localization_js_1 = require("./radial-localization.js");
const pole_registry_js_1 = require("./pole-registry.js");
Object.defineProperty(exports, "getPincodeFromCoords", { enumerable: true, get: function () { return pole_registry_js_1.getPincodeFromCoords; } });
// --- Pipeline configuration ---
const DEDUP_TTL_MS = 600_000; // 10 min dedup window
const OOO_HOLD_WINDOW_MS = 5_000; // 5s event-time hold for out-of-order
const STALE_PACKET_MS = 300_000; // Drop packets older than 5 min
const MAX_FUTURE_SKEW_MS = 60_000; // Reject clocks more than one minute ahead
const MAX_HOLD_BUFFER_SIZE = 100_000; // Backpressure guard for an unavailable consumer
const BATCH_INTERVAL_MS = 200; // Process every 200ms for low latency at 500 msg/s
// --- Pipeline state ---
const holdBuffer = [];
const deduplicationCache = new Map();
const plannedOutages = [];
let maxEventTimestamp = 0;
let simulatorIntervalId = null;
let seqCounter = 0;
let stats = {
    msgReceived: 0,
    msgProcessed: 0,
    msgApplied: 0,
    duplicatesDropped: 0,
    staleDropped: 0,
    invalidDropped: 0,
    futureDropped: 0,
    backpressureDropped: 0,
    delayedProcessed: 0,
    outOfOrderReordered: 0,
    queueSize: 0,
    holdBufferSize: 0,
    avgProcessingLatencyMs: 0.1,
    peakThroughputPerSec: 0,
    isSimulatorRunning: false,
};
let lastBatchCount = 0;
let lastBatchTime = Date.now();
function pruneDedupCache() {
    if (deduplicationCache.size <= 200_000)
        return;
    const now = Date.now();
    for (const [key, time] of deduplicationCache.entries()) {
        if (now - time > DEDUP_TTL_MS)
            deduplicationCache.delete(key);
    }
}
/** Queue a single telemetry packet through dedup layer */
function queueTelemetry(packet) {
    stats.msgReceived++;
    // Validate before a packet reaches watermark state. Invalid or future-dated
    // input must never be able to stall an otherwise healthy stream.
    if (!packet ||
        typeof packet.deviceId !== 'string' ||
        packet.deviceId.trim().length === 0 ||
        !Number.isFinite(packet.voltage) ||
        !Number.isFinite(packet.current) ||
        !Number.isFinite(packet.timestamp) ||
        !Number.isInteger(packet.sequenceNumber) ||
        packet.sequenceNumber < 0) {
        stats.invalidDropped++;
        return false;
    }
    if (packet.timestamp - Date.now() > MAX_FUTURE_SKEW_MS) {
        stats.futureDropped++;
        return false;
    }
    // Reject packets with event timestamps too far in the past
    if (Date.now() - packet.timestamp > STALE_PACKET_MS) {
        stats.staleDropped++;
        return false;
    }
    const dupKey = `${packet.deviceId}:${packet.sequenceNumber}`;
    const seenAt = deduplicationCache.get(dupKey);
    if (seenAt !== undefined && Date.now() - seenAt <= DEDUP_TTL_MS) {
        stats.duplicatesDropped++;
        return false;
    }
    // Expire an individual key on access so the ten-minute contract holds even
    // when the cache never reaches its periodic pruning threshold.
    if (seenAt !== undefined)
        deduplicationCache.delete(dupKey);
    if (holdBuffer.length >= MAX_HOLD_BUFFER_SIZE) {
        stats.backpressureDropped++;
        return false;
    }
    deduplicationCache.set(dupKey, Date.now());
    pruneDedupCache();
    holdBuffer.push(packet);
    maxEventTimestamp = Math.max(maxEventTimestamp, packet.timestamp);
    stats.holdBufferSize = holdBuffer.length;
    return true;
}
/** Bulk queue for high-throughput ingest (500+ msg/sec) */
function queueTelemetryBulk(packets) {
    let accepted = 0;
    let dropped = 0;
    for (const packet of packets) {
        if (queueTelemetry(packet))
            accepted++;
        else
            dropped++;
    }
    return { accepted, dropped };
}
/**
 * Micro-batch processor with event-time watermarking.
 * Holds packets up to 5s to absorb out-of-order and delayed arrivals,
 * then sorts chronologically and applies to the radial grid.
 */
async function processTelemetryBatch() {
    if (holdBuffer.length === 0)
        return;
    const startTime = performance.now();
    // Advance with wall clock as well as event time. This flushes the final
    // packets of a quiet stream after the hold window rather than waiting for a
    // later event to move the watermark.
    const watermark = Math.max(maxEventTimestamp, Date.now()) - OOO_HOLD_WINDOW_MS;
    const ready = [];
    const pending = [];
    for (const pkt of holdBuffer) {
        if (pkt.timestamp <= watermark || Date.now() - pkt.timestamp > OOO_HOLD_WINDOW_MS * 2) {
            ready.push(pkt);
        }
        else {
            pending.push(pkt);
        }
    }
    holdBuffer.length = 0;
    holdBuffer.push(...pending);
    stats.holdBufferSize = holdBuffer.length;
    if (ready.length === 0)
        return;
    // Sort chronologically — resolves out-of-order arrivals
    const beforeOrder = ready.map(p => p.timestamp).join(',');
    ready.sort((a, b) => a.timestamp - b.timestamp || a.sequenceNumber - b.sequenceNumber);
    const afterOrder = ready.map(p => p.timestamp).join(',');
    if (beforeOrder !== afterOrder) {
        stats.outOfOrderReordered += ready.length;
    }
    for (const packet of ready) {
        const delay = Date.now() - packet.timestamp;
        if (delay > OOO_HOLD_WINDOW_MS)
            stats.delayedProcessed++;
    }
    const applied = (0, radial_localization_js_1.applyTelemetryBatch)(ready);
    stats.msgProcessed += ready.length;
    stats.msgApplied += applied;
    stats.queueSize = 0;
    const endTime = performance.now();
    const latency = endTime - startTime;
    stats.avgProcessingLatencyMs = parseFloat((stats.avgProcessingLatencyMs * 0.9 + latency * 0.1).toFixed(2));
    // Track peak throughput
    const now = Date.now();
    lastBatchCount += ready.length;
    if (now - lastBatchTime >= 1000) {
        stats.peakThroughputPerSec = Math.max(stats.peakThroughputPerSec, lastBatchCount);
        lastBatchCount = 0;
        lastBatchTime = now;
    }
}
setInterval(processTelemetryBatch, BATCH_INTERVAL_MS);
// --- High-throughput load simulator (500 msg/sec) ---
function startLoadSimulator(nodes) {
    if (simulatorIntervalId)
        return;
    stats.isSimulatorRunning = true;
    console.log('Starting high-throughput (500 msg/sec) telemetry load simulator...');
    const poleSensors = nodes.filter(n => n.hasSensor);
    simulatorIntervalId = setInterval(() => {
        const batchSize = 50;
        const batch = [];
        for (let i = 0; i < batchSize; i++) {
            const node = poleSensors[Math.floor(Math.random() * poleSensors.length)];
            if (!node)
                continue;
            seqCounter++;
            const isActuallyLive = node.status === 'live' && !node.sensorFailed;
            let voltage = isActuallyLive ? 230 + (Math.random() - 0.5) * 5 : 0;
            let current = isActuallyLive ? 15 + (Math.random() - 0.5) * 2 : 0;
            if (node.sensorFailed) {
                voltage = 0;
                current = 0;
            }
            const isDuplicate = Math.random() < 0.1;
            const isDelayed = Math.random() < 0.05;
            const isOutOfOrder = Math.random() < 0.03;
            const timestamp = isDelayed
                ? Date.now() - 6000
                : isOutOfOrder
                    ? Date.now() - 3000
                    : Date.now();
            const seq = isDuplicate ? seqCounter - 2 : seqCounter;
            batch.push({ deviceId: node.id, voltage, current, timestamp, sequenceNumber: seq });
            if (isDuplicate) {
                batch.push({ deviceId: node.id, voltage, current, timestamp, sequenceNumber: seq });
            }
        }
        queueTelemetryBulk(batch);
    }, 100);
}
function stopLoadSimulator() {
    if (simulatorIntervalId) {
        clearInterval(simulatorIntervalId);
        simulatorIntervalId = null;
        stats.isSimulatorRunning = false;
        console.log('Ingestion load simulator stopped.');
    }
}
function getIngestionStats() {
    return { ...stats };
}
function getPlannedOutages() {
    return [...plannedOutages];
}
// --- API routes ---
function registerIngestionRoutes(app) {
    // Single packet ingest
    app.post('/api/telemetry/ingest', (req, res) => {
        const packet = req.body;
        if (!packet.deviceId || packet.timestamp === undefined || packet.sequenceNumber === undefined) {
            return res.status(400).json({ error: 'Missing deviceId, timestamp or sequenceNumber' });
        }
        const accepted = queueTelemetry(packet);
        res.json({ success: true, status: accepted ? 'queued' : 'dropped_duplicate' });
    });
    // Bulk ingest — supports 500+ msg/sec throughput
    app.post('/api/telemetry/ingest/bulk', (req, res) => {
        const packets = req.body;
        if (!Array.isArray(packets) || packets.length === 0) {
            return res.status(400).json({ error: 'Expected non-empty array of telemetry packets' });
        }
        if (packets.length > 1000) {
            return res.status(413).json({ error: 'Batch size exceeds 1000 packet limit' });
        }
        const result = queueTelemetryBulk(packets);
        res.json({ success: true, ...result, status: 'queued' });
    });
    // Pipeline metrics
    app.get('/api/telemetry/stats', (_req, res) => {
        res.json(getIngestionStats());
    });
    // Pole registry lookup
    app.get('/api/telemetry/registry', (_req, res) => {
        res.json({ poles: (0, pole_registry_js_1.getAllPoles)(), zones: pole_registry_js_1.PINCODE_ZONES });
    });
    app.get('/api/telemetry/registry/:deviceId', (req, res) => {
        const pole = (0, pole_registry_js_1.getPole)(req.params.deviceId);
        if (!pole)
            return res.status(404).json({ error: 'Device not found in pole registry' });
        res.json(pole);
    });
    // Pincode lookup — incidents, affected poles, customer estimates
    app.get('/api/telemetry/pincode/:pincode', (req, res) => {
        const { pincode } = req.params;
        const zone = (0, pole_registry_js_1.getPincodeZone)(pincode);
        const poles = (0, pole_registry_js_1.getPolesByPincode)(pincode);
        const incidents = (0, radial_localization_js_1.getRadialIncidents)().filter(inc => {
            if (inc.status !== 'active')
                return false;
            const incPin = (0, pole_registry_js_1.getPincodeFromCoords)(inc.coordinates.lat, inc.coordinates.lng);
            return incPin === pincode;
        });
        res.json({
            pincode,
            zone: zone ?? null,
            poleCount: poles.length,
            polesWithSensors: poles.filter(p => p.hasSensor).length,
            incidentsCount: incidents.length,
            status: incidents.length > 0 ? 'ALERT' : 'NOMINAL',
            affectedCustomers: incidents.reduce((sum, inc) => sum + inc.affectedPoles * 150, 0),
            incidents,
            transformers: zone?.transformerIds ?? [],
        });
    });
    // Load simulator control
    app.post('/api/telemetry/simulator/load', (req, res) => {
        const { active } = req.body;
        if (active) {
            startLoadSimulator((0, radial_localization_js_1.getRadialNodes)());
            res.json({ success: true, message: 'Load simulator running at 500 msg/sec.' });
        }
        else {
            stopLoadSimulator();
            res.json({ success: true, message: 'Load simulator stopped.' });
        }
    });
    // Planned outage feed
    app.get('/api/telemetry/outages', (_req, res) => {
        res.json(getPlannedOutages());
    });
    // Schedule planned outage (by DT or pincode)
    app.post('/api/telemetry/outages', (req, res) => {
        const { targetType, targetId, durationSec, description } = req.body;
        if (!targetType || !targetId || !durationSec) {
            return res.status(400).json({ error: 'Missing targetType, targetId or durationSec' });
        }
        const dtTargets = (0, pole_registry_js_1.resolveOutageTarget)(targetType, targetId);
        if (dtTargets.length === 0) {
            return res.status(400).json({ error: `Unknown outage target: ${targetId}` });
        }
        const newOutage = {
            id: `OUT_${Date.now()}`,
            targetType,
            targetId,
            startTime: Date.now(),
            endTime: Date.now() + durationSec * 1000,
            description: description || 'Scheduled Grid Maintenance',
        };
        plannedOutages.push(newOutage);
        for (const dtId of dtTargets) {
            (0, radial_localization_js_1.triggerLoadShedding)(dtId, true);
        }
        setTimeout(() => {
            for (const dtId of dtTargets) {
                (0, radial_localization_js_1.triggerLoadShedding)(dtId, false);
            }
            const index = plannedOutages.findIndex(o => o.id === newOutage.id);
            if (index !== -1)
                plannedOutages.splice(index, 1);
        }, durationSec * 1000);
        res.json({ success: true, outage: newOutage, affectedTransformers: dtTargets });
    });
}
