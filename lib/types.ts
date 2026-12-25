import type { EsriDrawingInfo } from './stylejson.js';

export interface EsriSpatialReference {
    wkid?: number;
    latestWkid?: number;
    wkt?: string;
}

export interface EsriExtent {
    xmin: number;
    ymin: number;
    xmax: number;
    ymax: number;
    spatialReference?: EsriSpatialReference;
}

export interface EsriField {
    name: string;
    type: string;
    alias?: string;
    length?: number;
    domain?: unknown;
}

export interface EsriError {
    code?: number;
    message?: string;
    details?: string[] | string;
}

export interface EsriServiceRef {
    name: string;
    type: string;
}

export interface EsriLayerRef {
    id: number;
    name: string;
}

export interface EsriMetadata {
    error?: EsriError;
    version?: string | number;
    currentVersion?: string | number;
    name?: string;
    mapName?: string;
    description?: string;
    serviceDescription?: string;
    copyrightText?: string;
    documentInfo?: { Title?: string };
    capabilities?: string;
    geometryType?: string;
    serviceDataType?: string;
    maxRecordCount?: number;
    minScale?: number;
    maxScale?: number;
    minLOD?: number;
    maxLOD?: number;
    tileInfo?: { lods?: Array<{ level: number }> };
    fields?: EsriField[] | null;
    extent?: EsriExtent | null;
    initialExtent?: EsriExtent | null;
    fullExtent?: EsriExtent | null;
    drawingInfo?: EsriDrawingInfo | null;
    folders?: string[];
    services?: EsriServiceRef[];
    layers?: EsriLayerRef[];
    subLayers?: unknown[];
}

export interface EsriFeatureGeometry {
    rings?: number[][][];
    paths?: number[][][];
    x?: number;
    y?: number;
}

export interface EsriFeature {
    attributes: Record<string, unknown>;
    geometry?: EsriFeatureGeometry | null;
}

export interface EsriQueryResponse {
    error?: EsriError;
    count?: number;
    exceededTransferLimit?: boolean;
    features?: EsriFeature[];
}
