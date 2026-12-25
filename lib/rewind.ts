import type { GeoJSON, Position } from 'geojson';

export default function rewind<T extends GeoJSON | null>(gj: T, outer = false): T {
    if (gj === null) return gj;

    if (gj.type === 'FeatureCollection') {
        for (const feature of gj.features) rewind(feature, outer);
    } else if (gj.type === 'GeometryCollection') {
        for (const geometry of gj.geometries) rewind(geometry, outer);
    } else if (gj.type === 'Feature') {
        rewind(gj.geometry, outer);
    } else if (gj.type === 'Polygon') {
        rewindRings(gj.coordinates, outer);
    } else if (gj.type === 'MultiPolygon') {
        for (const rings of gj.coordinates) rewindRings(rings, outer);
    }

    return gj;
}

function rewindRings(rings: Position[][], outer: boolean): void {
    if (rings.length === 0) return;

    rewindRing(rings[0], outer);
    for (let i = 1; i < rings.length; i++) {
        rewindRing(rings[i], !outer);
    }
}

function rewindRing(ring: Position[], dir: boolean): void {
    let area = 0;
    let err = 0;
    let j = ring.length - 1;
    for (let i = 0; i < ring.length; j = i++) {
        const k = (ring[i][0] - ring[j][0]) * (ring[j][1] + ring[i][1]);
        const m = area + k;
        err += Math.abs(area) >= Math.abs(k) ? area - m + k : k - m + area;
        area = m;
    }
    if (area + err >= 0 !== dir) ring.reverse();
}
