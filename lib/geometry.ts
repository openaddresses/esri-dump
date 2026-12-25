import EventEmitter from 'node:events';
import Err from '@openaddresses/batch-error';
import rings2geojson from './rings2geojson.js';
import Fetch, { json } from './fetch.js';
import type { Feature, GeoJsonProperties } from 'geojson';
import Schema from './schema.js'
import type { JSONSchema6 } from 'json-schema';
import {
    EsriDumpConfigApproach
} from '../index.js';
import type { EsriDumpConfig } from '../index.js';
import type { EsriFeature, EsriField, EsriMetadata, EsriQueryResponse } from './types.js';

interface Path {
    xmin: number;
    ymin: number;
    xmax: number;
    ymax: number;
}

type QueryResult = EsriQueryResponse & { features: EsriFeature[] };

const ATTEMPTS = 6;

export default class Geometry extends EventEmitter {
    baseUrl: URL;
    geomType: string;
    maxRecords: null | number;
    set: Set<string | number | undefined>;
    oidField: string;
    paths: Path[];
    schema: JSONSchema6;

    constructor(
        url: URL,
        metadata: EsriMetadata
    ) {
        super();

        this.baseUrl = url;

        this.paths = metadata.extent ? [metadata.extent] : [];

        this.geomType = metadata.geometryType ?? '';
        this.maxRecords = typeof metadata.maxRecordCount === 'number' && metadata.maxRecordCount > 0
            ? metadata.maxRecordCount
            : null;
        this.set = new Set();
        this.oidField = Geometry.findOidField(metadata.fields ?? []);
        this.schema = Schema(metadata);
    }

    async fetch(config: EsriDumpConfig): Promise<void> {
        try {
            if (
                config.approach === EsriDumpConfigApproach.BBOX
                    || config.approach === EsriDumpConfigApproach.TOP_FEATURES_BBOX
            ) {
                await this.fetch_bbox(config);
            } else if (config.approach === EsriDumpConfigApproach.ITER
                || config.approach === EsriDumpConfigApproach.TOP_FEATURES_ITER
            ) {
                await this.fetch_iter(config);
            } else {
                throw new Err(400, null, 'Unknown Approach');
            }
        } catch (err) {
            this.emit('error', err);
        }
    }

    async fetch_iter(config: EsriDumpConfig): Promise<void> {
        if (!this.oidField) this.emit('error', new Err(400, null, 'Cannot use iter function as oidField could not be determined'));

        const queryFragment = config.approach === EsriDumpConfigApproach.TOP_FEATURES_ITER ? '/queryTopFeatures' : '/query';

        const countUrl = new URL(String(this.baseUrl) + queryFragment);
        countUrl.searchParams.append('returnCountOnly', 'true');
        if (!config.params.where) countUrl.searchParams.append('where', '1=1');

        if (process.env.DEBUG) console.error(String(countUrl));
        const res = await Fetch(config, countUrl);

        if (!res.ok) {
            this.emit('error', await res.text());
            return;
        }

        const meta = await json<EsriQueryResponse>(res);
        const count = Number(meta.count);
        if (Number.isNaN(count)) {
            this.emit('error', `Unable to determine feature count - ${JSON.stringify(meta)}`);
            return;
        }

        let curr = 0;

        while (curr < count) {
            const url = new URL(String(this.baseUrl) + queryFragment);
            if (!config.params.where) url.searchParams.append('where', '1=1');
            url.searchParams.append('geometryPrecision', '7');
            url.searchParams.append('returnGeometry', 'true');
            url.searchParams.append('outSR', '4326');
            url.searchParams.append('outFields', '*');
            url.searchParams.append('resultOffset', String(curr));

            const data = await this.#query(config, url);
            if (!data) return;

            curr += data.features.length;
            this.#emitFeatures(data.features);
        }

        this.emit('done');
    }

    async fetch_bbox(config: EsriDumpConfig): Promise<void> {
        const queryFragment = config.approach === EsriDumpConfigApproach.TOP_FEATURES_BBOX ? '/queryTopFeatures' : '/query';

        if (this.paths.length === 0) {
            this.emit('error', new Err(400, null, 'No layer extent provided - required for BBOX approach'));
            return;
        }

        while (this.paths.length > 0) {
            const bounds = this.paths.pop();
            if (!bounds) continue;

            const url = new URL(String(this.baseUrl) + queryFragment);
            url.searchParams.append('geometry', [bounds.xmin, bounds.ymin, bounds.xmax, bounds.ymax].join(','));
            url.searchParams.append('geometryType', 'esriGeometryEnvelope');
            url.searchParams.append('spatialRel', 'esriSpatialRelIntersects');
            url.searchParams.append('geometryPrecision', '7');
            url.searchParams.append('returnGeometry', 'true');
            url.searchParams.append('outSR', '4326');
            url.searchParams.append('outFields', '*');

            const data = await this.#query(config, url);
            if (!data) return;

            // Since we can't reliably get the configured maximum result size from the server,
            // assume that the first request will exceed it and use the results length
            // to set the maxRecords value for further requests.
            this.maxRecords ??= data.features.length;

            if (data.exceededTransferLimit || data.features.length === this.maxRecords) {
                // If we get back the maximum number of results, break the
                // bbox up into 4 smaller chunks and request those.
                this.paths.push(...Geometry.splitBbox(bounds));
            } else {
                this.#emitFeatures(data.features);
            }
        }

        this.emit('done');
    }

    /**
     * Request a page of features, retrying when the server answers with an error document
     * Resolves to null once an error has been emitted
     */
    async #query(config: EsriDumpConfig, url: URL): Promise<QueryResult | null> {
        let details: unknown;

        for (let attempt = 0; attempt < ATTEMPTS; attempt++) {
            if (process.env.DEBUG) console.error(String(url));
            const res = await Fetch(config, url);

            if (!res.ok) {
                this.emit('error', await res.text());
                return null;
            }

            const data = await json<EsriQueryResponse | null>(res);

            if (data?.error) {
                details = data.error.details;
                continue;
            }

            if (data?.features) return { ...data, features: data.features };

            this.emit('error', new Err(400, null, data ? `Error with ${String(url)}` : `Data from${String(url)} undefined`));
            return null;
        }

        this.emit('error', `Query of ${String(url)} unsuccessful: ${String(details)}`);
        return null;
    }

    #oid(feature: EsriFeature): string | number | undefined {
        const id = feature.attributes[this.oidField];
        return typeof id === 'string' || typeof id === 'number' ? id : undefined;
    }

    #emitFeatures(features: EsriFeature[]): void {
        for (const feature of features) {
            const id = this.#oid(feature);
            if (this.set.has(id)) continue;
            this.set.add(id);

            try {
                this.emit('feature', this.toGeoJSON(feature));
            } catch (err) {
                // This usually errors if it's an attribute only feature
                if (process.env.DEBUG) console.error('Invalid Feature', feature, err instanceof Error ? err.message : err);
            }
        }
    }

    toGeoJSON(esrifeature: EsriFeature): Feature {
        const id = this.#oid(esrifeature);
        const type = 'Feature';
        const properties: GeoJsonProperties = {};
        const schemaProperties = this.schema.properties ?? {};
        for (const [prop, value] of Object.entries(esrifeature.attributes)) {
            const schema = schemaProperties[prop];

            if (
                typeof schema === 'object'
                && schema.format === 'date-time'
                && (typeof value === 'string' || typeof value === 'number')
                && value !== ''
                && value !== 0
            ) {
                properties[prop] = new Date(value).toISOString();
            } else {
                properties[prop] = value;
            }
        }

        const geometry = esrifeature.geometry;
        if (!geometry) throw new Err(400, null, 'Feature does not have a geometry');

        if (this.geomType === 'esriGeometryPolygon') {
            if (!geometry.rings) throw new Err(400, null, 'Polygon does not have rings');

            return {
                id, type, properties,
                geometry: rings2geojson(geometry.rings)
            };
        } else if (this.geomType === 'esriGeometryPolyline') {
            if (!geometry.paths) throw new Err(400, null, 'Polyline does not have paths');

            return {
                id, type, properties,
                geometry: {
                    type: 'MultiLineString',
                    coordinates: geometry.paths
                }
            };
        } else if (this.geomType === 'esriGeometryPoint') {
            if (typeof geometry.x !== 'number' || typeof geometry.y !== 'number') {
                throw new Err(400, null, 'Point does not have coordinates');
            }

            return {
                id, type, properties,
                geometry: {
                    type: 'Point',
                    coordinates: [geometry.x, geometry.y]
                }
            };
        }

        throw new Err(400, null, `Unsupported geometry type: ${this.geomType}`);
    }

    static splitBbox(bbox: Path): Path[] {
        const halfWidth = (bbox.xmax - bbox.xmin) / 2.0;
        const halfHeight = (bbox.ymax - bbox.ymin) / 2.0;

        return [
            { xmin: bbox.xmin, ymin: bbox.ymin, ymax: bbox.ymin + halfHeight, xmax: bbox.xmin + halfWidth },
            { xmin: bbox.xmin + halfWidth, ymin: bbox.ymin, ymax: bbox.ymin + halfHeight, xmax: bbox.xmax },
            { xmin: bbox.xmin, ymin: bbox.ymin + halfHeight, xmax: bbox.xmin + halfWidth, ymax: bbox.ymax },
            { xmin: bbox.xmin + halfWidth, ymin: bbox.ymin + halfHeight, xmax: bbox.xmax, ymax: bbox.ymax }
        ];
    }

    static findOidField(fields: EsriField[]): string {
        const oidField = fields.find((field) => field.type === 'esriFieldTypeOID');
        if (oidField) return oidField.name;

        for (const name of ['OBJECTID', 'objectid', 'FID', 'ID', 'fid', 'id']) {
            if (fields.some((field) => field.name === name)) return name;
        }

        throw new Err(400, null, 'Could not determine OBJECTID field.');
    }
}
