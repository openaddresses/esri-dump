import http from 'node:http';
import fs from 'node:fs';

export interface ServerOptions {
    mode: string;
    debug?: boolean;
}

export type Stop = (cb: () => void) => void;

interface Reply {
    data: unknown;
    code?: number;
    header?: Record<string, string>;
}

const server = http.createServer(handleRequest);

let options: ServerOptions | undefined;

if (process.argv[2] === 'start') {
    Server({
        mode: process.argv[3]
    }, (() =>{
        console.log('Server Started');
    }));
}

export default function Server(opts: ServerOptions, cb: (stop: Stop) => void): void {
    if (!opts.mode) { throw new Error('options.mode must be set'); }
    options = opts;

    server.listen(3000, () =>{
        cb(stop);
    });

}

function stop(cb: () => void): void {
    server.close(cb);
}

function reply(name: string): Reply {
    return {
        data: JSON.parse(String(fs.readFileSync(new URL(`./fixtures/${name}.json`, import.meta.url))))
    };
}

const r: Partial<Record<string, Partial<Record<string, Reply>>>> = {
    '/arcgis/rest/services/images/ImageServer?f=json': {
        download: reply('ImageServer_json_Download'),
        noDownload: reply('ImageServer_json_noDownload')
    },
    '/arcgis/rest/services/images/ImageServer/1?f=json': {
        download: reply('ImageServer-1_json_Download')
    },
    '/arcgis/rest/services/images/ImageServer/2?f=json': {
        download: reply('ImageServer-2_json_Download')
    },
    '/arcgis/rest/services/images/ImageServer/3?f=json': {
        download: reply('ImageServer-3_json_Download')
    },
    '/arcgis/rest/services/images/ImageServer/download?rasterIds=1&geometryType=esriGeometryEnvelope&f=json': {
        download: reply('ImageServer-Download-1_json_Download')
    },
    '/arcgis/rest/services/images/ImageServer/download?rasterIds=2&geometryType=esriGeometryEnvelope&f=json': {
        download: reply('ImageServer-Download-2_json_Download')
    }
};

function handleRequest(request: http.IncomingMessage, response: http.ServerResponse): void {
    if (options?.debug) {
        console.log('#', request.url);
    }

    const found = r[request.url ?? '']?.[options?.mode ?? ''];
    if (!found) throw new Error(`${request.url} NOT FOUND`);

    response.writeHead(found.code ?? 200, found.header ?? { 'Content-Type': 'application/json' });
    response.end(JSON.stringify(found.data));
}
