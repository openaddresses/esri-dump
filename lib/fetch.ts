import type { EsriDumpConfig } from '../index.js';

export interface FetchRequest {
    method?: string;
    headers?: {
        [k: string]: string;
    };
}

export default async function Fetch(
    config: EsriDumpConfig,
    url: URL,
    opts: FetchRequest = {}
): Promise<Response> {
    url = new URL(url);

    for (const param in config.params) url.searchParams.append(param, config.params[param]);

    url.searchParams.append('f', 'json');

    const headers = new Headers();
    headers.set('Accept-Encoding', 'gzip');

    for (const [header, value] of Object.entries({ ...opts.headers, ...config.headers })) {
        headers.set(header, value);
    }

    return (config.fetch ?? fetch)(url, {
        ...opts,
        headers
    });
}

export async function json<T>(res: Response): Promise<T> {
    // oxlint-disable-next-line typescript/no-unsafe-type-assertion
    return await res.json() as T;
}
