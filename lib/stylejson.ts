import {
    Unsupported,
    arcadeField,
    parseArcadeLabel,
    parseSimpleLabel,
    parseTemplateLabel,
    parseWhere,
} from './stylejson-expression.js';
import type { Expr } from './stylejson-expression.js';
import { hatchSprite, isHatch, markerSprite, spriteHash } from './stylejson-sprite.js';
import type { MarkerShape, SpriteImage, SpriteStroke } from './stylejson-sprite.js';
import type { EsriMetadata } from './types.js';

export type { SpriteImage } from './stylejson-sprite.js';

// ESRI Color: [R, G, B, A] where A is 0-255
export type EsriColor = [number, number, number, number];

export interface EsriOutline {
    type?: 'esriSLS';
    style?: EsriSimpleLineStyle;
    color?: EsriColor | null;
    width?: number;
}

export type EsriSimpleMarkerStyle =
    | 'esriSMSCircle'
    | 'esriSMSCross'
    | 'esriSMSDiamond'
    | 'esriSMSSquare'
    | 'esriSMSX'
    | 'esriSMSTriangle';

export type EsriSimpleLineStyle =
    | 'esriSLSSolid'
    | 'esriSLSDash'
    | 'esriSLSDashDot'
    | 'esriSLSDashDotDot'
    | 'esriSLSDot'
    | 'esriSLSLongDash'
    | 'esriSLSLongDashDot'
    | 'esriSLSNull'
    | 'esriSLSShortDash'
    | 'esriSLSShortDashDot'
    | 'esriSLSShortDashDotDot'
    | 'esriSLSShortDot';

export type EsriSimpleFillStyle =
    | 'esriSFSSolid'
    | 'esriSFSBackwardDiagonal'
    | 'esriSFSCross'
    | 'esriSFSDiagonalCross'
    | 'esriSFSForwardDiagonal'
    | 'esriSFSHorizontal'
    | 'esriSFSNull'
    | 'esriSFSVertical';

export interface EsriSimpleMarkerSymbol {
    type: 'esriSMS';
    style?: EsriSimpleMarkerStyle;
    color?: EsriColor | null;
    size?: number;
    angle?: number;
    xoffset?: number;
    yoffset?: number;
    outline?: EsriOutline | null;
}

export interface EsriSimpleLineSymbol {
    type: 'esriSLS';
    style?: EsriSimpleLineStyle;
    color?: EsriColor | null;
    width?: number;
}

export interface EsriSimpleFillSymbol {
    type: 'esriSFS';
    style?: EsriSimpleFillStyle;
    color?: EsriColor | null;
    outline?: EsriOutline | null;
}

export interface EsriPictureMarkerSymbol {
    type: 'esriPMS';
    url?: string;
    imageData?: string;
    contentType?: string;
    width?: number;
    height?: number;
    angle?: number;
    xoffset?: number;
    yoffset?: number;
}

export interface EsriPictureFillSymbol {
    type: 'esriPFS';
    url?: string;
    imageData?: string;
    contentType?: string;
    width?: number;
    height?: number;
    xoffset?: number;
    yoffset?: number;
    xscale?: number;
    yscale?: number;
    outline?: EsriOutline | null;
}

export interface EsriTextSymbol {
    type: 'esriTS';
    color?: EsriColor | null;
    backgroundColor?: EsriColor | null;
    borderLineColor?: EsriColor | null;
    borderLineSize?: number | null;
    verticalAlignment?: 'baseline' | 'top' | 'middle' | 'bottom';
    horizontalAlignment?: 'left' | 'right' | 'center' | 'justify';
    rightToLeft?: boolean;
    angle?: number;
    xoffset?: number;
    yoffset?: number;
    kerning?: boolean;
    haloColor?: EsriColor | null;
    haloSize?: number | null;
    font?: EsriFont;
}

export interface EsriFont {
    family?: string;
    size?: number;
    style?: 'italic' | 'normal' | 'oblique';
    weight?: 'bold' | 'bolder' | 'lighter' | 'normal';
    decoration?: 'line-through' | 'underline' | 'none';
}

export type EsriSymbol =
    | EsriSimpleMarkerSymbol
    | EsriSimpleLineSymbol
    | EsriSimpleFillSymbol
    | EsriPictureMarkerSymbol
    | EsriPictureFillSymbol
    | EsriTextSymbol;

export interface EsriVisualVariableStop {
    value: number;
    color?: EsriColor;
    size?: number;
    transparency?: number;
}

export interface EsriVisualVariable {
    type: 'colorInfo' | 'sizeInfo' | 'transparencyInfo' | 'rotationInfo';
    field?: string | null;
    valueExpression?: string | null;
    normalizationField?: string | null;
    stops?: EsriVisualVariableStop[] | null;
    target?: string | null;
    expression?: string | null;
    valueUnit?: string | null;
    minSize?: unknown;
    maxSize?: unknown;
    minDataValue?: number | null;
    maxDataValue?: number | null;
    rotationType?: 'geographic' | 'arithmetic';
}

interface EsriRendererBase {
    visualVariables?: EsriVisualVariable[] | null;
    rotationType?: 'geographic' | 'arithmetic';
    rotationExpression?: string | null;
    backgroundFillSymbol?: EsriSymbol | null;
    valueExpression?: string | null;
}

export interface EsriSimpleRenderer extends EsriRendererBase {
    type: 'simple';
    symbol?: EsriSymbol | null;
    label?: string;
    description?: string;
}

export interface EsriUniqueValueInfo {
    symbol?: EsriSymbol | null;
    value: string | number;
    label?: string;
    description?: string;
}

export interface EsriUniqueValueGroup {
    heading?: string;
    classes?: Array<{
        symbol?: EsriSymbol | null;
        label?: string;
        values?: string[][];
    }>;
}

export interface EsriUniqueValueRenderer extends EsriRendererBase {
    type: 'uniqueValue';
    field1?: string | null;
    field2?: string | null;
    field3?: string | null;
    fieldDelimiter?: string;
    defaultSymbol?: EsriSymbol | null;
    defaultLabel?: string;
    uniqueValueInfos?: EsriUniqueValueInfo[] | null;
    uniqueValueGroups?: EsriUniqueValueGroup[] | null;
}

export interface EsriClassBreakInfo {
    classMinValue?: number;
    classMaxValue: number;
    symbol?: EsriSymbol | null;
    label?: string;
    description?: string;
}

export interface EsriClassBreaksRenderer extends EsriRendererBase {
    type: 'classBreaks';
    field?: string | null;
    classificationMethod?: string;
    normalizationType?: string;
    normalizationField?: string | null;
    normalizationTotal?: number | null;
    minValue?: number;
    defaultSymbol?: EsriSymbol | null;
    defaultLabel?: string;
    classBreakInfos?: EsriClassBreakInfo[] | null;
}

export interface EsriHeatmapRenderer {
    type: 'heatmap';
    field?: string | null;
    radius?: number;
    blurRadius?: number;
    colorStops?: Array<{ ratio: number; color: EsriColor }> | null;
}

export type EsriRenderer =
    | EsriSimpleRenderer
    | EsriUniqueValueRenderer
    | EsriClassBreaksRenderer
    | EsriHeatmapRenderer;

export interface EsriLabelingInfo {
    labelPlacement?: string;
    labelExpression?: string | null;
    labelExpressionInfo?: { expression?: string; value?: string } | null;
    deconflictionStrategy?: string;
    useCodedValues?: boolean;
    symbol?: EsriTextSymbol | null;
    minScale?: number;
    maxScale?: number;
    where?: string | null;
}

export interface EsriDrawingInfo {
    renderer?: EsriRenderer | null;
    transparency?: number;
    labelingInfo?: EsriLabelingInfo[] | null;
}

export interface MapLibreStyle {
    version: 8;
    name?: string;
    metadata?: Record<string, unknown>;
    sources: Record<string, unknown>;
    layers: MapLibreLayer[];
    sprite?: string;
    glyphs?: string;
}

export interface MapLibreLayer {
    id: string;
    type: 'circle' | 'line' | 'fill' | 'symbol' | 'heatmap';
    source: string;
    'source-layer'?: string;
    filter?: unknown;
    minzoom?: number;
    maxzoom?: number;
    paint?: Record<string, unknown>;
    layout?: Record<string, unknown>;
}

export interface StyleJSONOptions {
    /** Source name used by the generated layers (default: `esri`) */
    source?: string;
    /** Vector tile layer name the generated layers read from (default: `out`) */
    sourceLayer?: string;
    /** Tile URL templates to set on the source */
    tiles?: string[];
    /** Layer URL, used to locate picture symbols the server did not inline */
    url?: string;
    /** Map an ESRI font to a `text-font` fontstack, for styles that set a glyphs URL */
    fontstack?: (font: EsriFont) => string[];
}

const TRANSPARENT = 'rgba(0,0,0,0)';

// Scale denominator of web mercator zoom 0 with 256px tiles at 96 DPI
const SCALE_ZOOM_0 = 591657527.591555;

function round(n: number, places = 3): number {
    const factor = 10 ** places;
    return Math.round(n * factor) / factor;
}

function present(value: unknown): boolean {
    return typeof value === 'object' && value !== null;
}

function ptToPx(pt: number): number {
    return round(pt * 4 / 3, 2);
}

function visible(color?: EsriColor | null): color is EsriColor {
    return Array.isArray(color) && color.length >= 3 && color[3] !== 0;
}

function rgba(color?: EsriColor | null): string {
    if (!Array.isArray(color) || color.length < 3) return TRANSPARENT;
    const [r, g, b] = color;
    const a = color.length > 3 ? color[3] : 255;
    return `rgba(${r},${g},${b},${round(a / 255)})`;
}

function same(a: unknown, b: unknown): boolean {
    return JSON.stringify(a) === JSON.stringify(b);
}

/**
 * MapLibre zoom levels are one less than the equivalent 256px tile zoom
 */
function scaleToZoom(scale: number): number {
    const zoom = Math.log2(SCALE_ZOOM_0 / scale) - 1;
    return Math.min(24, Math.max(0, round(zoom, 2)));
}

interface ZoomRange {
    minzoom?: number;
    maxzoom?: number;
}

function zoomRange(minScale: unknown, maxScale: unknown, within: ZoomRange = {}): ZoomRange {
    const range: ZoomRange = { ...within };

    if (typeof minScale === 'number' && minScale > 0) {
        const zoom = scaleToZoom(minScale);
        if (zoom > (range.minzoom ?? 0)) range.minzoom = zoom;
    }

    if (typeof maxScale === 'number' && maxScale > 0) {
        const zoom = scaleToZoom(maxScale);
        if (zoom < (range.maxzoom ?? 24)) range.maxzoom = zoom;
    }

    return range;
}

class Context {
    source: string;
    sourceLayer: string;
    opts: StyleJSONOptions;
    geometry?: string;
    opacity: number;
    zoom: ZoomRange;
    sprites: SpriteImage[] = [];
    warnings: string[] = [];
    fields = new Map<string, string>();

    constructor(metadata: EsriMetadata | null | undefined, opts: StyleJSONOptions) {
        this.opts = opts;
        this.source = opts.source || 'esri';
        this.sourceLayer = opts.sourceLayer || 'out';
        this.geometry = metadata?.geometryType;
        this.zoom = zoomRange(metadata?.minScale, metadata?.maxScale);

        const transparency = metadata?.drawingInfo?.transparency;
        this.opacity = typeof transparency === 'number' && transparency > 0
            ? round(1 - Math.min(transparency, 100) / 100)
            : 1;

        if (Array.isArray(metadata?.fields)) {
            for (const field of metadata.fields) {
                if (typeof field?.name === 'string') this.fields.set(field.name.toLowerCase(), field.name);
            }
        }
    }

    field = (name: string): string => {
        return this.fields.get(name.toLowerCase())
            ?? this.fields.get(name.slice(name.lastIndexOf('.') + 1).toLowerCase())
            ?? name;
    };

    warn(message: string): void {
        if (!this.warnings.includes(message)) this.warnings.push(message);
    }

    sprite(image: SpriteImage): string {
        if (!this.sprites.some((sprite) => sprite.id === image.id)) this.sprites.push(image);
        return image.id;
    }

    base(id: string, filter: Expr = true): Omit<MapLibreLayer, 'type'> {
        return {
            id,
            source: this.source,
            'source-layer': this.sourceLayer,
            ...(filter === true ? {} : { filter }),
            ...this.zoom,
        };
    }
}

// Dash patterns in multiples of the line width
const DASH_PATTERNS: Record<string, number[] | undefined> = {
    esriSLSDash: [4, 3],
    esriSLSDot: [1, 3],
    esriSLSDashDot: [4, 3, 1, 3],
    esriSLSDashDotDot: [8, 3, 1, 3, 1, 3],
    esriSLSLongDash: [8, 3],
    esriSLSLongDashDot: [8, 3, 1, 3],
    esriSLSShortDash: [4, 1],
    esriSLSShortDot: [1, 1],
    esriSLSShortDashDot: [4, 1, 1, 1],
    esriSLSShortDashDotDot: [4, 1, 1, 1, 1, 1],
};

const MARKER_SHAPES: Record<string, MarkerShape> = {
    esriSMSCircle: 'circle',
    esriSMSSquare: 'square',
    esriSMSDiamond: 'diamond',
    esriSMSTriangle: 'triangle',
    esriSMSCross: 'cross',
    esriSMSX: 'x',
};

// =====================================================================
// Symbols ➜ drawable parts
// =====================================================================

interface CirclePart {
    kind: 'circle';
    group: string;
    color: string;
    radius: number;
    strokeColor: string;
    strokeWidth: number;
    translate: [number, number];
}

interface IconPart {
    kind: 'icon';
    group: string;
    image: string;
    width: number;
    rotate: number;
    offset: [number, number];
}

interface LinePart {
    kind: 'line';
    group: string;
    outline: boolean;
    color: string;
    width: number;
    dash?: number[];
}

interface FillPart {
    kind: 'fill';
    group: string;
    color: string;
}

interface PatternPart {
    kind: 'pattern';
    group: string;
    image: string;
}

type Part = CirclePart | IconPart | LinePart | FillPart | PatternPart;

const GROUP_ORDER = ['fill', 'pattern', 'outline', 'line', 'circle', 'icon'];

function groupKind(group: string): string {
    return group.split('|')[0];
}

function linePart(line: EsriOutline | EsriSimpleLineSymbol | null | undefined, outline: boolean): LinePart | undefined {
    if (!line || line.style === 'esriSLSNull' || !visible(line.color)) return undefined;

    const width = ptToPx(line.width ?? 1);
    if (width <= 0) return undefined;

    const dash = DASH_PATTERNS[line.style || 'esriSLSSolid'];

    return {
        kind: 'line',
        group: `${outline ? 'outline' : 'line'}|${dash ? dash.join(',') : ''}`,
        outline,
        color: rgba(line.color),
        width,
        dash,
    };
}

function offset(symbol: { xoffset?: number; yoffset?: number }): [number, number] {
    // ESRI offsets are positive up, MapLibre offsets are positive down
    return [ptToPx(symbol.xoffset ?? 0), -ptToPx(symbol.yoffset ?? 0) || 0];
}

function rotation(symbol: { angle?: number }): number {
    // ESRI angles are counter-clockwise, MapLibre rotation is clockwise
    return -(symbol.angle ?? 0) || 0;
}

function scaleFactor(value?: number): number {
    return typeof value === 'number' && value !== 0 ? value : 1;
}

function pictureSprite(ctx: Context, symbol: EsriPictureMarkerSymbol | EsriPictureFillSymbol): SpriteImage | undefined {
    const scale = symbol.type === 'esriPFS'
        ? [scaleFactor(symbol.xscale), scaleFactor(symbol.yscale)]
        : [1, 1];

    const image: SpriteImage = {
        id: '',
        contentType: symbol.contentType || 'image/png',
        width: ptToPx((symbol.width ?? 12) * scale[0]),
        height: ptToPx((symbol.height ?? 12) * scale[1]),
    };

    if (symbol.imageData) {
        image.imageData = symbol.imageData;
    } else if (symbol.url && /^https?:\/\//.test(symbol.url)) {
        image.url = symbol.url;
    } else if (symbol.url && ctx.opts.url) {
        image.url = `${ctx.opts.url.replace(/\/+$/, '')}/images/${symbol.url}`;
    } else {
        ctx.warn('Picture symbol has no imageData and no layer url was provided to resolve it');
        return undefined;
    }

    const name = symbol.url && /^[\w.-]+$/.test(symbol.url)
        ? symbol.url
        : spriteHash(symbol.imageData || symbol.url);

    image.id = `esri-${name}-${spriteHash(image.width, image.height)}`;

    return image;
}

function markerParts(ctx: Context, symbol: EsriSimpleMarkerSymbol): Part[] {
    const size = ptToPx(symbol.size ?? 12);
    const outline = linePart(symbol.outline, true);

    let shape = MARKER_SHAPES[symbol.style || 'esriSMSCircle'];
    if (!shape) {
        ctx.warn(`Marker style ${symbol.style} is drawn as a circle`);
        shape = 'circle';
    }

    // MapLibre circle layers draw a circle on every vertex of a polygon
    if (shape === 'circle' && ctx.geometry !== 'esriGeometryPolygon') {
        return [{
            kind: 'circle',
            group: 'circle',
            color: rgba(symbol.color),
            radius: round((symbol.size ?? 12) * 2 / 3, 2),
            strokeColor: outline ? outline.color : TRANSPARENT,
            strokeWidth: outline ? outline.width : 0,
            translate: offset(symbol),
        }];
    }

    const stroke: SpriteStroke | undefined = outline
        ? { color: symbol.outline?.color, width: outline.width }
        : undefined;

    const image = markerSprite(shape, size, symbol.color, stroke);

    return [{
        kind: 'icon',
        group: 'icon',
        image: ctx.sprite(image),
        width: image.width,
        rotate: rotation(symbol),
        offset: offset(symbol),
    }];
}

function symbolParts(ctx: Context, symbol: EsriSymbol | null | undefined): Part[] {
    if (!symbol || typeof symbol !== 'object') return [];

    switch (symbol.type) {
        case 'esriSMS':
            return markerParts(ctx, symbol);
        case 'esriSLS': {
            const line = linePart(symbol, false);
            return line ? [line] : [];
        }
        case 'esriSFS': {
            const parts: Part[] = [];

            if (isHatch(symbol.style)) {
                if (visible(symbol.color)) {
                    parts.push({
                        kind: 'pattern',
                        group: 'pattern',
                        image: ctx.sprite(hatchSprite(symbol.style, symbol.color)),
                    });
                }
            } else if (symbol.style !== 'esriSFSNull' && visible(symbol.color)) {
                parts.push({ kind: 'fill', group: 'fill', color: rgba(symbol.color) });
            }

            const outline = linePart(symbol.outline, true);
            if (outline) parts.push(outline);
            return parts;
        }
        case 'esriPMS': {
            const image = pictureSprite(ctx, symbol);
            if (!image) return [];

            return [{
                kind: 'icon',
                group: 'icon',
                image: ctx.sprite(image),
                width: image.width,
                rotate: rotation(symbol),
                offset: offset(symbol),
            }];
        }
        case 'esriPFS': {
            const parts: Part[] = [];
            const image = pictureSprite(ctx, symbol);
            if (image) parts.push({ kind: 'pattern', group: 'pattern', image: ctx.sprite(image) });

            const outline = linePart(symbol.outline, true);
            if (outline) parts.push(outline);
            return parts;
        }
        case 'esriTS':
            ctx.warn(`Unsupported symbol type ${symbol.type}`);
            return [];
        default:
            ctx.warn(`Unsupported symbol type ${String((symbol as { type?: unknown }).type)}`);
            return [];
    }
}

// =====================================================================
// Renderers ➜ classifiers
// =====================================================================

/**
 * Selects between one output per renderer class, with `fallback` used for
 * features that match no class
 */
interface Classifier {
    symbols: Array<EsriSymbol | null | undefined>;
    fallback?: EsriSymbol | null;
    pick(outputs: Expr[], fallback: Expr): Expr;
}

function simpleClassifier(symbol: EsriSymbol | null | undefined): Classifier {
    return {
        symbols: [symbol],
        pick: (outputs) => outputs[0],
    };
}

interface NumericValue {
    value: Expr;
    guard: Expr;
}

function isNumber(expr: Expr): Expr {
    return ['==', ['typeof', expr], 'number'];
}

function numericValue(
    ctx: Context,
    field: string,
    normalizationField?: string | null,
    normalizationType?: string,
    normalizationTotal?: number | null,
): NumericValue {
    const get: Expr = ['get', ctx.field(field)];

    if (normalizationField && (!normalizationType || normalizationType === 'esriNormalizeByField')) {
        const by: Expr = ['get', ctx.field(normalizationField)];
        return {
            value: ['/', get, by],
            guard: ['all', isNumber(get), isNumber(by), ['!=', by, 0]],
        };
    }

    if (normalizationType === 'esriNormalizeByLog') {
        return { value: ['log10', get], guard: ['all', isNumber(get), ['>', get, 0]] };
    }

    if (normalizationType === 'esriNormalizeByPercentOfTotal' && typeof normalizationTotal === 'number' && normalizationTotal !== 0) {
        return { value: ['*', ['/', get, normalizationTotal], 100], guard: isNumber(get) };
    }

    return { value: get, guard: isNumber(get) };
}

function uniqueValueInfos(renderer: EsriUniqueValueRenderer, delimiter: string): EsriUniqueValueInfo[] {
    if (Array.isArray(renderer.uniqueValueInfos) && renderer.uniqueValueInfos.length > 0) {
        return renderer.uniqueValueInfos;
    }

    const infos: EsriUniqueValueInfo[] = [];
    for (const group of renderer.uniqueValueGroups ?? []) {
        for (const cls of group.classes ?? []) {
            for (const values of cls.values ?? []) {
                infos.push({ symbol: cls.symbol, value: values.join(delimiter) });
            }
        }
    }
    return infos;
}

function uniqueValueClassifier(ctx: Context, renderer: EsriUniqueValueRenderer): Classifier {
    const delimiter = renderer.fieldDelimiter || ',';
    const infos = uniqueValueInfos(renderer, delimiter).filter((info) => present(info) && info.value !== undefined);

    let fields = [renderer.field1, renderer.field2, renderer.field3]
        .filter((field): field is string => typeof field === 'string' && field.length > 0);

    if (fields.length === 0) {
        const field = arcadeField(renderer.valueExpression);

        if (!field) {
            ctx.warn('Unique value renderer is driven by an Arcade expression; all features use a single symbol');
            return simpleClassifier(renderer.defaultSymbol ?? infos[0]?.symbol);
        }

        fields = [field];
    }

    // Values are compared as strings as ESRI serialises numeric values as strings
    let key: Expr;
    if (fields.length === 1) {
        key = ['to-string', ['get', ctx.field(fields[0])]];
    } else {
        const concat: Expr[] = ['concat'];
        fields.forEach((field, i) => {
            if (i > 0) concat.push(delimiter);
            concat.push(['get', ctx.field(field)]);
        });
        key = concat;
    }

    const seen = new Set<string>();
    const classes: Array<{ label: string; info: EsriUniqueValueInfo }> = [];

    for (const info of infos) {
        const raw = String(info.value);
        const label = (fields.length === 1 ? [raw] : raw.split(delimiter))
            .map((value) => value === '<Null>' ? '' : value)
            .join(delimiter);

        if (seen.has(label)) continue;
        seen.add(label);
        classes.push({ label, info });
    }

    return {
        symbols: classes.map((cls) => cls.info.symbol),
        fallback: renderer.defaultSymbol,
        pick(outputs, fallback) {
            const branches = new Map<string, { output: Expr; labels: string[] }>();

            classes.forEach((cls, i) => {
                if (same(outputs[i], fallback)) return;
                const id = JSON.stringify(outputs[i]);
                const branch = branches.get(id) ?? { output: outputs[i], labels: [] };
                branches.set(id, branch);
                branch.labels.push(cls.label);
            });

            if (branches.size === 0) return fallback;

            const expr: Expr[] = ['match', key];
            for (const branch of branches.values()) {
                expr.push(branch.labels.length === 1 ? branch.labels[0] : branch.labels, branch.output);
            }
            expr.push(fallback);
            return expr;
        },
    };
}

function classBreaksClassifier(ctx: Context, renderer: EsriClassBreaksRenderer): Classifier {
    const infos = (renderer.classBreakInfos ?? [])
        .filter((info) => present(info) && typeof info.classMaxValue === 'number')
        .toSorted((a, b) => a.classMaxValue - b.classMaxValue);

    const field = renderer.field || arcadeField(renderer.valueExpression);

    if (!field) {
        ctx.warn('Class breaks renderer is driven by an Arcade expression; all features use a single symbol');
        return simpleClassifier(renderer.defaultSymbol ?? infos[0]?.symbol);
    }

    const { value, guard } = numericValue(
        ctx,
        field,
        renderer.normalizationField,
        renderer.normalizationType,
        renderer.normalizationTotal,
    );

    const lower = typeof renderer.minValue === 'number' ? renderer.minValue : infos[0]?.classMinValue;

    return {
        symbols: infos.map((info) => info.symbol),
        fallback: renderer.defaultSymbol,
        pick(outputs, fallback) {
            // A class covers (previous max, max], the first class also includes its lower bound
            let branches: Array<{ test: Expr; output: Expr }> = [];

            if (typeof lower === 'number' && lower > Number.MIN_SAFE_INTEGER) {
                branches.push({ test: ['<', value, lower], output: fallback });
            }

            // An unbounded final class takes every remaining value
            let rest = fallback;

            infos.forEach((info, i) => {
                const min = info.classMinValue;
                if (i > 0 && typeof min === 'number' && min > infos[i - 1].classMaxValue) {
                    branches.push({ test: ['<', value, min], output: fallback });
                }

                if (i === infos.length - 1 && info.classMaxValue >= Number.MAX_SAFE_INTEGER) {
                    rest = outputs[i];
                } else {
                    branches.push({ test: ['<=', value, info.classMaxValue], output: outputs[i] });
                }
            });

            branches = branches.filter((branch, i) => {
                const next = i + 1 < branches.length ? branches[i + 1].output : rest;
                return !same(branch.output, next);
            });

            if (branches.length === 0 && same(rest, fallback)) return fallback;

            const expr: Expr[] = ['case', ['!', guard], fallback];
            for (const branch of branches) expr.push(branch.test, branch.output);
            expr.push(rest);
            return expr;
        },
    };
}

// =====================================================================
// Visual variables
// =====================================================================

interface VisualVariables {
    color?: (base: Expr) => Expr;
    /** Size in pixels multiplied by `factor` */
    resize?: (base: Expr, factor: number) => Expr;
    opacity?: (base: number) => Expr;
    rotation?: (base: Expr) => Expr;
}

function interpolate(value: Expr, stops: Array<[number, Expr]>): Expr[] | undefined {
    const sorted = stops
        .filter(([stop]) => typeof stop === 'number' && Number.isFinite(stop))
        .toSorted((a, b) => a[0] - b[0])
        .filter(([stop], i, all) => i === 0 || stop !== all[i - 1][0]);

    if (sorted.length === 0) return undefined;

    return ['interpolate', ['linear'], value, ...sorted.flat()];
}

function rotationVariable(ctx: Context, field: string, type?: string): (base: Expr) => Expr {
    const get: Expr = ['get', ctx.field(field)];
    // geographic: clockwise from north, arithmetic: counter-clockwise from east
    const rotate: Expr = type === 'arithmetic' ? ['-', 90, get] : get;

    return (base) => ['case', isNumber(get), base === 0 ? rotate : ['+', base, rotate], base];
}

function visualVariables(ctx: Context, renderer: EsriRendererBase): VisualVariables {
    const vars: VisualVariables = {};

    for (const variable of renderer.visualVariables ?? []) {
        if (!present(variable)) continue;

        if (!variable.field) {
            ctx.warn(`Visual variable ${variable.type} is driven by an expression and was ignored`);
            continue;
        }

        const { value, guard } = numericValue(ctx, variable.field, variable.normalizationField);
        const stops = Array.isArray(variable.stops) ? variable.stops : [];

        if (variable.type === 'colorInfo') {
            const expr = interpolate(value, stops.map((stop) => [stop.value, rgba(stop.color)]));
            if (expr) vars.color = (base) => ['case', guard, expr, base];
        } else if (variable.type === 'transparencyInfo') {
            vars.opacity = (base) => {
                const expr = interpolate(value, stops.map((stop) => [
                    stop.value,
                    round((1 - Math.min(Math.max(stop.transparency ?? 0, 0), 100) / 100) * base),
                ]));
                return expr ? ['case', guard, expr, base] : base;
            };
        } else if (variable.type === 'sizeInfo') {
            if (variable.target === 'outline' || variable.expression || (variable.valueUnit && variable.valueUnit !== 'unknown')) {
                ctx.warn('Visual variable sizeInfo for outlines, map scale or real-world units was ignored');
                continue;
            }

            let sizes: Array<[number, number]>;
            if (stops.length > 0) {
                sizes = stops.map((stop) => [stop.value, stop.size ?? 0]);
            } else if (
                typeof variable.minSize === 'number' && typeof variable.maxSize === 'number'
                && typeof variable.minDataValue === 'number' && typeof variable.maxDataValue === 'number'
            ) {
                sizes = [
                    [variable.minDataValue, variable.minSize],
                    [variable.maxDataValue, variable.maxSize],
                ];
            } else {
                ctx.warn('Visual variable sizeInfo for outlines, map scale or real-world units was ignored');
                continue;
            }

            vars.resize = (base, factor) => {
                const expr = interpolate(value, sizes.map(([stop, size]) => [stop, round(ptToPx(size) * factor, 4)]));
                return expr ? ['case', guard, expr, base] : base;
            };
        } else if (variable.type === 'rotationInfo') {
            vars.rotation = rotationVariable(ctx, variable.field, variable.rotationType);
        }
    }

    const legacy = renderer.rotationExpression?.match(/^\s*\[([^\]]+)\]\s*$/);
    if (!vars.rotation && legacy) {
        vars.rotation = rotationVariable(ctx, legacy[1], renderer.rotationType);
    }

    return vars;
}

// =====================================================================
// Classifier ➜ layers
// =====================================================================

function renderLayers(ctx: Context, classifier: Classifier, prefix: string, vars: VisualVariables): MapLibreLayer[] {
    const parts = classifier.symbols.map((symbol) => symbolParts(ctx, symbol));
    const fallbackParts = symbolParts(ctx, classifier.fallback);

    const groups = [...new Set([...parts.flat(), ...fallbackParts].map((part) => part.group))]
        .toSorted((a, b) => GROUP_ORDER.indexOf(groupKind(a)) - GROUP_ORDER.indexOf(groupKind(b)));

    const primary = groups.filter((group) => groupKind(group) !== 'outline');

    const layerId = (group: string): string => {
        const kind = groupKind(group);
        if (kind !== 'outline' && primary.length === 1) return prefix;
        const index = groups.filter((other) => groupKind(other) === kind).indexOf(group);
        return `${prefix}-${kind}${index ? `-${index}` : ''}`;
    };

    const opacity = (): Expr => vars.opacity ? vars.opacity(ctx.opacity) : ctx.opacity;

    const layers: MapLibreLayer[] = [];

    for (const group of groups) {
        const members = parts.map((list) => list.find((part) => part.group === group));
        const fallback = fallbackParts.find((part) => part.group === group);
        const first = members.find((member) => member !== undefined) ?? fallback;
        if (!first) continue;

        const filter = classifier.pick(members.map((member) => member !== undefined), fallback !== undefined);
        if (filter === false) continue;

        const prop = <P extends Part>(like: P, fn: (part: P) => Expr): Expr => {
            const matches = (part: Part | undefined): part is P => part?.kind === like.kind;
            const select = (part: Part | undefined): P => matches(part) ? part : like;
            return classifier.pick(members.map((member) => fn(select(member))), fn(select(fallback)));
        };

        const base = ctx.base(layerId(group), filter);

        if (first.kind === 'fill') {
            const color = prop(first, (part) => part.color);
            layers.push({
                ...base,
                type: 'fill',
                paint: {
                    'fill-color': vars.color ? vars.color(color) : color,
                    'fill-opacity': opacity(),
                },
            });
        } else if (first.kind === 'pattern') {
            layers.push({
                ...base,
                type: 'fill',
                paint: {
                    'fill-pattern': prop(first, (part) => part.image),
                    'fill-opacity': opacity(),
                },
            });
        } else if (first.kind === 'line') {
            const color = prop(first, (part) => part.color);
            const width = prop(first, (part) => part.width);
            const paint: Record<string, unknown> = {
                'line-color': vars.color && !first.outline ? vars.color(color) : color,
                'line-width': vars.resize && !first.outline ? vars.resize(width, 1) : width,
                'line-opacity': opacity(),
            };
            if (first.dash) paint['line-dasharray'] = first.dash;
            layers.push({ ...base, type: 'line', paint });
        } else if (first.kind === 'circle') {
            const color = prop(first, (part) => part.color);
            const radius = prop(first, (part) => part.radius);
            const translate = prop(first, (part) => ['literal', part.translate]);

            const paint: Record<string, unknown> = {
                'circle-color': vars.color ? vars.color(color) : color,
                'circle-radius': vars.resize ? vars.resize(radius, 0.5) : radius,
                'circle-opacity': opacity(),
                'circle-stroke-color': prop(first, (part) => part.strokeColor),
                'circle-stroke-width': prop(first, (part) => part.strokeWidth),
                'circle-stroke-opacity': opacity(),
            };

            if (same(translate, ['literal', first.translate]) && (first.translate[0] || first.translate[1])) {
                paint['circle-translate'] = first.translate;
            }

            layers.push({ ...base, type: 'circle', paint });
        } else if (first.kind === 'icon') {
            if (vars.color) ctx.warn('Visual variable colorInfo cannot be applied to image symbols');

            const layout: Record<string, unknown> = {
                'icon-image': prop(first, (part) => part.image),
                'icon-allow-overlap': true,
            };

            if (vars.resize) {
                const width = prop(first, (part) => part.width);
                layout['icon-size'] = typeof width === 'number'
                    ? vars.resize(1, 1 / width)
                    : ['/', vars.resize(width, 1), width];
            }

            const rotate = prop(first, (part) => part.rotate);
            if (vars.rotation) {
                layout['icon-rotate'] = vars.rotation(rotate);
                layout['icon-rotation-alignment'] = 'map';
            } else if (rotate !== 0) {
                layout['icon-rotate'] = rotate;
            }

            const iconOffset = prop(first, (part) => ['literal', part.offset]);
            if (!same(iconOffset, ['literal', [0, 0]])) layout['icon-offset'] = iconOffset;

            const iconOpacity = opacity();
            layers.push({
                ...base,
                type: 'symbol',
                layout,
                paint: iconOpacity === 1 ? {} : { 'icon-opacity': iconOpacity },
            });
        }
    }

    return layers;
}

function heatmapLayers(ctx: Context, renderer: EsriHeatmapRenderer): MapLibreLayer[] {
    const paint: Record<string, unknown> = {
        'heatmap-radius': ptToPx(renderer.radius ?? renderer.blurRadius ?? 10),
        'heatmap-opacity': ctx.opacity,
    };

    const color = interpolate(
        ['heatmap-density'],
        (renderer.colorStops ?? []).map((stop) => [stop.ratio, rgba(stop.color)]),
    );
    if (color) paint['heatmap-color'] = color;

    if (renderer.field) {
        paint['heatmap-weight'] = ['max', ['to-number', ['get', ctx.field(renderer.field)], 0], 0];
    }

    ctx.warn('Heatmap intensity is approximated; ESRI pixel intensity limits have no MapLibre equivalent');

    return [{ ...ctx.base('esri-layer'), type: 'heatmap', paint }];
}

function rendererLayers(ctx: Context, renderer: EsriRenderer): MapLibreLayer[] {
    if (!present(renderer)) return [];

    let classifier: Classifier;

    switch (renderer.type) {
        case 'simple':
            classifier = simpleClassifier(renderer.symbol);
            break;
        case 'uniqueValue':
            classifier = uniqueValueClassifier(ctx, renderer);
            break;
        case 'classBreaks':
            classifier = classBreaksClassifier(ctx, renderer);
            break;
        case 'heatmap':
            return heatmapLayers(ctx, renderer);
        default:
            ctx.warn(`Unsupported renderer type ${String((renderer as { type?: unknown }).type)}`);
            return [];
    }

    const layers: MapLibreLayer[] = [];

    if (renderer.backgroundFillSymbol) {
        layers.push(...renderLayers(ctx, simpleClassifier(renderer.backgroundFillSymbol), 'esri-background', {}));
    }

    layers.push(...renderLayers(ctx, classifier, 'esri-layer', visualVariables(ctx, renderer)));

    return layers;
}

// =====================================================================
// Labeling ➜ symbol layers
// =====================================================================

const EM = 0.5;

const POINT_PLACEMENT: Partial<Record<string, { anchor: string; offset: [number, number] }>> = {
    esriServerPointLabelPlacementAboveCenter: { anchor: 'bottom', offset: [0, -EM] },
    esriServerPointLabelPlacementAboveLeft: { anchor: 'bottom-right', offset: [-EM, -EM] },
    esriServerPointLabelPlacementAboveRight: { anchor: 'bottom-left', offset: [EM, -EM] },
    esriServerPointLabelPlacementBelowCenter: { anchor: 'top', offset: [0, EM] },
    esriServerPointLabelPlacementBelowLeft: { anchor: 'top-right', offset: [-EM, EM] },
    esriServerPointLabelPlacementBelowRight: { anchor: 'top-left', offset: [EM, EM] },
    esriServerPointLabelPlacementCenterCenter: { anchor: 'center', offset: [0, 0] },
    esriServerPointLabelPlacementCenterLeft: { anchor: 'right', offset: [-EM, 0] },
    esriServerPointLabelPlacementCenterRight: { anchor: 'left', offset: [EM, 0] },
};

function defaultFontstack(font: EsriFont): string[] {
    const bold = font.weight === 'bold' || font.weight === 'bolder';
    const italic = font.style === 'italic' || font.style === 'oblique';
    const variant = [bold ? 'Bold' : '', italic ? 'Italic' : ''].filter(Boolean).join(' ') || 'Regular';
    // Without a glyphs URL MapLibre reads the weight and style from the first name
    // and draws with the first locally installed family in the stack
    const family = font.family || 'Arial';
    return [`${family} ${variant}`, family];
}

function labelText(ctx: Context, info: EsriLabelingInfo): Expr {
    const arcade = info.labelExpressionInfo?.expression;
    if (typeof arcade === 'string' && arcade.trim()) return parseArcadeLabel(arcade, ctx.field);

    const template = info.labelExpressionInfo?.value;
    if (typeof template === 'string' && template.trim()) return parseTemplateLabel(template, ctx.field);

    if (typeof info.labelExpression === 'string' && info.labelExpression.trim()) {
        return parseSimpleLabel(info.labelExpression, ctx.field);
    }

    throw new Unsupported('No label expression');
}

function labelLayers(ctx: Context, labelingInfo: EsriLabelingInfo[]): MapLibreLayer[] {
    const layers: MapLibreLayer[] = [];

    labelingInfo.forEach((info, i) => {
        if (!present(info)) return;

        const symbol: EsriTextSymbol = info.symbol ?? { type: 'esriTS' };
        const id = `esri-label-${i}`;

        let text: Expr;
        let filter: Expr = true;

        try {
            text = labelText(ctx, info);
            if (typeof info.where === 'string') filter = parseWhere(info.where, ctx.field);
        } catch (err) {
            if (!(err instanceof Unsupported)) throw err;
            ctx.warn(`Label class ${i} was skipped: ${err.message}`);
            return;
        }

        if (filter === false) return;

        const font = symbol.font ?? {};

        const layout: Record<string, unknown> = {
            'text-field': text,
            'text-font': (ctx.opts.fontstack ?? defaultFontstack)(font),
            'text-size': ptToPx(typeof font.size === 'number' ? font.size : 10),
        };

        const placement = info.labelPlacement || '';
        const point = POINT_PLACEMENT[placement];

        if (point) {
            layout['text-anchor'] = point.anchor;
            if (point.offset[0] || point.offset[1]) layout['text-offset'] = point.offset;
        } else if (placement.startsWith('esriServerLinePlacement')) {
            layout['symbol-placement'] = 'line';
            if (placement.includes('Above')) layout['text-anchor'] = 'bottom';
            else if (placement.includes('Below')) layout['text-anchor'] = 'top';
        }

        if (typeof symbol.angle === 'number' && symbol.angle !== 0) layout['text-rotate'] = -symbol.angle;

        if (symbol.horizontalAlignment === 'left' || symbol.horizontalAlignment === 'right') {
            layout['text-justify'] = symbol.horizontalAlignment;
        }

        if (info.deconflictionStrategy === 'none') {
            layout['text-allow-overlap'] = true;
            layout['text-ignore-placement'] = true;
        }

        const paint: Record<string, unknown> = {
            'text-color': symbol.color ? rgba(symbol.color) : 'rgba(0,0,0,1)',
        };

        if (visible(symbol.haloColor) && typeof symbol.haloSize === 'number' && symbol.haloSize > 0) {
            paint['text-halo-color'] = rgba(symbol.haloColor);
            paint['text-halo-width'] = ptToPx(symbol.haloSize);
        }

        if (ctx.opacity < 1) paint['text-opacity'] = ctx.opacity;

        layers.push({
            ...ctx.base(id, filter),
            ...zoomRange(info.minScale, info.maxScale, ctx.zoom),
            type: 'symbol',
            layout,
            paint,
        });
    });

    return layers;
}

// =====================================================================
// Main Export
// =====================================================================

export default function StyleJSON(metadata: EsriMetadata | null | undefined, opts: StyleJSONOptions = {}): MapLibreStyle {
    const ctx = new Context(metadata, opts);
    const drawingInfo = metadata?.drawingInfo;

    const layers: MapLibreLayer[] = [];

    if (drawingInfo?.renderer) {
        layers.push(...rendererLayers(ctx, drawingInfo.renderer));
    }

    if (Array.isArray(drawingInfo?.labelingInfo)) {
        layers.push(...labelLayers(ctx, drawingInfo.labelingInfo));
    }

    const source: Record<string, unknown> = { type: 'vector' };
    if (opts.tiles) source.tiles = opts.tiles;

    const style: MapLibreStyle = {
        version: 8,
        sources: { [ctx.source]: source },
        layers,
    };

    const name = metadata?.name || metadata?.mapName || metadata?.documentInfo?.Title;
    if (name) style.name = name;

    if (ctx.sprites.length > 0 || ctx.warnings.length > 0) {
        style.metadata = {};
        if (ctx.sprites.length > 0) style.metadata['esri:sprites'] = ctx.sprites;
        if (ctx.warnings.length > 0) style.metadata['esri:warnings'] = ctx.warnings;
    }

    return style;
}
