/**
 * Pole device registry — maps IoT device IDs to GPS coordinates,
 * distribution transformer (DT) feeders, and pincode service areas.
 */

export interface PoleRecord {
  deviceId: string;
  poleId: string;
  name: string;
  latitude: number;
  longitude: number;
  transformerId: string;
  transformerName: string;
  substationId: string;
  pincode: string;
  hasSensor: boolean;
  parentPoleId: string | null;
}

export interface PincodeZone {
  pincode: string;
  label: string;
  latMin: number;
  latMax: number;
  lngMin: number;
  lngMax: number;
  transformerIds: string[];
}

/** Bengaluru service-area pincode bounding boxes */
export const PINCODE_ZONES: PincodeZone[] = [
  {
    pincode: '560001',
    label: 'MG Road / CBD',
    latMin: 12.972,
    latMax: 12.980,
    lngMin: 77.588,
    lngMax: 77.596,
    transformerIds: ['DT_1'],
  },
  {
    pincode: '560078',
    label: 'Kanakapura / JP Nagar',
    latMin: 12.957,
    latMax: 12.972,
    lngMin: 77.588,
    lngMax: 77.596,
    transformerIds: ['DT_2'],
  },
  {
    pincode: '560038',
    label: 'Indiranagar',
    latMin: 12.972,
    latMax: 12.980,
    lngMin: 77.596,
    lngMax: 77.610,
    transformerIds: ['DT_3'],
  },
];

const poleRegistry = new Map<string, PoleRecord>();

export function registerPole(record: PoleRecord): void {
  poleRegistry.set(record.deviceId, record);
}

export function clearRegistry(): void {
  poleRegistry.clear();
}

export function getPole(deviceId: string): PoleRecord | undefined {
  return poleRegistry.get(deviceId);
}

export function getAllPoles(): PoleRecord[] {
  return Array.from(poleRegistry.values());
}

export function getPolesByTransformer(transformerId: string): PoleRecord[] {
  return getAllPoles().filter(p => p.transformerId === transformerId);
}

export function getPolesByPincode(pincode: string): PoleRecord[] {
  const zone = PINCODE_ZONES.find(z => z.pincode === pincode);
  if (!zone) return getAllPoles().filter(p => p.pincode === pincode);
  return getAllPoles().filter(p => zone.transformerIds.includes(p.transformerId));
}

export function getPincodeFromCoords(lat: number, lng: number): string {
  for (const zone of PINCODE_ZONES) {
    if (lat >= zone.latMin && lat <= zone.latMax && lng >= zone.lngMin && lng <= zone.lngMax) {
      return zone.pincode;
    }
  }
  // Fallback heuristic used when coords fall between zones
  if (lng >= 77.596) return '560038';
  if (lat <= 12.972) return '560078';
  return '560001';
}

export function getPincodeZone(pincode: string): PincodeZone | undefined {
  return PINCODE_ZONES.find(z => z.pincode === pincode);
}

export function resolveOutageTarget(
  targetType: 'dt' | 'pincode',
  targetId: string
): string[] {
  if (targetType === 'dt') return [targetId];
  const zone = getPincodeZone(targetId);
  return zone ? zone.transformerIds : [];
}

/** Seed registry from radial grid node definitions */
export function seedFromRadialNodes(
  nodes: Array<{
    id: string;
    name: string;
    type: string;
    parentId: string | null;
    hasSensor: boolean;
    latitude: number;
    longitude: number;
  }>
): void {
  clearRegistry();

  const nodeMap = new Map(nodes.map(n => [n.id, n]));

  const findTransformer = (nodeId: string): { id: string; name: string } | null => {
    let current = nodeMap.get(nodeId);
    while (current) {
      if (current.type === 'dt') return { id: current.id, name: current.name };
      current = current.parentId ? nodeMap.get(current.parentId) : undefined;
    }
    return null;
  };

  const findSubstation = (nodeId: string): string => {
    let current = nodeMap.get(nodeId);
    while (current) {
      if (current.type === 'substation') return current.id;
      current = current.parentId ? nodeMap.get(current.parentId) : undefined;
    }
    return 'BGL_SUB_1';
  };

  for (const node of nodes) {
    if (node.type !== 'pole') continue;

    const dt = findTransformer(node.id);
    const pincode = getPincodeFromCoords(node.latitude, node.longitude);

    registerPole({
      deviceId: node.id,
      poleId: node.id,
      name: node.name,
      latitude: node.latitude,
      longitude: node.longitude,
      transformerId: dt?.id ?? 'UNKNOWN',
      transformerName: dt?.name ?? 'Unknown DT',
      substationId: findSubstation(node.id),
      pincode,
      hasSensor: node.hasSensor,
      parentPoleId: node.parentId,
    });
  }
}
