"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.faults = exports.tickets = exports.telemetryReadings = exports.links = exports.nodes = void 0;
const pg_core_1 = require("drizzle-orm/pg-core");
// Grid Nodes table
exports.nodes = (0, pg_core_1.pgTable)('nodes', {
    id: (0, pg_core_1.text)('id').primaryKey(),
    name: (0, pg_core_1.text)('name').notNull(),
    type: (0, pg_core_1.text)('type').notNull(), // 'substation', 'transformer', 'consumer'
    status: (0, pg_core_1.text)('status').notNull().default('nominal'), // 'nominal', 'fault', 'tripped'
    voltage: (0, pg_core_1.real)('voltage').notNull().default(230.0),
    current: (0, pg_core_1.real)('current').notNull().default(0.0),
    frequency: (0, pg_core_1.real)('frequency').notNull().default(50.0),
    powerFactor: (0, pg_core_1.real)('power_factor').notNull().default(0.95),
    temperature: (0, pg_core_1.real)('temperature').notNull().default(30.0),
    latitude: (0, pg_core_1.real)('latitude').notNull(),
    longitude: (0, pg_core_1.real)('longitude').notNull(),
    lastUpdated: (0, pg_core_1.timestamp)('last_updated').notNull().defaultNow(),
});
// Grid Links (Transmission Lines) table
exports.links = (0, pg_core_1.pgTable)('links', {
    id: (0, pg_core_1.text)('id').primaryKey(),
    source: (0, pg_core_1.text)('source').notNull().references(() => exports.nodes.id, { onDelete: 'cascade' }),
    target: (0, pg_core_1.text)('target').notNull().references(() => exports.nodes.id, { onDelete: 'cascade' }),
    status: (0, pg_core_1.text)('status').notNull().default('nominal'), // 'nominal', 'fault', 'tripped'
    resistance: (0, pg_core_1.real)('resistance').notNull().default(0.1),
    currentLoad: (0, pg_core_1.real)('current_load').notNull().default(0.0),
});
// Telemetry Readings (Historical Log)
exports.telemetryReadings = (0, pg_core_1.pgTable)('telemetry_readings', {
    id: (0, pg_core_1.serial)('id').primaryKey(),
    nodeId: (0, pg_core_1.text)('node_id').notNull().references(() => exports.nodes.id, { onDelete: 'cascade' }),
    timestamp: (0, pg_core_1.timestamp)('timestamp').notNull().defaultNow(),
    voltage: (0, pg_core_1.real)('voltage').notNull(),
    current: (0, pg_core_1.real)('current').notNull(),
    frequency: (0, pg_core_1.real)('frequency').notNull(),
    powerFactor: (0, pg_core_1.real)('power_factor').notNull(),
    temperature: (0, pg_core_1.real)('temperature').notNull(),
    anomalyScore: (0, pg_core_1.real)('anomaly_score').notNull().default(0.0),
});
// Maintenance Tickets
exports.tickets = (0, pg_core_1.pgTable)('tickets', {
    id: (0, pg_core_1.text)('id').primaryKey(),
    title: (0, pg_core_1.text)('title').notNull(),
    description: (0, pg_core_1.text)('description').notNull(),
    severity: (0, pg_core_1.text)('severity').notNull(), // 'low', 'medium', 'high', 'critical'
    location: (0, pg_core_1.text)('location').notNull(),
    nodeId: (0, pg_core_1.text)('node_id').references(() => exports.nodes.id, { onDelete: 'set null' }),
    linkId: (0, pg_core_1.text)('link_id'),
    status: (0, pg_core_1.text)('status').notNull().default('open'), // 'open', 'dispatched', 'resolved'
    createdAt: (0, pg_core_1.timestamp)('created_at').notNull().defaultNow(),
    resolvedAt: (0, pg_core_1.timestamp)('resolved_at'),
});
// Fault Logs
exports.faults = (0, pg_core_1.pgTable)('faults', {
    id: (0, pg_core_1.text)('id').primaryKey(),
    type: (0, pg_core_1.text)('type').notNull(), // 'short_circuit', 'open_circuit', 'transformer_overheat', 'phase_imbalance'
    location: (0, pg_core_1.text)('location').notNull(), // e.g. "Node N3", "Line L2"
    severity: (0, pg_core_1.text)('severity').notNull(), // 'high', 'critical'
    status: (0, pg_core_1.text)('status').notNull().default('active'), // 'active', 'cleared'
    detectedAt: (0, pg_core_1.timestamp)('detected_at').notNull().defaultNow(),
    clearedAt: (0, pg_core_1.timestamp)('cleared_at'),
});
