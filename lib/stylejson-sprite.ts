import { createHash } from 'node:crypto';

export type SpriteColor = [number, number, number, number?] | null | undefined;

export interface SpriteImage {
    id: string;
    contentType: string;
    /** Display width in pixels the image must be registered at */
    width: number;
    /** Display height in pixels the image must be registered at */
    height: number;
    /** Base64 encoded image */
    imageData?: string;
    /** Location of the image when the server did not inline it */
    url?: string;
}

export interface SpriteStroke {
    color: SpriteColor;
    width: number;
}

export function spriteHash(...parts: unknown[]): string {
    return createHash('sha1').update(JSON.stringify(parts)).digest('hex').slice(0, 12);
}

function num(value: number): string {
    return String(Math.round(value * 100) / 100);
}

function paint(attr: 'fill' | 'stroke', color: SpriteColor): string {
    if (!color || color[3] === 0) return `${attr}="none"`;
    const [r, g, b, a = 255] = color;
    const opacity = a < 255 ? ` ${attr}-opacity="${num(a / 255)}"` : '';
    return `${attr}="rgb(${r},${g},${b})"${opacity}`;
}

function svg(width: number, height: number, body: string): string {
    const doc = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">${body}</svg>`;
    return Buffer.from(doc).toString('base64');
}

export type MarkerShape = 'circle' | 'square' | 'diamond' | 'triangle' | 'cross' | 'x';

export function markerSprite(
    shape: MarkerShape,
    size: number,
    color: SpriteColor,
    outline: SpriteStroke | undefined,
): SpriteImage {
    const linear = shape === 'cross' || shape === 'x';
    const stroke: SpriteStroke | undefined = outline ?? (linear ? { color, width: 1 } : undefined);
    const strokeWidth = stroke?.width ?? 0;

    const dim = Math.ceil(size + strokeWidth) + 2;
    const c = dim / 2;
    const r = size / 2;

    const style = [
        linear ? 'fill="none"' : paint('fill', color),
        stroke ? `${paint('stroke', stroke.color)} stroke-width="${num(strokeWidth)}"` : '',
    ].join(' ').trim();

    const lo = num(c - r);
    const hi = num(c + r);
    const mid = num(c);
    let body: string;

    switch (shape) {
        case 'circle':
            body = `<circle cx="${mid}" cy="${mid}" r="${num(r)}" ${style}/>`;
            break;
        case 'square':
            body = `<rect x="${lo}" y="${lo}" width="${num(size)}" height="${num(size)}" ${style}/>`;
            break;
        case 'diamond':
            body = `<polygon points="${mid},${lo} ${hi},${mid} ${mid},${hi} ${lo},${mid}" ${style}/>`;
            break;
        case 'triangle':
            body = `<polygon points="${mid},${lo} ${hi},${hi} ${lo},${hi}" ${style}/>`;
            break;
        case 'cross':
            body = `<path d="M${lo},${mid}H${hi}M${mid},${lo}V${hi}" ${style}/>`;
            break;
        case 'x':
            body = `<path d="M${lo},${lo}L${hi},${hi}M${hi},${lo}L${lo},${hi}" ${style}/>`;
            break;
    }

    return {
        id: `esri-marker-${spriteHash(shape, size, color, stroke)}`,
        contentType: 'image/svg+xml',
        width: dim,
        height: dim,
        imageData: svg(dim, dim, body),
    };
}

export type HatchStyle =
    | 'esriSFSHorizontal'
    | 'esriSFSVertical'
    | 'esriSFSCross'
    | 'esriSFSForwardDiagonal'
    | 'esriSFSBackwardDiagonal'
    | 'esriSFSDiagonalCross';

const HATCH_SIZE = 8;

const HATCH_PATHS: Record<HatchStyle, string> = (() => {
    const s = HATCH_SIZE;
    const h = s / 2;
    const horizontal = `M0,${h}H${s}`;
    const vertical = `M${h},0V${s}`;
    const forward = `M0,0L${s},${s}M${-h},${h}L${h},${s + h}M${h},${-h}L${s + h},${h}`;
    const backward = `M0,${s}L${s},0M${-h},${h}L${h},${-h}M${h},${s + h}L${s + h},${h}`;

    return {
        esriSFSHorizontal: horizontal,
        esriSFSVertical: vertical,
        esriSFSCross: horizontal + vertical,
        esriSFSForwardDiagonal: forward,
        esriSFSBackwardDiagonal: backward,
        esriSFSDiagonalCross: forward + backward,
    };
})();

export function isHatch(style: unknown): style is HatchStyle {
    return typeof style === 'string' && style in HATCH_PATHS;
}

export function hatchSprite(style: HatchStyle, color: SpriteColor): SpriteImage {
    const body = `<path d="${HATCH_PATHS[style]}" fill="none" ${paint('stroke', color)} stroke-width="1"/>`;

    return {
        id: `esri-hatch-${spriteHash(style, color)}`,
        contentType: 'image/svg+xml',
        width: HATCH_SIZE,
        height: HATCH_SIZE,
        imageData: svg(HATCH_SIZE, HATCH_SIZE, body),
    };
}
