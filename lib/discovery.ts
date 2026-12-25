import EventEmitter from 'node:events';
import type { JSONSchema6 } from 'json-schema';
import Fetch, { json } from './fetch.js';
import type { EsriDumpConfig } from '../index.js';
import Schema from './schema.js';
import type { EsriMetadata, EsriServiceRef } from './types.js';

export interface DiscoveryDocument {
    version?: string,
    collections: object[]
}

export type DiscoveryLayer = EsriMetadata & { schema: JSONSchema6 };

interface InternalService {
    name: string;
    type: string;
    url: URL;
}

export default class Discovery extends EventEmitter {
    baseUrl: URL;
    document: DiscoveryDocument;

    constructor(url: URL) {
        super();

        url.pathname = url.pathname.replace(/\/rest\/services.*/, '/rest/services');
        this.baseUrl = url;

        this.document = {
            version: undefined,
            collections: [],
        }

    }

    async fetch(config: EsriDumpConfig): Promise<DiscoveryDocument> {
        if (process.env.DEBUG) console.error(String(this.baseUrl));
        const res = await Fetch(config, this.baseUrl);
        if (!res.ok) {
            this.emit('error', await res.text());
            return this.document;
        }

        const base = await json<EsriMetadata>(res);

        this.document.version = String(base.version);

        await this.#request(config, base);

        this.emit('done');

        return this.document;
    }

    async #request(config: EsriDumpConfig, base: EsriMetadata): Promise<void> {
        const services = (base.services ?? []).map((service) => this.#service(service));

        services.push(...(await this.#folders(config, base.folders ?? [])));

        for (const service_meta of services) {
            const service = await this.#metadata(config, service_meta.url);
            this.emit('service', service);

            service.layers ??= [];
            for (const layer_meta of service.layers) {
                const url = new URL(service_meta.url)
                url.pathname = `${url.pathname}/${layer_meta.id}`;

                const metadata = await this.#metadata(config, url);
                const layer: DiscoveryLayer = { ...metadata, schema: Schema(metadata) };
                this.emit('layer', layer);
            }
        }
    }

    #service(service: EsriServiceRef): InternalService {
        const url = new URL(this.baseUrl);
        url.pathname = `${url.pathname}/${service.name}/${service.type}`;

        return {
            url,
            name: service.name,
            type: service.type,
        };
    }

    async #metadata(config: EsriDumpConfig, url: URL): Promise<EsriMetadata> {
        if (process.env.DEBUG) console.error(String(url));

        const res = await Fetch(config, url);
        if (!res.ok) {
            this.emit('error', await res.text());
        }

        return json<EsriMetadata>(res);
    }

    async #folders(config: EsriDumpConfig, folders: string[]): Promise<InternalService[]> {
        const services: InternalService[] = [];

        for (const folder of folders) {
            const url = new URL(this.baseUrl);
            url.pathname = `${url.pathname}/${folder}`;
            if (process.env.DEBUG) console.error(String(url));

            const res = await Fetch(config, url);
            if (!res.ok) {
                this.emit('error', await res.text());
                return services;
            }

            const body = await json<EsriMetadata>(res);

            if (Array.isArray(body.folders) && body.folders.length > 0) {
                services.push(...await this.#folders(config, body.folders));
            }

            services.push(...(body.services ?? []).map((service) => this.#service(service)));
        }

        return services;
    }
}
