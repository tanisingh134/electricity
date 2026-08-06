import { db, isPostgresAvailable, initDatabase } from './index.js';
import * as schema from './schema.js';
import { eq, desc } from 'drizzle-orm';

// Mock initial data for in-memory fallback
const INITIAL_NODES = [
  { id: 'SUB_1', name: 'Main Substation Delhi', type: 'substation', status: 'nominal', voltage: 11000, current: 380, frequency: 50.0, powerFactor: 0.98, temperature: 28.5, latitude: 28.6139, longitude: 77.2090, lastUpdated: new Date() },
  
  { id: 'TR_1', name: 'Step-Down Transformer A (North)', type: 'transformer', status: 'nominal', voltage: 415, current: 120, frequency: 50.0, powerFactor: 0.95, temperature: 42.0, latitude: 28.6200, longitude: 77.2000, lastUpdated: new Date() },
  { id: 'TR_2', name: 'Step-Down Transformer B (Central)', type: 'transformer', status: 'nominal', voltage: 415, current: 150, frequency: 50.0, powerFactor: 0.94, temperature: 45.5, latitude: 28.6100, longitude: 77.2200, lastUpdated: new Date() },
  { id: 'TR_3', name: 'Step-Down Transformer C (South)', type: 'transformer', status: 'nominal', voltage: 415, current: 110, frequency: 50.0, powerFactor: 0.96, temperature: 39.0, latitude: 28.6000, longitude: 77.2050, lastUpdated: new Date() },
  
  { id: 'C_1', name: 'Connaught Place Grid Node', type: 'consumer', status: 'nominal', voltage: 230, current: 55, frequency: 50.0, powerFactor: 0.92, temperature: 31.2, latitude: 28.6250, longitude: 77.1950, lastUpdated: new Date() },
  { id: 'C_2', name: 'Karol Bagh Residential Sector', type: 'consumer', status: 'nominal', voltage: 230, current: 48, frequency: 50.0, powerFactor: 0.91, temperature: 30.5, latitude: 28.6220, longitude: 77.2050, lastUpdated: new Date() },
  { id: 'C_3', name: 'Pragati Maidan Commercial complex', type: 'consumer', status: 'nominal', voltage: 230, current: 75, frequency: 50.0, powerFactor: 0.93, temperature: 33.0, latitude: 28.6150, longitude: 77.2250, lastUpdated: new Date() },
  { id: 'C_4', name: 'India Gate Admin Enclave', type: 'consumer', status: 'nominal', voltage: 230, current: 30, frequency: 50.0, powerFactor: 0.95, temperature: 29.8, latitude: 28.6080, longitude: 77.2280, lastUpdated: new Date() },
  { id: 'C_5', name: 'Khan Market Retail Zone', type: 'consumer', status: 'nominal', voltage: 230, current: 45, frequency: 50.0, powerFactor: 0.92, temperature: 32.1, latitude: 28.6050, longitude: 77.2180, lastUpdated: new Date() },
  { id: 'C_6', name: 'Lodi Colony Residential Grid', type: 'consumer', status: 'nominal', voltage: 230, current: 50, frequency: 50.0, powerFactor: 0.91, temperature: 30.0, latitude: 28.5950, longitude: 77.2000, lastUpdated: new Date() },
  { id: 'C_7', name: 'Defense Colony Commercial Node', type: 'consumer', status: 'nominal', voltage: 230, current: 62, frequency: 50.0, powerFactor: 0.93, temperature: 31.8, latitude: 28.5980, longitude: 77.2100, lastUpdated: new Date() }
];

const INITIAL_LINKS = [
  { id: 'L_SUB1_TR1', source: 'SUB_1', target: 'TR_1', status: 'nominal', resistance: 0.05, currentLoad: 120 },
  { id: 'L_SUB1_TR2', source: 'SUB_1', target: 'TR_2', status: 'nominal', resistance: 0.04, currentLoad: 150 },
  { id: 'L_SUB1_TR3', source: 'SUB_1', target: 'TR_3', status: 'nominal', resistance: 0.06, currentLoad: 110 },
  
  { id: 'L_TR1_C1', source: 'TR_1', target: 'C_1', status: 'nominal', resistance: 0.12, currentLoad: 55 },
  { id: 'L_TR1_C2', source: 'TR_1', target: 'C_2', status: 'nominal', resistance: 0.15, currentLoad: 48 },
  
  { id: 'L_TR2_C3', source: 'TR_2', target: 'C_3', status: 'nominal', resistance: 0.10, currentLoad: 75 },
  { id: 'L_TR2_C4', source: 'TR_2', target: 'C_4', status: 'nominal', resistance: 0.18, currentLoad: 30 },
  { id: 'L_TR2_C5', source: 'TR_2', target: 'C_5', status: 'nominal', resistance: 0.14, currentLoad: 45 },
  
  { id: 'L_TR3_C6', source: 'TR_3', target: 'C_6', status: 'nominal', resistance: 0.13, currentLoad: 50 },
  { id: 'L_TR3_C7', source: 'TR_3', target: 'C_7', status: 'nominal', resistance: 0.11, currentLoad: 62 }
];

// In-memory tables
let memoryNodes = JSON.parse(JSON.stringify(INITIAL_NODES));
let memoryLinks = JSON.parse(JSON.stringify(INITIAL_LINKS));
let memoryTelemetry: any[] = [];
let memoryTickets: any[] = [];
let memoryFaults: any[] = [];

// Helper to seed PG DB if empty
export async function seedDatabase() {
  await initDatabase();
  if (!isPostgresAvailable || !db) {
    console.log('📦 Using in-memory grid store (PostgreSQL unavailable).');
    return;
  }
  try {
    const existingNodes = await db.select().from(schema.nodes);
    if (existingNodes.length === 0) {
      console.log('🌱 Seeding nodes and links into PostgreSQL database...');
      await db.insert(schema.nodes).values(INITIAL_NODES);
      await db.insert(schema.links).values(INITIAL_LINKS);
      console.log('🌱 Database seeded successfully!');
    }
  } catch (error) {
    console.error('❌ Failed to seed database:', error);
  }
}

async function queryNodesFromPostgres() {
  if (!isPostgresAvailable || !db) return null;
  try {
    const rows = await db.select().from(schema.nodes);
    if (rows.length === 0) {
      await seedDatabase();
      return await db.select().from(schema.nodes);
    }
    return rows;
  } catch (e) {
    console.error('PostgreSQL query failed, using in-memory nodes.', e);
    return null;
  }
}

async function queryLinksFromPostgres() {
  if (!isPostgresAvailable || !db) return null;
  try {
    const rows = await db.select().from(schema.links);
    if (rows.length === 0) {
      await seedDatabase();
      return await db.select().from(schema.links);
    }
    return rows;
  } catch (e) {
    console.error('PostgreSQL query failed, using in-memory links.', e);
    return null;
  }
}

export async function getNodes() {
  const pgNodes = await queryNodesFromPostgres();
  if (pgNodes && pgNodes.length > 0) return pgNodes;
  return memoryNodes;
}

export async function updateNode(id: string, updates: Partial<typeof schema.nodes.$inferInsert>) {
  const lastUpdated = new Date();
  if (isPostgresAvailable && db) {
    try {
      const result = await db.update(schema.nodes)
        .set({ ...updates, lastUpdated })
        .where(eq(schema.nodes.id, id))
        .returning();
      return result[0];
    } catch (e) {
      console.error('PostgreSQL update failed, using in-memory nodes.', e);
    }
  }
  const idx = memoryNodes.findIndex((n: any) => n.id === id);
  if (idx !== -1) {
    memoryNodes[idx] = { ...memoryNodes[idx], ...updates, lastUpdated };
    return memoryNodes[idx];
  }
  return null;
}

export async function getLinks() {
  const pgLinks = await queryLinksFromPostgres();
  if (pgLinks && pgLinks.length > 0) return pgLinks;
  return memoryLinks;
}

export async function updateLink(id: string, updates: Partial<typeof schema.links.$inferInsert>) {
  if (isPostgresAvailable && db) {
    try {
      const result = await db.update(schema.links)
        .set(updates)
        .where(eq(schema.links.id, id))
        .returning();
      return result[0];
    } catch (e) {
      console.error('PostgreSQL update failed, using in-memory links.', e);
    }
  }
  const idx = memoryLinks.findIndex((l: any) => l.id === id);
  if (idx !== -1) {
    memoryLinks[idx] = { ...memoryLinks[idx], ...updates };
    return memoryLinks[idx];
  }
  return null;
}

export async function addTelemetryReading(reading: typeof schema.telemetryReadings.$inferInsert) {
  const timestamp = new Date();
  if (isPostgresAvailable && db) {
    try {
      const result = await db.insert(schema.telemetryReadings)
        .values({ ...reading, timestamp })
        .returning();
      return result[0];
    } catch (e) {
      console.error('PostgreSQL insert telemetry failed, using in-memory log.', e);
    }
  }
  const newReading = { id: memoryTelemetry.length + 1, ...reading, timestamp };
  memoryTelemetry.push(newReading);
  // Cap in-memory telemetry readings size
  if (memoryTelemetry.length > 500) {
    memoryTelemetry.shift();
  }
  return newReading;
}

export async function getTelemetryReadings(nodeId: string, limit: number = 20) {
  if (isPostgresAvailable && db) {
    try {
      return await db.select()
        .from(schema.telemetryReadings)
        .where(eq(schema.telemetryReadings.nodeId, nodeId))
        .orderBy(desc(schema.telemetryReadings.timestamp))
        .limit(limit);
    } catch (e) {
      console.error('PostgreSQL query telemetry failed, using in-memory log.', e);
    }
  }
  return memoryTelemetry
    .filter(r => r.nodeId === nodeId)
    .sort((a, b) => b.timestamp.getTime() - a.timestamp.getTime())
    .slice(0, limit);
}

export async function getTickets() {
  if (isPostgresAvailable && db) {
    try {
      return await db.select().from(schema.tickets).orderBy(desc(schema.tickets.createdAt));
    } catch (e) {
      console.error('PostgreSQL query tickets failed, using in-memory tickets.', e);
    }
  }
  return [...memoryTickets].sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
}

export async function createTicket(ticket: typeof schema.tickets.$inferInsert) {
  const createdAt = new Date();
  if (isPostgresAvailable && db) {
    try {
      const result = await db.insert(schema.tickets)
        .values({ ...ticket, createdAt })
        .returning();
      return result[0];
    } catch (e) {
      console.error('PostgreSQL insert ticket failed, using in-memory ticket list.', e);
    }
  }
  const newTicket = { ...ticket, createdAt };
  memoryTickets.push(newTicket);
  return newTicket;
}

export async function updateTicket(id: string, status: string) {
  const resolvedAt = status === 'resolved' ? new Date() : null;
  if (isPostgresAvailable && db) {
    try {
      const result = await db.update(schema.tickets)
        .set({ status, resolvedAt })
        .where(eq(schema.tickets.id, id))
        .returning();
      return result[0];
    } catch (e) {
      console.error('PostgreSQL update ticket failed, using in-memory tickets.', e);
    }
  }
  const idx = memoryTickets.findIndex(t => t.id === id);
  if (idx !== -1) {
    memoryTickets[idx] = { ...memoryTickets[idx], status, resolvedAt };
    return memoryTickets[idx];
  }
  return null;
}

export async function getFaults() {
  if (isPostgresAvailable && db) {
    try {
      return await db.select().from(schema.faults).orderBy(desc(schema.faults.detectedAt));
    } catch (e) {
      console.error('PostgreSQL query faults failed, using in-memory faults.', e);
    }
  }
  return [...memoryFaults].sort((a, b) => b.detectedAt.getTime() - a.detectedAt.getTime());
}

export async function createFault(fault: typeof schema.faults.$inferInsert) {
  const detectedAt = new Date();
  if (isPostgresAvailable && db) {
    try {
      const result = await db.insert(schema.faults)
        .values({ ...fault, detectedAt })
        .returning();
      return result[0];
    } catch (e) {
      console.error('PostgreSQL insert fault failed, using in-memory log.', e);
    }
  }
  const newFault = { ...fault, detectedAt };
  memoryFaults.push(newFault);
  return newFault;
}

export async function clearFault(id: string) {
  const clearedAt = new Date();
  if (isPostgresAvailable && db) {
    try {
      const result = await db.update(schema.faults)
        .set({ status: 'cleared', clearedAt })
        .where(eq(schema.faults.id, id))
        .returning();
      return result[0];
    } catch (e) {
      console.error('PostgreSQL clear fault failed, using in-memory faults.', e);
    }
  }
  const idx = memoryFaults.findIndex(f => f.id === id);
  if (idx !== -1) {
    memoryFaults[idx] = { ...memoryFaults[idx], status: 'cleared', clearedAt };
    return memoryFaults[idx];
  }
  return null;
}

export async function resetGrid() {
  if (isPostgresAvailable && db) {
    try {
      await db.update(schema.nodes).set({ status: 'nominal' });
      await db.update(schema.links).set({ status: 'nominal' });
      await db.update(schema.faults).set({ status: 'cleared', clearedAt: new Date() }).where(eq(schema.faults.status, 'active'));
      await db.update(schema.tickets).set({ status: 'resolved', resolvedAt: new Date() }).where(eq(schema.tickets.status, 'open'));
      return { success: true };
    } catch (e) {
      console.error('PostgreSQL reset grid failed, using in-memory reset.', e);
    }
  }
  memoryNodes = JSON.parse(JSON.stringify(INITIAL_NODES));
  memoryLinks = JSON.parse(JSON.stringify(INITIAL_LINKS));
  memoryFaults.forEach(f => {
    if (f.status === 'active') {
      f.status = 'cleared';
      f.clearedAt = new Date();
    }
  });
  memoryTickets.forEach(t => {
    if (t.status === 'open' || t.status === 'dispatched') {
      t.status = 'resolved';
      t.resolvedAt = new Date();
    }
  });
  return { success: true };
}
