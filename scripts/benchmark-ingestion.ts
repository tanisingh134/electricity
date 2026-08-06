/**
 * Throughput benchmark for the telemetry ingestion pipeline.
 * Run: npm run benchmark:ingestion
 */
import {
  queueTelemetryBulk,
  processTelemetryBatch,
  getIngestionStats,
} from '../src/services/telemetry-ingestion.js';
import { getRadialNodes } from '../src/services/radial-localization.js';

const TARGET_RATE = 500;       // messages/sec
const DURATION_SEC = 10;
const BATCH_SIZE = 50;
const INTERVAL_MS = 100;       // 50 packets × 10 intervals = 500/sec

function buildBatch(seqStart: number) {
  const nodes = getRadialNodes().filter(n => n.hasSensor);
  const batch = [];

  for (let i = 0; i < BATCH_SIZE; i++) {
    const node = nodes[i % nodes.length];
    const seq = seqStart + i;
    batch.push({
      deviceId: node.id,
      voltage: node.status === 'live' ? 230 + (Math.random() - 0.5) * 5 : 0,
      current: node.status === 'live' ? 15 + (Math.random() - 0.5) * 2 : 0,
      timestamp: Date.now(),
      sequenceNumber: seq,
    });
  }
  return batch;
}

async function main() {
  console.log(`\n⚡ Telemetry Ingestion Benchmark`);
  console.log(`   Target: ${TARGET_RATE} msg/sec for ${DURATION_SEC}s\n`);

  let seqCounter = 0;
  let totalQueued = 0;
  const start = Date.now();
  const end = start + DURATION_SEC * 1000;

  const interval = setInterval(() => {
    if (Date.now() >= end) return;
    seqCounter += BATCH_SIZE;
    const result = queueTelemetryBulk(buildBatch(seqCounter));
    totalQueued += result.accepted;
  }, INTERVAL_MS);

  // Flush hold buffer periodically
  const flushInterval = setInterval(() => {
    void processTelemetryBatch();
  }, 200);

  await new Promise(resolve => setTimeout(resolve, DURATION_SEC * 1000 + 6000));
  clearInterval(interval);
  clearInterval(flushInterval);
  await processTelemetryBatch();

  const stats = getIngestionStats();
  const sendElapsed = DURATION_SEC;
  const ingestRate = Math.round(stats.msgReceived / sendElapsed);

  console.log('Results:');
  console.log(`  Send duration:      ${sendElapsed}s`);
  console.log(`  Messages received:  ${stats.msgReceived}`);
  console.log(`  Messages processed: ${stats.msgProcessed}`);
  console.log(`  Messages applied:   ${stats.msgApplied}`);
  console.log(`  Duplicates dropped: ${stats.duplicatesDropped}`);
  console.log(`  Stale dropped:      ${stats.staleDropped}`);
  console.log(`  OOO reordered:      ${stats.outOfOrderReordered}`);
  console.log(`  Peak throughput:    ${stats.peakThroughputPerSec} msg/sec`);
  console.log(`  Ingest rate:        ${ingestRate} msg/sec`);
  console.log(`  Avg latency:        ${stats.avgProcessingLatencyMs}ms`);

  const passed = stats.peakThroughputPerSec >= TARGET_RATE;
  console.log(`\n${passed ? '✅ PASS' : '❌ FAIL'}: Peak throughput ${passed ? 'met' : 'did not meet'} ${TARGET_RATE} msg/sec target\n`);
  process.exit(passed ? 0 : 1);
}

main().catch(err => {
  console.error(err);
  process.exit(1);
});
