import Geometry from './lib/geometry.js';
import Discovery from './lib/discovery.js';
import Fetch from './lib/fetch.js';
import EventEmitter from 'node:events';
import type { Feature } from 'geojson';
import Err from '@openaddresses/batch-error';
import rewind from './lib/rewind.js';
import Schema from './lib/schema.js';
import TileJSON from './lib/tilejson.js';
import StyleJSON from './lib/stylejson.js';
import type { MapLibreStyle, StyleJSONOptions } from './lib/stylejson.js';
import type { JSONSchema6 } from 'json-schema';

const SUPPORTED = ['FeatureServer', 'MapServer', 'ImageServer'];

export enum EsriDumpConfigApproach {
    BBOX = 'bbox',
    ITER = 'iter',
    TOP_FEATURES_BBOX = 'top_features_bbox',
    TOP_FEATURES_ITER = 'top_features_iter',
}

export enum EsriResourceType {
    FeatureServer = 'FeatureServer',
    MapServer = 'MapServer',
    ImageServer = 'ImageServer'
}

export interface EsriDumpConfigInput {
    approach?: EsriDumpConfigApproach;
    headers?: { [k: string]: string; };
    params?: { [k: string]: string; };
}

export interface EsriDumpConfig {
    approach: EsriDumpConfigApproach;
    headers: { [k: string]: string; };
    params: { [k: string]: string; };
}

export default class EsriDump extends EventEmitter {
    url: URL;
    config: EsriDumpConfig;
    geomType: null | string;
    resourceType: EsriResourceType;

    constructor(url: string, config: EsriDumpConfigInput = {}) {
        super();

        this.url = new URL(url);

        this.config = {
            approach: config.approach || EsriDumpConfigApproach.BBOX,
            headers: config.headers || {},
            params: config.params || {}
        };

        // Validate URL is a "/rest/services/" endpoint
        if (!this.url.pathname.includes('/rest/services/')) throw new Err(400, null, 'Did not recognize ' + url + ' as an ArcGIS /rest/services/ endpoint.');

        this.geomType = null;

        const occurrence = SUPPORTED.map((d) => { return url.lastIndexOf(d); });
        const known = SUPPORTED[occurrence.indexOf(Math.max.apply(null, occurrence))];
        if (known === 'MapServer') this.resourceType = EsriResourceType.MapServer;
        else if (known === 'FeatureServer') this.resourceType = EsriResourceType.FeatureServer;
        else if (known === 'ImageServer') this.resourceType = EsriResourceType.ImageServer;
        else throw new Err(400, null, 'Unknown or unsupported ESRI URL Format');

        this.emit('type', this.resourceType);
    }

    async tilejson(): Promise<ReturnType<typeof TileJSON>> {
        const metadata = await this.#fetchMeta({
            requireGeometry: false,
            requireExtent: true
        });

        return TileJSON(metadata, {
            resourceType: this.resourceType
        });
    }

    async TileJSONFragment(): Promise<ReturnType<typeof TileJSON>> {
        return await this.tilejson();
    }

    async schema(): Promise<JSONSchema6> {
        const metadata = await this.#fetchMeta({
            requireGeometry: false,
            requireExtent: false
        });

        return Schema(metadata);
    }

    async stylejson(opts: StyleJSONOptions = {}): Promise<MapLibreStyle> {
        const metadata = await this.#fetchMeta({
            requireGeometry: false,
            requireExtent: false
        });

        return StyleJSON(metadata, {
            url: this.url.origin + this.url.pathname,
            ...opts
        });
    }

    async discover() {
        try {
            const discover = new Discovery(this.url);
            discover.fetch(this.config);

            discover.on('layer', (layer: any) => {
                this.emit('layer', layer);
            }).on('schema', (schema: JSONSchema6) => {
                this.emit('schema', schema);
            }).on('error', (error: Err) => {
                this.emit('error', error);
            }).on('done', () => {
                this.emit('done');
            });
        } catch (err) {
            this.emit('error', err);
        }
    }

    async fetch(config?: {
        map?: (g: Geometry, f: Feature) => Feature
    }) {
        if (!config) config = {};
        const metadata = await this.#fetchMeta({
            requireGeometry: true,
            requireExtent: false
        });

        try {
            const geom = new Geometry(this.url, metadata);
            geom.fetch(this.config);

            geom.on('feature', (feature: Feature) => {
                feature = rewind(feature) as Feature;
                if (config.map) feature = config.map(geom, feature);
                this.emit('feature', feature);
            }).on('error', (error: Err) => {
                this.emit('error', error);
            }).on('done', () => {
                this.emit('done');
            });
        } catch (err) {
            this.emit('error', err);
        }
    }

    async #fetchMeta(opts: {
        requireGeometry?: boolean,
        requireExtent?: boolean
    } = {
        requireGeometry: true,
        requireExtent: false
    }) {
        const url = new URL(this.url);

        if (process.env.DEBUG) console.error(String(url));
        const res = await Fetch(this.config, url);

        if (!res.ok) this.emit('error', await res.text());

        // TODO: Type Defs
        const metadata: any = await res.json();

        if (metadata.error) {
            return this.emit('error', new Err(400, null, 'Server metadata error: ' + metadata.error.message));
        } else if (opts?.requireGeometry && metadata.capabilities && metadata.capabilities.indexOf('Query') === -1 ) {
            return this.emit('error', new Err(400, null, 'Layer doesn\'t support query operation.'));
        } else if (metadata.folders || metadata.services) {
            let errorMessage = 'Endpoint provided is not a Server resource.\n';
            if (metadata.folders.length > 0) {
                errorMessage += '\nChoose a Layer from a Service in one of these Folders: \n  '
                    + metadata.folders.join('\n  ') + '\n';
            }

            if (metadata.services.length > 0 && Array.isArray(metadata.services)) {
                errorMessage += '\nChoose a Layer from one of these Services: \n  '
                    + metadata.services.map((d: any) => { return d.name; }).join('\n  ') + '\n';
            }

            return this.emit('error', new Err(400, null, errorMessage));
        } else if (metadata.layers) {
            let errorMessage = 'Endpoint provided is not a Server resource.\n';
            if (metadata.layers.length > 0 && Array.isArray(metadata.layers)) {
                errorMessage += '\nChoose one of these Layers: \n  '
                    + metadata.layers.map((d: any) => { return d.name; }).join('\n  ') + '\n';
            }
            return this.emit('error', new Err(400, null, errorMessage));
        } else if (!this.resourceType) {
            return this.emit('error', new Err(400, null, 'Could not determine server type of ' + url));
        }

        this.geomType = metadata.geometryType;

        if (opts?.requireGeometry && !this.geomType) {
            return this.emit('error', new Err(400, null, 'no geometry'));
        } else if (opts?.requireExtent && !metadata.extent && !metadata.initialExtent && !metadata.fullExtent) {
            return this.emit('error', new Err(400, null, 'Layer doesn\'t list an extent.'));
        } else if ('subLayers' in metadata && metadata.subLayers.length > 0) {
            return this.emit('error', new Err(400, null, 'Specified layer has sublayers.'));
        }

        return metadata;
    }
}

export {
    Geometry
}

