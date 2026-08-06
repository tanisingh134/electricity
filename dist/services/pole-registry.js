"use strict";
/**
 * Pole device registry — maps IoT device IDs to GPS coordinates,
 * distribution transformer (DT) feeders, and pincode service areas.
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.PINCODE_ZONES = void 0;
exports.registerPole = registerPole;
exports.clearRegistry = clearRegistry;
exports.getPole = getPole;
exports.getAllPoles = getAllPoles;
exports.getPolesByTransformer = getPolesByTransformer;
exports.getPolesByPincode = getPolesByPincode;
exports.getPincodeFromCoords = getPincodeFromCoords;
exports.getPincodeZone = getPincodeZone;
exports.resolveOutageTarget = resolveOutageTarget;
exports.seedFromRadialNodes = seedFromRadialNodes;
/** Bengaluru service-area pincode bounding boxes */
exports.PINCODE_ZONES = [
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
const poleRegistry = new Map();
function registerPole(record) {
    poleRegistry.set(record.deviceId, record);
}
function clearRegistry() {
    poleRegistry.clear();
}
function getPole(deviceId) {
    return poleRegistry.get(deviceId);
}
function getAllPoles() {
    return Array.from(poleRegistry.values());
}
function getPolesByTransformer(transformerId) {
    return getAllPoles().filter(p => p.transformerId === transformerId);
}
function getPolesByPincode(pincode) {
    const zone = exports.PINCODE_ZONES.find(z => z.pincode === pincode);
    if (!zone)
        return getAllPoles().filter(p => p.pincode === pincode);
    return getAllPoles().filter(p => zone.transformerIds.includes(p.transformerId));
}
function getPincodeFromCoords(lat, lng) {
    for (const zone of exports.PINCODE_ZONES) {
        if (lat >= zone.latMin && lat <= zone.latMax && lng >= zone.lngMin && lng <= zone.lngMax) {
            return zone.pincode;
        }
    }
    // Fallback heuristic used when coords fall between zones
    if (lng >= 77.596)
        return '560038';
    if (lat <= 12.972)
        return '560078';
    return '560001';
}
function getPincodeZone(pincode) {
    return exports.PINCODE_ZONES.find(z => z.pincode === pincode);
}
function resolveOutageTarget(targetType, targetId) {
    if (targetType === 'dt')
        return [targetId];
    const zone = getPincodeZone(targetId);
    return zone ? zone.transformerIds : [];
}
/** Seed registry from radial grid node definitions */
function seedFromRadialNodes(nodes) {
    clearRegistry();
    const nodeMap = new Map(nodes.map(n => [n.id, n]));
    const findTransformer = (nodeId) => {
        let current = nodeMap.get(nodeId);
        while (current) {
            if (current.type === 'dt')
                return { id: current.id, name: current.name };
            current = current.parentId ? nodeMap.get(current.parentId) : undefined;
        }
        return null;
    };
    const findSubstation = (nodeId) => {
        let current = nodeMap.get(nodeId);
        while (current) {
            if (current.type === 'substation')
                return current.id;
            current = current.parentId ? nodeMap.get(current.parentId) : undefined;
        }
        return 'BGL_SUB_1';
    };
    for (const node of nodes) {
        if (node.type !== 'pole')
            continue;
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
