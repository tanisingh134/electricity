import { pgTable, text, real, timestamp, serial } from 'drizzle-orm/pg-core';

// Grid Nodes table
export const nodes = pgTable('nodes', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  type: text('type').notNull(), // 'substation', 'transformer', 'consumer'
  status: text('status').notNull().default('nominal'), // 'nominal', 'fault', 'tripped'
  voltage: real('voltage').notNull().default(230.0),
  current: real('current').notNull().default(0.0),
  frequency: real('frequency').notNull().default(50.0),
  powerFactor: real('power_factor').notNull().default(0.95),
  temperature: real('temperature').notNull().default(30.0),
  latitude: real('latitude').notNull(),
  longitude: real('longitude').notNull(),
  lastUpdated: timestamp('last_updated').notNull().defaultNow(),
});

// Grid Links (Transmission Lines) table
export const links = pgTable('links', {
  id: text('id').primaryKey(),
  source: text('source').notNull().references(() => nodes.id, { onDelete: 'cascade' }),
  target: text('target').notNull().references(() => nodes.id, { onDelete: 'cascade' }),
  status: text('status').notNull().default('nominal'), // 'nominal', 'fault', 'tripped'
  resistance: real('resistance').notNull().default(0.1),
  currentLoad: real('current_load').notNull().default(0.0),
});

// Telemetry Readings (Historical Log)
export const telemetryReadings = pgTable('telemetry_readings', {
  id: serial('id').primaryKey(),
  nodeId: text('node_id').notNull().references(() => nodes.id, { onDelete: 'cascade' }),
  timestamp: timestamp('timestamp').notNull().defaultNow(),
  voltage: real('voltage').notNull(),
  current: real('current').notNull(),
  frequency: real('frequency').notNull(),
  powerFactor: real('power_factor').notNull(),
  temperature: real('temperature').notNull(),
  anomalyScore: real('anomaly_score').notNull().default(0.0),
});

// Maintenance Tickets
export const tickets = pgTable('tickets', {
  id: text('id').primaryKey(),
  title: text('title').notNull(),
  description: text('description').notNull(),
  severity: text('severity').notNull(), // 'low', 'medium', 'high', 'critical'
  location: text('location').notNull(),
  nodeId: text('node_id').references(() => nodes.id, { onDelete: 'set null' }),
  linkId: text('link_id'),
  status: text('status').notNull().default('open'), // 'open', 'dispatched', 'resolved'
  createdAt: timestamp('created_at').notNull().defaultNow(),
  resolvedAt: timestamp('resolved_at'),
});

// Fault Logs
export const faults = pgTable('faults', {
  id: text('id').primaryKey(),
  type: text('type').notNull(), // 'short_circuit', 'open_circuit', 'transformer_overheat', 'phase_imbalance'
  location: text('location').notNull(), // e.g. "Node N3", "Line L2"
  severity: text('severity').notNull(), // 'high', 'critical'
  status: text('status').notNull().default('active'), // 'active', 'cleared'
  detectedAt: timestamp('detected_at').notNull().defaultNow(),
  clearedAt: timestamp('cleared_at'),
});
