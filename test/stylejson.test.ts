import StyleJSON from '../lib/stylejson.js';
import type { MapLibreLayer, MapLibreStyle, SpriteImage, StyleJSONOptions } from '../lib/stylejson.js';
import type { EsriMetadata } from '../lib/types.js';
import { expression, featureFilter, latest, validateStyleMin } from '@maplibre/maplibre-gl-style-spec';
import type { FeatureFilter, FilterSpecification, StyleSpecification } from '@maplibre/maplibre-gl-style-spec';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import test from 'node:test';

// Fixtures in test/fixtures/stylejson are the `drawingInfo`, `fields`,
// `geometryType` and scale range of the layer found at each fixture's `url`

const FIXTURES = new URL('./fixtures/stylejson/', import.meta.url);

type Properties = Record<string, unknown>;

interface FixtureSymbol {
    type: string;
    style: string;
    color: number[];
    width: number;
    height: number;
    size: number;
    imageData: string;
    outline: { style: string; color: number[]; width: number };
}

interface FixtureClass {
    value: string;
    classMaxValue: number;
    symbol: FixtureSymbol;
}

interface FixtureVariable {
    type: string;
    field: string;
    valueExpression?: string;
    normalizationField: string;
    rotationType: string;
    minSize: number;
    maxSize: number;
    minDataValue: number;
    maxDataValue: number;
    stops: Array<{ value: number; color: number[]; size: number; transparency: number }>;
}

interface FixtureRenderer {
    field1: string;
    field2: string;
    fieldDelimiter: string;
    valueExpression: string;
    minValue: number;
    defaultLabel: string;
    defaultSymbol: FixtureSymbol;
    symbol: FixtureSymbol;
    uniqueValueInfos: FixtureClass[];
    uniqueValueGroups: unknown[];
    classBreakInfos: FixtureClass[];
    visualVariables: FixtureVariable[];
}

interface FixtureLabel {
    labelExpression: string;
    labelExpressionInfo: { expression: string };
    labelPlacement: string;
    deconflictionStrategy: string;
    where: string;
    minScale: number;
    maxScale: number;
}

// The renderer and symbol kinds are flattened as each test knows which one its fixture holds
interface Fixture {
    url: string;
    geometryType: string;
    minScale: number;
    maxScale: number;
    fields: Array<{ name: string; type: string }>;
    drawingInfo: {
        transparency: number;
        renderer: FixtureRenderer;
        labelingInfo: FixtureLabel[];
    };
}

function fixture(name: string): Fixture {
    return JSON.parse(readFileSync(new URL(`${name}.json`, FIXTURES), 'utf8')) as Fixture;
}

function fillSymbol(color: number[]): unknown {
    return { type: 'esriSFS', style: 'esriSFSSolid', color };
}

function lineSymbol(color: number[]): unknown {
    return { type: 'esriSLS', style: 'esriSLSSolid', color, width: 1 };
}

function build(metadata: unknown, opts: StyleJSONOptions = {}): MapLibreStyle {
    const style = StyleJSON(metadata as EsriMetadata, opts);

    const complete = structuredClone(style) as unknown as StyleSpecification;
    for (const source of Object.values(complete.sources)) {
        if (source.type === 'vector') source.tiles ??= ['https://example.com/{z}/{x}/{y}.mvt'];
    }

    assert.deepEqual(validateStyleMin(complete).map((err) => err.message), []);

    return style;
}

function layer(style: MapLibreStyle, id: string): MapLibreLayer {
    const found = style.layers.find((candidate) => candidate.id === id);
    assert.ok(found, `layer ${id} not found in ${style.layers.map((l) => l.id).join(', ')}`);
    return found;
}

function ids(style: MapLibreStyle): string[] {
    return style.layers.map((l) => l.id);
}

function sprites(style: MapLibreStyle): SpriteImage[] {
    return (style.metadata?.['esri:sprites'] as SpriteImage[] | undefined) ?? [];
}

function warnings(style: MapLibreStyle): string[] {
    return (style.metadata?.['esri:warnings'] as string[] | undefined) ?? [];
}

function svg(style: MapLibreStyle, id: unknown): string {
    const sprite = sprites(style).find((candidate) => candidate.id === id);
    assert.ok(sprite?.imageData, `sprite ${String(id)} not found`);
    assert.equal(sprite.contentType, 'image/svg+xml');
    return Buffer.from(sprite.imageData, 'base64').toString();
}

function shown(style: MapLibreStyle, id: string, properties: Properties): boolean {
    const filter = layer(style, id).filter;
    if (filter === undefined) return true;

    return featureFilter(filter as FilterSpecification, `layers.${id}.filter`)
        .filter({ zoom: 10 }, { type: 1, properties } as unknown as Parameters<FeatureFilter['filter']>[1]);
}

function evaluate(style: MapLibreStyle, id: string, property: string, properties: Properties = {}): unknown {
    const found = layer(style, id);
    const group = found.paint && property in found.paint ? 'paint' : 'layout';
    const value = found[group]?.[property];
    assert.notEqual(value, undefined, `${id} has no ${property}`);

    const specs = latest[`${group}_${found.type}`] as Record<string, Parameters<typeof expression.createPropertyExpression>[2]>;
    const spec = specs[property];
    const compiled = expression.createPropertyExpression(value, `layers.${id}.${group}.${property}`, spec);
    if (compiled.result !== 'success') throw new Error(JSON.stringify(compiled.value));

    const result: unknown = compiled.value.evaluate({ zoom: 10 }, { type: 1, properties });
    if (result === null || typeof result !== 'object' || Array.isArray(result)) return result;
    return (result as { toString(): string }).toString();
}

function simple(symbol: unknown, extra: Record<string, unknown> = {}): unknown {
    return { ...extra, drawingInfo: { renderer: { type: 'simple', symbol } } };
}

function radiusPx(pt: number): number {
    return Math.round(pt / 2 * 4 / 3 * 100) / 100;
}

function arcadeLabel(arcade: string): unknown {
    return { labelExpressionInfo: { expression: arcade }, symbol: { type: 'esriTS' } };
}

function minzoomAt(minScale: number): unknown {
    return build(simple(
        { type: 'esriSLS', style: 'esriSLSSolid', color: [0, 0, 0, 255], width: 1 },
        { minScale },
    )).layers[0].minzoom;
}

test('StyleJSON - every fixture produces a valid style', () => {
    const files = readdirSync(FIXTURES).filter((file) => file.endsWith('.json'));
    assert.ok(files.length > 30);

    for (const file of files) {
        const metadata = fixture(file.replace(/\.json$/, ''));
        assert.match(metadata.url, /^https:\/\/.+\/(MapServer|FeatureServer)\/\d+$/);

        const style = build(metadata);
        assert.ok(style.layers.length > 0, `${file} has no layers`);
        assert.equal(new Set(ids(style)).size, style.layers.length, `${file} has duplicate layer ids`);
    }
});

// ---------------------------------------------------------------------
// Simple renderers & symbols
// ---------------------------------------------------------------------

test('StyleJSON - simple fill symbol with a transparent fill only draws its outline', () => {
    // https://sampleserver6.arcgisonline.com/arcgis/rest/services/USA/MapServer/2
    const style = build(fixture('usa-states'));

    assert.equal(style.name, 'States');
    assert.deepEqual(style.layers, [{
        id: 'esri-layer-outline',
        source: 'esri',
        'source-layer': 'out',
        type: 'line',
        paint: {
            'line-color': 'rgba(0,0,0,1)',
            'line-width': 1.33,
            'line-opacity': 1,
        },
    }]);
});

test('StyleJSON - simple fill symbol with a null colour is hollow', () => {
    // "color": null is how ArcGIS serialises "No Color"
    // Ref: https://developers.arcgis.com/rest/services-reference/enterprise/symbol-objects/#simple-fill-symbol
    const style = build(simple({
        type: 'esriSFS',
        style: 'esriSFSSolid',
        color: null,
        outline: { type: 'esriSLS', style: 'esriSLSSolid', color: [110, 110, 110, 255], width: 1 },
    }));

    assert.deepEqual(ids(style), ['esri-layer-outline']);
    assert.equal(layer(style, 'esri-layer-outline').paint?.['line-color'], 'rgba(110,110,110,1)');
});

test('StyleJSON - simple fill symbol with an esriSLSNull outline has no outline layer', () => {
    // https://sampleserver6.arcgisonline.com/arcgis/rest/services/LocalGovernment/Recreation/FeatureServer/2
    const style = build(fixture('recreation-areas'));

    assert.deepEqual(style.layers, [{
        id: 'esri-layer',
        source: 'esri',
        'source-layer': 'out',
        type: 'fill',
        paint: {
            'fill-color': 'rgba(115,178,115,1)',
            'fill-opacity': 1,
        },
    }]);
});

test('StyleJSON - simple line symbol converts points to pixels', () => {
    // https://sampleserver6.arcgisonline.com/arcgis/rest/services/USA/MapServer/1
    const metadata = fixture('usa-highways');
    assert.equal(metadata.drawingInfo.renderer.symbol.width, 0.4);

    const style = build(metadata);

    assert.deepEqual(style.layers, [{
        id: 'esri-layer',
        source: 'esri',
        'source-layer': 'out',
        type: 'line',
        paint: {
            'line-color': 'rgba(255,0,0,1)',
            'line-width': 0.53,
            'line-opacity': 1,
        },
    }]);
});

test('StyleJSON - simple marker circle converts size and outline width to pixels', () => {
    // https://sampleserver6.arcgisonline.com/arcgis/rest/services/USA/MapServer/0
    const metadata = fixture('usa-cities');
    assert.equal(metadata.drawingInfo.renderer.symbol.size, 4);
    assert.equal(metadata.drawingInfo.renderer.symbol.outline.width, 1);

    const style = build(metadata);

    assert.deepEqual(style.layers, [{
        id: 'esri-layer',
        source: 'esri',
        'source-layer': 'out',
        type: 'circle',
        paint: {
            'circle-color': 'rgba(255,255,115,1)',
            'circle-radius': 2.67,
            'circle-opacity': 1,
            'circle-stroke-color': 'rgba(0,0,0,1)',
            'circle-stroke-width': 1.33,
            'circle-stroke-opacity': 1,
        },
    }]);
});

test('StyleJSON - simple marker square is drawn from a generated sprite', () => {
    // Example simple marker symbol
    // Ref: https://developers.arcgis.com/rest/services-reference/enterprise/symbol-objects/#simple-marker-symbol
    const style = build(simple({
        type: 'esriSMS',
        style: 'esriSMSSquare',
        color: [76, 115, 0, 255],
        size: 8,
        angle: 30,
        xoffset: 3,
        yoffset: 6,
        outline: { color: [152, 230, 0, 255], width: 1 },
    }));

    const symbol = layer(style, 'esri-layer');
    assert.equal(symbol.type, 'symbol');

    // ESRI rotates counter-clockwise and offsets upwards
    assert.equal(symbol.layout?.['icon-rotate'], -30);
    assert.deepEqual(symbol.layout?.['icon-offset'], ['literal', [4, -8]]);

    const image = svg(style, symbol.layout?.['icon-image']);
    assert.match(image, /<rect x="\d+(\.\d+)?" y="\d+(\.\d+)?" width="10.67" height="10.67"/);
    assert.match(image, /fill="rgb\(76,115,0\)"/);
    assert.match(image, /stroke="rgb\(152,230,0\)" stroke-width="1.33"/);
});

test('StyleJSON - simple marker cross and x are drawn with the outline colour', () => {
    // "The color property does not apply to marker symbols defined with the cross or x style"
    // Ref: https://developers.arcgis.com/javascript/latest/api-reference/esri-symbols-SimpleMarkerSymbol.html#color
    for (const [name, path] of [['esriSMSCross', /H[\d.]+M[\d.]+,[\d.]+V/], ['esriSMSX', /L[\d.]+,[\d.]+M/]] as const) {
        const style = build(simple({
            type: 'esriSMS',
            style: name,
            color: [255, 0, 0, 255],
            size: 12,
            outline: { color: [0, 0, 255, 255], width: 2 },
        }));

        const image = svg(style, layer(style, 'esri-layer').layout?.['icon-image']);
        assert.match(image, path);
        assert.match(image, /fill="none" stroke="rgb\(0,0,255\)"/);
    }
});

test('StyleJSON - simple marker diamond and triangle have distinct sprites', () => {
    // Ref: https://developers.arcgis.com/rest/services-reference/enterprise/symbol-objects/#simple-marker-symbol
    const images = ['esriSMSDiamond', 'esriSMSTriangle'].map((name) => {
        const style = build(simple({ type: 'esriSMS', style: name, color: [0, 0, 0, 255], size: 9 }));
        return svg(style, layer(style, 'esri-layer').layout?.['icon-image']);
    });

    assert.match(images[0], /<polygon points="7,1 13,7 7,13 1,7"/);
    assert.match(images[1], /<polygon points="7,1 13,13 1,13"/);
});

test('StyleJSON - hatched fill is drawn with a generated pattern', () => {
    // https://sampleserver6.arcgisonline.com/arcgis/rest/services/PoolPermits/FeatureServer/1
    const metadata = fixture('pool-permits-has-permit');
    assert.equal(metadata.drawingInfo.renderer.symbol.style, 'esriSFSBackwardDiagonal');

    const style = build(metadata);
    assert.deepEqual(ids(style), ['esri-layer', 'esri-layer-outline']);

    const fill = layer(style, 'esri-layer');
    assert.equal(fill.type, 'fill');
    assert.equal(fill.paint?.['fill-color'], undefined);

    const [r, g, b] = metadata.drawingInfo.renderer.symbol.color;
    const image = svg(style, fill.paint?.['fill-pattern']);
    assert.ok(image.includes(`stroke="rgb(${r},${g},${b})"`));
    assert.ok(image.includes('M0,8L8,0'));
});

test('StyleJSON - every hatch style has its own pattern', () => {
    // Ref: https://developers.arcgis.com/rest/services-reference/enterprise/symbol-objects/#simple-fill-symbol
    const styles = [
        'esriSFSHorizontal', 'esriSFSVertical', 'esriSFSCross',
        'esriSFSForwardDiagonal', 'esriSFSBackwardDiagonal', 'esriSFSDiagonalCross',
    ];

    const patterns = styles.map((name) => {
        const style = build(simple({ type: 'esriSFS', style: name, color: [0, 0, 0, 255] }));
        return layer(style, 'esri-layer').paint?.['fill-pattern'];
    });

    assert.equal(new Set(patterns).size, styles.length);
});

test('StyleJSON - esriSFSNull draws nothing but its outline', () => {
    // Ref: https://developers.arcgis.com/rest/services-reference/enterprise/symbol-objects/#simple-fill-symbol
    const style = build(simple({
        type: 'esriSFS',
        style: 'esriSFSNull',
        color: [255, 0, 0, 255],
        outline: { type: 'esriSLS', style: 'esriSLSDot', color: [0, 0, 0, 255], width: 1.5 },
    }));

    assert.deepEqual(ids(style), ['esri-layer-outline']);
    assert.deepEqual(layer(style, 'esri-layer-outline').paint?.['line-dasharray'], [1, 3]);
    assert.equal(layer(style, 'esri-layer-outline').paint?.['line-width'], 2);
});

test('StyleJSON - dashed polygon outline', () => {
    // https://apps.fs.usda.gov/arcx/rest/services/EDW/EDW_Wilderness_01/MapServer/0
    const metadata = fixture('usfs-wilderness');
    assert.equal(metadata.drawingInfo.renderer.symbol.outline.style, 'esriSLSDashDotDot');

    const style = build(metadata);
    const outline = layer(style, 'esri-layer-outline');

    assert.deepEqual(outline.paint?.['line-dasharray'], [8, 3, 1, 3, 1, 3]);
});

test('StyleJSON - picture marker symbol is exposed as a sprite at its display size', () => {
    // https://sampleserver6.arcgisonline.com/arcgis/rest/services/Water_Network/FeatureServer/2
    const metadata = fixture('water-abandoned-points');
    const symbol = metadata.drawingInfo.renderer.symbol;
    assert.equal(symbol.type, 'esriPMS');

    const style = build(metadata);
    const icon = layer(style, 'esri-layer');

    assert.equal(icon.type, 'symbol');
    assert.equal(icon.layout?.['icon-allow-overlap'], true);

    assert.deepEqual(sprites(style), [{
        id: icon.layout?.['icon-image'],
        contentType: 'image/png',
        width: Math.round(symbol.width * 4 / 3 * 100) / 100,
        height: Math.round(symbol.height * 4 / 3 * 100) / 100,
        imageData: symbol.imageData,
    }]);
});

test('StyleJSON - picture marker symbol angle and offsets are flipped for MapLibre', () => {
    // "angle ... rotated counter-clockwise", offsets are in points with positive y upwards
    // Ref: https://developers.arcgis.com/rest/services-reference/enterprise/symbol-objects/#picture-marker-symbol
    const style = build(simple({
        type: 'esriPMS',
        url: '471E7E31',
        imageData: 'iVBORw0KGgo=',
        contentType: 'image/png',
        width: 19.5,
        height: 19.5,
        angle: -30,
        xoffset: 0,
        yoffset: 9,
    }));

    const icon = layer(style, 'esri-layer');
    assert.equal(icon.layout?.['icon-rotate'], 30);
    assert.deepEqual(evaluate(style, 'esri-layer', 'icon-offset'), [0, -12]);
    assert.equal(sprites(style)[0].width, 26);
});

test('StyleJSON - picture marker symbol without imageData resolves against the layer url', () => {
    // Images are served from <layer>/images/<url>
    // Ref: https://developers.arcgis.com/rest/services-reference/enterprise/layer-feature-service/
    const symbol = { type: 'esriPMS', url: '471E7E31', contentType: 'image/png', width: 12, height: 12 };

    const resolved = build(simple(symbol), { url: 'https://example.com/arcgis/rest/services/A/FeatureServer/0/' });
    assert.equal(sprites(resolved)[0].url, 'https://example.com/arcgis/rest/services/A/FeatureServer/0/images/471E7E31');
    assert.equal(sprites(resolved)[0].imageData, undefined);

    const unresolved = build(simple(symbol));
    assert.deepEqual(unresolved.layers, []);
    assert.equal(warnings(unresolved).length, 1);
});

test('StyleJSON - picture fill symbol', () => {
    // Example picture fill symbol
    // Ref: https://developers.arcgis.com/rest/services-reference/enterprise/symbol-objects/#picture-fill-symbol
    const style = build(simple({
        type: 'esriPFS',
        url: '866880A0',
        imageData: 'iVBORw0KGgo=',
        contentType: 'image/png',
        outline: { type: 'esriSLS', style: 'esriSLSSolid', color: [110, 110, 110, 255], width: 1 },
        width: 63,
        height: 63,
        angle: 0,
        xoffset: 0,
        yoffset: 0,
        xscale: 0.5,
        yscale: 1,
    }));

    assert.deepEqual(ids(style), ['esri-layer', 'esri-layer-outline']);
    assert.equal(layer(style, 'esri-layer').paint?.['fill-pattern'], sprites(style)[0].id);
    assert.equal(sprites(style)[0].width, 42);
    assert.equal(sprites(style)[0].height, 84);
});

test('StyleJSON - layer transparency', () => {
    // https://services.arcgis.com/P3ePLMYs2RVChkJx/arcgis/rest/services/USA_Counties_Generalized_Boundaries/FeatureServer/0
    const metadata = fixture('usa-counties');
    assert.equal(metadata.drawingInfo.transparency, 50);

    const style = build(metadata);

    assert.equal(layer(style, 'esri-layer').paint?.['fill-opacity'], 0.5);
    assert.equal(layer(style, 'esri-layer-outline').paint?.['line-opacity'], 0.5);
    assert.equal(layer(style, 'esri-label-0').paint?.['text-opacity'], 0.5);
});

// ---------------------------------------------------------------------
// Unique value renderers
// ---------------------------------------------------------------------

test('StyleJSON - unique values on an integer field match numeric and string properties', () => {
    // https://sampleserver6.arcgisonline.com/arcgis/rest/services/LocalGovernment/Recreation/FeatureServer/1
    const metadata = fixture('recreation-trails');
    const renderer = metadata.drawingInfo.renderer;
    assert.equal(metadata.fields.find((field) => field.name === renderer.field1)?.type, 'esriFieldTypeInteger');

    const style = build(metadata);
    assert.deepEqual(ids(style), ['esri-layer']);

    for (const info of renderer.uniqueValueInfos) {
        const [r, g, b] = info.symbol.color;

        for (const value of [info.value, Number(info.value)]) {
            const properties = { [renderer.field1]: value };
            assert.equal(shown(style, 'esri-layer', properties), true);
            assert.equal(evaluate(style, 'esri-layer', 'line-color', properties), `rgba(${r},${g},${b},1)`);
        }
    }
});

test('StyleJSON - unique values without a default symbol hide unmatched features', () => {
    // https://sampleserver6.arcgisonline.com/arcgis/rest/services/LocalGovernment/Recreation/FeatureServer/1
    const metadata = fixture('recreation-trails');
    assert.equal(metadata.drawingInfo.renderer.defaultSymbol ?? null, null);

    const style = build(metadata);

    assert.equal(shown(style, 'esri-layer', { trailtype: 99 }), false);
    assert.equal(shown(style, 'esri-layer', { trailtype: null }), false);
    assert.equal(shown(style, 'esri-layer', {}), false);
});

test('StyleJSON - unique values with picture markers and a simple marker default', () => {
    // https://sampleserver6.arcgisonline.com/arcgis/rest/services/Wildfire/FeatureServer/0
    const metadata = fixture('wildfire-points');
    const renderer = metadata.drawingInfo.renderer;
    assert.equal(renderer.defaultSymbol.type, 'esriSMS');

    const style = build(metadata);
    assert.deepEqual(ids(style), ['esri-layer-circle', 'esri-layer-icon', 'esri-label-0']);
    assert.equal(sprites(style).length, renderer.uniqueValueInfos.length);

    for (const info of renderer.uniqueValueInfos) {
        const properties = { eventtype: Number(info.value) };
        assert.equal(shown(style, 'esri-layer-icon', properties), true);
        assert.equal(shown(style, 'esri-layer-circle', properties), false);

        const image = evaluate(style, 'esri-layer-icon', 'icon-image', properties);
        const sprite = sprites(style).find((candidate) => candidate.id === image);
        assert.equal(sprite?.imageData, info.symbol.imageData);
    }

    assert.equal(shown(style, 'esri-layer-icon', { eventtype: 999 }), false);
    assert.equal(shown(style, 'esri-layer-circle', { eventtype: 999 }), true);
    assert.equal(layer(style, 'esri-layer-circle').paint?.['circle-color'], 'rgba(0,103,176,1)');
});

test('StyleJSON - unique values with mixed solid, hatched and hollow fills', () => {
    // https://sampleserver6.arcgisonline.com/arcgis/rest/services/Wildfire/FeatureServer/2
    const style = build(fixture('wildfire-polygons'));

    assert.deepEqual(ids(style), ['esri-layer', 'esri-layer-outline', 'esri-layer-outline-1', 'esri-label-0']);

    // symbolid 1: forward diagonal hatch with a 1pt outline
    assert.equal(shown(style, 'esri-layer', { symbolid: 1 }), true);
    assert.ok(svg(style, evaluate(style, 'esri-layer', 'fill-pattern', { symbolid: 1 })).includes('M0,0L8,8'));
    assert.equal(evaluate(style, 'esri-layer-outline', 'line-width', { symbolid: 1 }), 1.33);
    assert.equal(evaluate(style, 'esri-layer-outline', 'line-color', { symbolid: 1 }), 'rgba(230,0,0,1)');

    // symbolid 0 and 3: transparent fill with a solid outline
    for (const [symbolid, width] of [[0, 4], [3, 5.33]]) {
        assert.equal(shown(style, 'esri-layer', { symbolid }), false);
        assert.equal(shown(style, 'esri-layer-outline', { symbolid }), true);
        assert.equal(shown(style, 'esri-layer-outline-1', { symbolid }), false);
        assert.equal(evaluate(style, 'esri-layer-outline', 'line-width', { symbolid }), width);
    }

    // symbolid 2: transparent fill with a dashed outline, which gets its own layer
    assert.equal(shown(style, 'esri-layer-outline', { symbolid: 2 }), false);
    assert.equal(shown(style, 'esri-layer-outline-1', { symbolid: 2 }), true);
    assert.deepEqual(layer(style, 'esri-layer-outline-1').paint?.['line-dasharray'], [4, 3]);

    assert.equal(style.layers.some((l) => l.id !== 'esri-label-0' && shown(style, l.id, { symbolid: 9 })), false);
});

test('StyleJSON - unique value classes without an outline do not inherit one', () => {
    // https://sampleserver6.arcgisonline.com/arcgis/rest/services/PoolPermits/FeatureServer/0
    const metadata = fixture('pool-permits-no-permit');
    const style = build(metadata);

    for (const info of metadata.drawingInfo.renderer.uniqueValueInfos) {
        const properties = { has_pool: Number(info.value) };
        const [r, g, b] = info.symbol.outline.color;

        assert.equal(shown(style, 'esri-layer-outline', properties), true);
        assert.equal(evaluate(style, 'esri-layer-outline', 'line-color', properties), `rgba(${r},${g},${b},1)`);
        assert.equal(shown(style, 'esri-layer', properties), info.symbol.style !== 'esriSFSSolid' || info.symbol.color[3] > 0);
    }

    assert.equal(shown(style, 'esri-layer-outline', { has_pool: 5 }), false);
});

test('StyleJSON - unique values with solid and dashed lines are split by dash pattern', () => {
    // https://apps.fs.usda.gov/arcx/rest/services/EDW/EDW_RoadBasic_01/MapServer/0
    const metadata = fixture('usfs-roads');
    const renderer = metadata.drawingInfo.renderer;
    const style = build(metadata);

    const solid = layer(style, 'esri-layer-line');
    const dashed = layer(style, 'esri-layer-line-1');
    assert.equal(solid.paint?.['line-dasharray'], undefined);
    assert.deepEqual(dashed.paint?.['line-dasharray'], [4, 3]);

    for (const info of renderer.uniqueValueInfos) {
        if (info.value === '<Null>') continue;
        const properties = { [metadata.fields.find((f) => f.name.toLowerCase() === renderer.field1.toLowerCase())!.name]: info.value };
        const isDashed = info.symbol.style !== 'esriSLSSolid';

        assert.equal(shown(style, 'esri-layer-line', properties), !isDashed, info.value);
        assert.equal(shown(style, 'esri-layer-line-1', properties), isDashed, info.value);
    }
});

test('StyleJSON - unique values keyed on <Null> match missing properties', () => {
    // https://apps.fs.usda.gov/arcx/rest/services/EDW/EDW_RoadBasic_01/MapServer/0
    const metadata = fixture('usfs-roads');
    const info = metadata.drawingInfo.renderer.uniqueValueInfos.find((candidate) => candidate.value === '<Null>');
    assert.ok(info);

    const style = build(metadata);
    const id = info.symbol.style === 'esriSLSSolid' ? 'esri-layer-line' : 'esri-layer-line-1';

    assert.equal(shown(style, id, { symbol_code: null }), true);
    assert.equal(shown(style, id, {}), true);
});

test('StyleJSON - unique values across two fields', () => {
    // https://hydro.nationalmap.gov/arcgis/rest/services/nhd/MapServer/6
    const metadata = fixture('nhd-flowline');
    const renderer = metadata.drawingInfo.renderer;
    assert.deepEqual([renderer.field1, renderer.field2, renderer.fieldDelimiter], ['FTYPE', 'FCODE', ',']);

    const style = build(metadata);

    // Renderer field names are resolved to the casing used by the layer's fields
    assert.ok(metadata.fields.some((field) => field.name === 'ftype'));

    for (const info of renderer.uniqueValueInfos) {
        const [ftype, fcode] = info.value.split(',').map(Number);
        const drawn = style.layers.filter((l) => l.type === 'line' && shown(style, l.id, { ftype, fcode }));
        assert.equal(drawn.length, 1, info.value);

        const [r, g, b] = info.symbol.color;
        assert.equal(evaluate(style, drawn[0].id, 'line-color', { ftype, fcode }), `rgba(${r},${g},${b},1)`);
        assert.equal(evaluate(style, drawn[0].id, 'line-width', { ftype, fcode }), Math.round(info.symbol.width * 4 / 3 * 100) / 100);
    }

    assert.equal(style.layers.some((l) => l.type === 'line' && shown(style, l.id, { ftype: 460, fcode: 1 })), false);
});

test('StyleJSON - unique values from uniqueValueGroups when uniqueValueInfos is absent', () => {
    // https://hydro.nationalmap.gov/arcgis/rest/services/nhd/MapServer/6
    const metadata = fixture('nhd-flowline');
    const expected = build(metadata).layers;

    assert.ok(metadata.drawingInfo.renderer.uniqueValueGroups.length > 0);
    Reflect.deleteProperty(metadata.drawingInfo.renderer, 'uniqueValueInfos');

    assert.deepEqual(build(metadata).layers, expected);
});

test('StyleJSON - unique values that mix numeric and text values, decimals and duplicates', () => {
    // Values are always serialised as strings regardless of the field type
    // Ref: https://developers.arcgis.com/rest/services-reference/enterprise/renderer-objects/#unique-value-renderer
    const style = build({
        drawingInfo: {
            renderer: {
                type: 'uniqueValue',
                field1: 'k',
                defaultSymbol: fillSymbol([9, 9, 9, 255]),
                uniqueValueInfos: [
                    { value: '1', symbol: fillSymbol([1, 0, 0, 255]) },
                    { value: 'A', symbol: fillSymbol([2, 0, 0, 255]) },
                    { value: '1.5', symbol: fillSymbol([3, 0, 0, 255]) },
                    { value: 'A', symbol: fillSymbol([4, 0, 0, 255]) },
                ],
            },
        },
    });

    const color = (k: unknown): unknown => evaluate(style, 'esri-layer', 'fill-color', { k });

    assert.equal(color(1), 'rgba(1,0,0,1)');
    assert.equal(color('1'), 'rgba(1,0,0,1)');
    assert.equal(color('A'), 'rgba(2,0,0,1)');
    assert.equal(color(1.5), 'rgba(3,0,0,1)');
    assert.equal(color('B'), 'rgba(9,9,9,1)');
    assert.equal(color(null), 'rgba(9,9,9,1)');
    assert.equal(layer(style, 'esri-layer').filter, undefined);
});

test('StyleJSON - unique values driven by an Arcade expression fall back to one symbol', () => {
    // https://services9.arcgis.com/RHVPKKiFTONKtxq3/arcgis/rest/services/Live_Stream_Gauges_v1/FeatureServer/0
    const metadata = fixture('stream-gauges');
    assert.equal(metadata.drawingInfo.renderer.field1, undefined);
    assert.match(metadata.drawingInfo.renderer.valueExpression, /HasKey/);

    const style = build(metadata);

    assert.deepEqual(ids(style), ['esri-layer']);
    assert.equal(layer(style, 'esri-layer').filter, undefined);
    assert.ok(warnings(style).some((warning) => warning.includes('Unique value renderer is driven by an Arcade expression')));
    assert.ok(warnings(style).some((warning) => warning.includes('sizeInfo')));
});

test('StyleJSON - unique values driven by a trivial Arcade field reference', () => {
    // Ref: https://developers.arcgis.com/rest/services-reference/enterprise/renderer-objects/#unique-value-renderer
    const style = build({
        drawingInfo: {
            renderer: {
                type: 'uniqueValue',
                valueExpression: '$feature.status',
                uniqueValueInfos: [
                    { value: 'open', symbol: { type: 'esriSLS', style: 'esriSLSSolid', color: [0, 255, 0, 255], width: 1 } },
                ],
            },
        },
    });

    assert.equal(shown(style, 'esri-layer', { status: 'open' }), true);
    assert.equal(shown(style, 'esri-layer', { status: 'closed' }), false);
    assert.deepEqual(warnings(style), []);
});

// ---------------------------------------------------------------------
// Class breaks renderers
// ---------------------------------------------------------------------

test('StyleJSON - class breaks select the class whose range contains the value', () => {
    // https://sampleserver6.arcgisonline.com/arcgis/rest/services/Census/MapServer/0
    const metadata = fixture('census-block-points');
    const renderer = metadata.drawingInfo.renderer;
    assert.equal(renderer.minValue, 0);
    assert.deepEqual(renderer.classBreakInfos.map((info) => info.classMaxValue), [61, 264, 759, 1900, 9409]);

    const style = build(metadata);
    const radius = (POP2000: unknown): unknown => evaluate(style, 'esri-layer', 'circle-radius', { POP2000 });

    // Sizes are 4, 7.5, 11, 14.5 and 18pt; a class includes its upper bound
    assert.equal(radius(0), radiusPx(4));
    assert.equal(radius(61), radiusPx(4));
    assert.equal(radius(61.5), radiusPx(7.5));
    assert.equal(radius(264), radiusPx(7.5));
    assert.equal(radius(265), radiusPx(11));
    assert.equal(radius(1900), radiusPx(14.5));
    assert.equal(radius(1901), radiusPx(18));
    assert.equal(radius(9409), radiusPx(18));
});

test('StyleJSON - class breaks without a default symbol hide out of range and null values', () => {
    // https://sampleserver6.arcgisonline.com/arcgis/rest/services/Census/MapServer/0
    const metadata = fixture('census-block-points');
    assert.equal(metadata.drawingInfo.renderer.defaultSymbol, undefined);

    const style = build(metadata);

    assert.equal(shown(style, 'esri-layer', { POP2000: 0 }), true);
    assert.equal(shown(style, 'esri-layer', { POP2000: 9409 }), true);
    assert.equal(shown(style, 'esri-layer', { POP2000: -1 }), false);
    assert.equal(shown(style, 'esri-layer', { POP2000: 9410 }), false);
    assert.equal(shown(style, 'esri-layer', { POP2000: null }), false);
    assert.equal(shown(style, 'esri-layer', { POP2000: 'many' }), false);
    assert.equal(shown(style, 'esri-layer', {}), false);
});

test('StyleJSON - class breaks with picture markers', () => {
    // https://sampleserver6.arcgisonline.com/arcgis/rest/services/Earthquakes_Since1970/MapServer/0
    const metadata = fixture('earthquakes');
    const renderer = metadata.drawingInfo.renderer;
    assert.equal(renderer.minValue, 1.6);

    const style = build(metadata);
    const image = (magnitude: number): unknown => {
        const id = evaluate(style, 'esri-layer', 'icon-image', { magnitude });
        return sprites(style).find((sprite) => sprite.id === id)?.imageData;
    };

    assert.equal(image(1.6), renderer.classBreakInfos[0].symbol.imageData);
    assert.equal(image(5), renderer.classBreakInfos[0].symbol.imageData);
    assert.equal(image(5.5), renderer.classBreakInfos[1].symbol.imageData);
    assert.equal(image(6.9), renderer.classBreakInfos[2].symbol.imageData);
    assert.equal(image(7), renderer.classBreakInfos[3].symbol.imageData);

    assert.equal(shown(style, 'esri-layer', { magnitude: 1.5 }), false);
    assert.equal(shown(style, 'esri-layer', { magnitude: 9.1 }), false);
});

test('StyleJSON - class breaks with a default symbol and unsorted classes', () => {
    // "classMaxValue ... the minimum value is the previous class's max or minValue"
    // Ref: https://developers.arcgis.com/rest/services-reference/enterprise/renderer-objects/#class-breaks-renderer
    const style = build({
        drawingInfo: {
            renderer: {
                type: 'classBreaks',
                field: 'v',
                minValue: 0,
                defaultSymbol: fillSymbol([9, 9, 9, 255]),
                classBreakInfos: [
                    { classMaxValue: 30, symbol: fillSymbol([0, 0, 255, 255]) },
                    { classMaxValue: 10, symbol: fillSymbol([255, 0, 0, 255]) },
                    { classMaxValue: 20, symbol: fillSymbol([0, 255, 0, 255]) },
                ],
            },
        },
    });

    const color = (v: unknown): unknown => evaluate(style, 'esri-layer', 'fill-color', { v });

    assert.equal(color(0), 'rgba(255,0,0,1)');
    assert.equal(color(5), 'rgba(255,0,0,1)');
    assert.equal(color(10), 'rgba(255,0,0,1)');
    assert.equal(color(15), 'rgba(0,255,0,1)');
    assert.equal(color(25), 'rgba(0,0,255,1)');
    assert.equal(color(30), 'rgba(0,0,255,1)');
    assert.equal(color(-5), 'rgba(9,9,9,1)');
    assert.equal(color(35), 'rgba(9,9,9,1)');
    assert.equal(color(null), 'rgba(9,9,9,1)');
    assert.equal(layer(style, 'esri-layer').filter, undefined);
});

test('StyleJSON - class breaks with explicit classMinValue gaps', () => {
    // Ref: https://developers.arcgis.com/rest/services-reference/enterprise/renderer-objects/#class-breaks-renderer
    const style = build({
        drawingInfo: {
            renderer: {
                type: 'classBreaks',
                field: 'v',
                classBreakInfos: [
                    { classMinValue: 0, classMaxValue: 10, symbol: lineSymbol([255, 0, 0, 255]) },
                    { classMinValue: 20, classMaxValue: 30, symbol: lineSymbol([0, 0, 255, 255]) },
                ],
            },
        },
    });

    assert.deepEqual([-1, 0, 10, 15, 20, 30, 31].map((v) => shown(style, 'esri-layer', { v })), [false, true, true, false, true, true, false]);
    assert.equal(evaluate(style, 'esri-layer', 'line-color', { v: 25 }), 'rgba(0,0,255,1)');
});

test('StyleJSON - class breaks with mixed symbol types and normalisation', () => {
    // Ref: https://developers.arcgis.com/rest/services-reference/enterprise/renderer-objects/#class-breaks-renderer
    const style = build({
        geometryType: 'esriGeometryPoint',
        drawingInfo: {
            renderer: {
                type: 'classBreaks',
                field: 'pop',
                normalizationType: 'esriNormalizeByField',
                normalizationField: 'area',
                minValue: 0,
                defaultSymbol: { type: 'esriSMS', style: 'esriSMSCircle', color: [9, 9, 9, 255], size: 4 },
                classBreakInfos: [
                    { classMaxValue: 10, symbol: { type: 'esriSMS', style: 'esriSMSCircle', color: [255, 0, 0, 255], size: 6 } },
                    { classMaxValue: 20, symbol: { type: 'esriSMS', style: 'esriSMSDiamond', color: [0, 0, 255, 255], size: 6 } },
                ],
            },
        },
    });

    assert.deepEqual(ids(style), ['esri-layer-circle', 'esri-layer-icon']);

    const drawn = (properties: Properties): string[] => ids(style).filter((id) => shown(style, id, properties));

    assert.deepEqual(drawn({ pop: 50, area: 10 }), ['esri-layer-circle']);
    assert.equal(evaluate(style, 'esri-layer-circle', 'circle-color', { pop: 50, area: 10 }), 'rgba(255,0,0,1)');
    assert.deepEqual(drawn({ pop: 150, area: 10 }), ['esri-layer-icon']);

    // Out of range, unnormalisable and null values use the default symbol
    for (const properties of [{ pop: 500, area: 10 }, { pop: 5, area: 0 }, { pop: null, area: 10 }]) {
        assert.deepEqual(drawn(properties), ['esri-layer-circle']);
        assert.equal(evaluate(style, 'esri-layer-circle', 'circle-color', properties), 'rgba(9,9,9,1)');
    }
});

test('StyleJSON - class breaks driven by an Arcade expression fall back to one symbol', () => {
    // https://sampleserver6.arcgisonline.com/arcgis/rest/services/NYTimes_Covid19Cases_USCounties/MapServer/0
    const metadata = fixture('covid-counties');
    assert.equal(metadata.drawingInfo.renderer.valueExpression, '($feature.cases / $feature.TOTPOP_CY) * 100000');

    const style = build(metadata);

    assert.deepEqual(ids(style), ['esri-layer', 'esri-layer-outline']);
    assert.equal(typeof layer(style, 'esri-layer').paint?.['fill-color'], 'string');
    assert.ok(warnings(style).some((warning) => warning.includes('Class breaks renderer is driven by an Arcade expression')));
});

// ---------------------------------------------------------------------
// Visual variables
// ---------------------------------------------------------------------

test('StyleJSON - sizeInfo scales circles between minSize and maxSize', () => {
    // https://services.arcgis.com/V6ZHFr6zdgNZuVG0/arcgis/rest/services/Landscape_Trees/FeatureServer/0
    const metadata = fixture('landscape-trees');
    const [variable] = metadata.drawingInfo.renderer.visualVariables;
    assert.deepEqual(
        [variable.type, variable.minSize, variable.maxSize, variable.minDataValue, variable.maxDataValue],
        ['sizeInfo', 6, 37.5, 0, 13228],
    );

    const style = build(metadata);
    const radius = (C_Storage: unknown): unknown => evaluate(style, 'esri-layer', 'circle-radius', { C_Storage });

    // Sizes are diameters in points
    assert.equal(radius(0), 4);
    assert.equal(radius(13228), 25);
    assert.equal(radius(6614), 14.5);
    assert.equal(radius(-100), 4);
    assert.equal(radius(99999), 25);
    assert.equal(shown(style, 'esri-layer', { C_Storage: 5 }), true);
    assert.equal(shown(style, 'esri-layer', { C_Storage: null }), false);
});

test('StyleJSON - sizeInfo combined with unique values and layer transparency', () => {
    // https://services3.arcgis.com/T4QMspbfLg3qTGWY/arcgis/rest/services/WFIGS_Incident_Locations_Current/FeatureServer/0
    const metadata = fixture('wfigs-incidents');
    assert.equal(metadata.drawingInfo.transparency, 17);

    const style = build(metadata);
    const properties = { IncidentTypeCategory: 'RX', IncidentSize: 10000.1 };

    assert.equal(evaluate(style, 'esri-layer', 'circle-color', properties), 'rgba(255,170,0,1)');
    assert.equal(evaluate(style, 'esri-layer', 'circle-radius', properties), 12);
    assert.equal(evaluate(style, 'esri-layer', 'circle-radius', { ...properties, IncidentSize: 1 }), 4);

    // Features without a size keep the symbol's own 6pt size
    assert.equal(evaluate(style, 'esri-layer', 'circle-radius', { ...properties, IncidentSize: null }), 4);

    assert.equal(layer(style, 'esri-layer').paint?.['circle-opacity'], 0.83);
    assert.equal(shown(style, 'esri-layer', { IncidentTypeCategory: 'XX' }), false);
});

test('StyleJSON - sizeInfo scales picture markers with icon-size', () => {
    // https://services.arcgis.com/P3ePLMYs2RVChkJx/arcgis/rest/services/World_Cities/FeatureServer/0
    const metadata = fixture('world-cities');
    const renderer = metadata.drawingInfo.renderer;
    const variable = renderer.visualVariables.find((candidate) => candidate.type === 'sizeInfo');
    assert.ok(variable);
    assert.equal(renderer.classBreakInfos[0].symbol.type, 'esriPMS');

    const style = build(metadata);
    const [sprite] = sprites(style);
    const field = variable.field;

    const size = (value: number): number => evaluate(style, 'esri-layer', 'icon-size', { [field]: value }) as number;
    const expected = (pt: number): number => pt * 4 / 3 / sprite.width;

    if (Array.isArray(variable.stops)) {
        for (const stop of variable.stops) {
            assert.ok(Math.abs(size(stop.value) - expected(stop.size)) < 0.01);
        }
    } else {
        assert.ok(Math.abs(size(variable.minDataValue) - expected(variable.minSize)) < 0.01);
        assert.ok(Math.abs(size(variable.maxDataValue) - expected(variable.maxSize)) < 0.01);
    }
});

test('StyleJSON - colorInfo interpolates between stops', () => {
    // https://services.arcgis.com/V6ZHFr6zdgNZuVG0/arcgis/rest/services/weather_stations_010417/FeatureServer/0
    const metadata = fixture('weather-stations');
    const [variable] = metadata.drawingInfo.renderer.visualVariables;
    assert.equal(variable.type, 'colorInfo');
    assert.equal(metadata.drawingInfo.transparency, 20);

    const style = build(metadata);

    for (const stop of variable.stops) {
        const [r, g, b] = stop.color;
        assert.equal(evaluate(style, 'esri-layer', 'circle-color', { [variable.field]: stop.value }), `rgba(${r},${g},${b},1)`);
    }

    const [first, second] = variable.stops;
    const between = evaluate(style, 'esri-layer', 'circle-color', { [variable.field]: (first.value + second.value) / 2 });
    assert.notEqual(between, evaluate(style, 'esri-layer', 'circle-color', { [variable.field]: first.value }));
    assert.notEqual(between, evaluate(style, 'esri-layer', 'circle-color', { [variable.field]: second.value }));

    assert.equal(layer(style, 'esri-layer').paint?.['circle-opacity'], 0.8);
});

test('StyleJSON - colorInfo leaves features without a value on the default symbol', () => {
    // https://services.arcgis.com/P3ePLMYs2RVChkJx/arcgis/rest/services/ACS_Median_Income_by_Race_and_Age_Selp_Emp_Boundaries/FeatureServer/2
    const metadata = fixture('acs-income-tracts');
    const renderer = metadata.drawingInfo.renderer;
    assert.equal(renderer.defaultLabel, 'No Value');

    const style = build(metadata);
    const [r, g, b] = renderer.defaultSymbol.color;

    assert.equal(evaluate(style, 'esri-layer', 'fill-color', { B19049_001E: null }), `rgba(${r},${g},${b},1)`);
    assert.equal(evaluate(style, 'esri-layer', 'fill-color', { B19049_001E: 37800 }), 'rgba(67,78,150,1)');
    assert.equal(evaluate(style, 'esri-layer', 'fill-color', { B19049_001E: 1 }), 'rgba(67,78,150,1)');

    // The default symbol's outline is fully transparent
    assert.equal(shown(style, 'esri-layer', { B19049_001E: null }), true);
    assert.equal(shown(style, 'esri-layer-outline', { B19049_001E: null }), false);
    assert.equal(shown(style, 'esri-layer-outline', { B19049_001E: 50000 }), true);
});

test('StyleJSON - markers on polygons with size, transparency, normalisation and a background fill', () => {
    // https://services.arcgis.com/V6ZHFr6zdgNZuVG0/arcgis/rest/services/counties_politics_poverty/FeatureServer/0
    const metadata = fixture('counties-politics-poverty');
    const renderer = metadata.drawingInfo.renderer;
    assert.equal(metadata.geometryType, 'esriGeometryPolygon');
    assert.equal(renderer.classBreakInfos[0].symbol.type, 'esriSMS');
    assert.deepEqual(renderer.visualVariables.map((v) => v.type), ['colorInfo', 'transparencyInfo', 'sizeInfo']);

    const style = build(metadata);

    // The background fill is transparent so only its outline is drawn below the markers
    assert.deepEqual(ids(style), ['esri-background-outline', 'esri-layer']);

    // A circle layer would draw on every polygon vertex
    const marker = layer(style, 'esri-layer');
    assert.equal(marker.type, 'symbol');
    assert.ok(svg(style, marker.layout?.['icon-image']).includes('<circle'));

    const transparency = renderer.visualVariables[1];
    assert.equal(transparency.normalizationField, 'TOTPOP_CY');

    for (const stop of transparency.stops) {
        const properties = { MP06024a_B: 1, MP06025a_B: 1, POP_POVERTY: stop.value * 1000, TOTPOP_CY: 1000 };
        const opacity = evaluate(style, 'esri-layer', 'icon-opacity', properties) as number;
        assert.ok(Math.abs(opacity - (1 - stop.transparency / 100)) < 0.001);
    }

    assert.equal(evaluate(style, 'esri-layer', 'icon-opacity', { POP_POVERTY: 5, TOTPOP_CY: 0 }), 1);
    assert.ok(warnings(style).includes('Visual variable colorInfo cannot be applied to image symbols'));
});

test('StyleJSON - rotationInfo rotates icons by a field', () => {
    // https://sampleserver6.arcgisonline.com/arcgis/rest/services/Wildfire/FeatureServer/0
    const metadata = fixture('wildfire-points');
    assert.deepEqual(metadata.drawingInfo.renderer.visualVariables, [{
        type: 'rotationInfo',
        field: 'rotation',
        rotationType: 'geographic',
    }]);

    const style = build(metadata);
    const icon = layer(style, 'esri-layer-icon');

    assert.equal(icon.layout?.['icon-rotation-alignment'], 'map');
    assert.equal(evaluate(style, 'esri-layer-icon', 'icon-rotate', { rotation: 45 }), 45);
    assert.equal(evaluate(style, 'esri-layer-icon', 'icon-rotate', { rotation: null }), 0);

    // Arithmetic rotation is counter-clockwise from east
    metadata.drawingInfo.renderer.visualVariables[0].rotationType = 'arithmetic';
    const arithmetic = build(metadata);
    assert.equal(evaluate(arithmetic, 'esri-layer-icon', 'icon-rotate', { rotation: 0 }), 90);
    assert.equal(evaluate(arithmetic, 'esri-layer-icon', 'icon-rotate', { rotation: 90 }), 0);
});

test('StyleJSON - legacy rotationExpression', () => {
    // Ref: https://developers.arcgis.com/rest/services-reference/enterprise/renderer-objects/#simple-renderer
    const style = build({
        drawingInfo: {
            renderer: {
                type: 'simple',
                rotationType: 'geographic',
                rotationExpression: '[HEADING]',
                symbol: { type: 'esriSMS', style: 'esriSMSTriangle', color: [0, 0, 0, 255], size: 10 },
            },
        },
    });

    assert.equal(evaluate(style, 'esri-layer', 'icon-rotate', { HEADING: 270 }), 270);
});

test('StyleJSON - visual variables driven by Arcade are reported and ignored', () => {
    // https://services9.arcgis.com/RHVPKKiFTONKtxq3/arcgis/rest/services/NOAA_METAR_current_wind_speed_direction_v1/FeatureServer/0
    const metadata = fixture('metar-stations');
    const variable = metadata.drawingInfo.renderer.visualVariables.find((v) => v.type === 'rotationInfo');
    assert.equal(typeof variable?.valueExpression, 'string');

    const style = build(metadata);

    assert.equal(layer(style, 'esri-layer').layout?.['icon-rotation-alignment'], undefined);
    assert.ok(warnings(style).includes('Visual variable rotationInfo is driven by an expression and was ignored'));
});

// ---------------------------------------------------------------------
// Heatmaps & unsupported input
// ---------------------------------------------------------------------

test('StyleJSON - heatmap renderer', () => {
    // Example heatmap renderer
    // Ref: https://developers.arcgis.com/web-map-specification/objects/heatmapRenderer/
    const style = build({
        geometryType: 'esriGeometryPoint',
        drawingInfo: {
            renderer: {
                type: 'heatmap',
                blurRadius: 10,
                colorStops: [
                    { ratio: 0, color: [133, 193, 200, 0] },
                    { ratio: 0.01, color: [133, 193, 200, 0] },
                    { ratio: 0.01, color: [133, 193, 200, 178] },
                    { ratio: 0.5, color: [237, 203, 128, 178] },
                    { ratio: 1, color: [249, 187, 92, 178] },
                ],
                field: 'Magnitude',
                maxPixelIntensity: 1249.2897582229123,
                minPixelIntensity: 0,
            },
            transparency: 25,
        },
    });

    assert.deepEqual(ids(style), ['esri-layer']);

    const heatmap = layer(style, 'esri-layer');
    assert.equal(heatmap.type, 'heatmap');
    assert.equal(heatmap.paint?.['heatmap-radius'], 13.33);
    assert.equal(heatmap.paint?.['heatmap-opacity'], 0.75);
    assert.deepEqual(heatmap.paint?.['heatmap-color'], [
        'interpolate', ['linear'], ['heatmap-density'],
        0, 'rgba(133,193,200,0)',
        0.01, 'rgba(133,193,200,0)',
        0.5, 'rgba(237,203,128,0.698)',
        1, 'rgba(249,187,92,0.698)',
    ]);
    assert.equal(evaluate(style, 'esri-layer', 'heatmap-weight', { Magnitude: 4.5 }), 4.5);
    assert.equal(evaluate(style, 'esri-layer', 'heatmap-weight', { Magnitude: null }), 0);
});

test('StyleJSON - unsupported renderers and symbols are reported without throwing', () => {
    // Renderer and symbol types outside the REST symbol objects, such as CIM
    // Ref: https://developers.arcgis.com/rest/services-reference/enterprise/renderer-objects/ and https://developers.arcgis.com/web-map-specification/objects/CIMSymbolReference/
    const dotDensity = build({ drawingInfo: { renderer: { type: 'dotDensity' } } });
    assert.deepEqual(dotDensity.layers, []);
    assert.deepEqual(warnings(dotDensity), ['Unsupported renderer type dotDensity']);

    const cim = build({
        drawingInfo: {
            renderer: {
                type: 'uniqueValue',
                field1: 'k',
                uniqueValueInfos: [
                    { value: 'A', symbol: { type: 'CIMSymbolReference' } },
                    { value: 'B', symbol: { type: 'esriSLS', style: 'esriSLSSolid', color: [0, 0, 0, 255], width: 1 } },
                ],
            },
            labelingInfo: [{ labelExpression: '[NAME]', symbol: { type: 'esriTS', color: [0, 0, 0, 255] } }],
        },
    });

    assert.deepEqual(ids(cim), ['esri-layer', 'esri-label-0']);
    assert.equal(shown(cim, 'esri-layer', { k: 'A' }), false);
    assert.equal(shown(cim, 'esri-layer', { k: 'B' }), true);
    assert.deepEqual(warnings(cim), ['Unsupported symbol type CIMSymbolReference']);
});

test('StyleJSON - missing or empty drawing info', () => {
    // drawingInfo is absent on tables and group layers
    // Ref: https://developers.arcgis.com/rest/services-reference/enterprise/layer-feature-service/
    for (const metadata of [{}, null, { drawingInfo: null }, { drawingInfo: {} }, simple(null), { drawingInfo: { renderer: { type: 'uniqueValue', field1: 'a' } } }]) {
        const style = build(metadata);
        assert.deepEqual(style.layers, []);
        assert.deepEqual(style.sources, { esri: { type: 'vector' } });
        assert.equal(style.metadata, undefined);
    }
});

// ---------------------------------------------------------------------
// Labeling
// ---------------------------------------------------------------------

test('StyleJSON - label with a single field, placement, font and halo', () => {
    // https://sampleserver6.arcgisonline.com/arcgis/rest/services/Wildfire/FeatureServer/0
    const metadata = fixture('wildfire-points');
    const [info] = metadata.drawingInfo.labelingInfo;
    assert.equal(info.labelExpression, '[Description]');
    assert.equal(info.labelPlacement, 'esriServerPointLabelPlacementAboveRight');

    const style = build(metadata);

    // The label expression's field is resolved to the layer's "description" field
    assert.deepEqual(layer(style, 'esri-label-0'), {
        id: 'esri-label-0',
        source: 'esri',
        'source-layer': 'out',
        type: 'symbol',
        layout: {
            'text-field': ['get', 'description'],
            'text-font': ['Arial Regular', 'Arial'],
            'text-size': 13.33,
            'text-anchor': 'bottom-left',
            'text-offset': [0.5, -0.5],
        },
        paint: {
            'text-color': 'rgba(0,0,0,1)',
            'text-halo-color': 'rgba(255,255,255,1)',
            'text-halo-width': 2.67,
        },
    });
});

test('StyleJSON - label expression with CONCAT and NEWLINE', () => {
    // https://sampleserver6.arcgisonline.com/arcgis/rest/services/Military/FeatureServer/6
    const metadata = fixture('military-hostile-units');
    const [info] = metadata.drawingInfo.labelingInfo;
    assert.equal(info.labelExpression, '[UniqueDesignation] CONCAT  NEWLINE  CONCAT [Speed]');
    assert.equal(info.deconflictionStrategy, 'none');

    const style = build(metadata);
    const label = layer(style, 'esri-label-0');

    assert.equal(evaluate(style, 'esri-label-0', 'text-field', { uniquedesignation: '2-1 AR', speed: 12 }), '2-1 AR\n12');
    assert.equal(label.layout?.['text-anchor'], 'top-left');
    assert.equal(label.layout?.['text-allow-overlap'], true);
});

test('StyleJSON - label expression functions and literals', () => {
    // "[NAME] CONCAT NEWLINE CONCAT ...", UCASE, LCASE and ROUND
    // Ref: https://developers.arcgis.com/rest/services-reference/enterprise/labeling-objects/
    const style = build({
        drawingInfo: {
            labelingInfo: [
                { labelExpression: '"State of " CONCAT UCASE([NAME])', symbol: { type: 'esriTS' } },
                { labelExpression: 'LCASE([NAME]) CONCAT ": " CONCAT ROUND([AREA], 1)', symbol: { type: 'esriTS' } },
                { labelExpression: '[dbo.States.NAME]', symbol: { type: 'esriTS' } },
                { labelExpression: '"{static}"', symbol: { type: 'esriTS' } },
                { labelExpression: 'FORMATDATETIME([WHEN])', symbol: { type: 'esriTS' } },
                { labelExpression: '', symbol: { type: 'esriTS' } },
            ],
        },
        fields: [{ name: 'NAME' }, { name: 'AREA' }],
    });

    assert.deepEqual(ids(style), ['esri-label-0', 'esri-label-1', 'esri-label-2', 'esri-label-3']);

    const properties = { NAME: 'Colorado', AREA: 104.094 };
    assert.equal(evaluate(style, 'esri-label-0', 'text-field', properties), 'State of COLORADO');
    assert.equal(evaluate(style, 'esri-label-1', 'text-field', properties), 'colorado: 104.1');
    assert.equal(evaluate(style, 'esri-label-2', 'text-field', properties), 'Colorado');
    assert.equal(evaluate(style, 'esri-label-3', 'text-field', properties), '{static}');

    assert.equal(warnings(style).length, 2);
    assert.match(warnings(style)[0], /Label class 4 was skipped/);
    assert.match(warnings(style)[1], /Label class 5 was skipped/);
});

test('StyleJSON - Arcade label expressions', () => {
    // "expression": "$feature[\"NAME\"]"
    // Ref: https://developers.arcgis.com/web-map-specification/objects/labelExpressionInfo/
    const style = build({
        drawingInfo: {
            labelingInfo: [
                arcadeLabel('$feature["NAME"]'),
                arcadeLabel('$feature.NAME + TextFormatting.NewLine + Upper($feature.TYPE)'),
                arcadeLabel('Round($feature.POP, 0) + " people"'),
                arcadeLabel('DefaultValue($feature.ALT, \'n/a\')'),
                arcadeLabel('$feature.A + $feature.B'),
                { labelExpressionInfo: { value: '{NAME} ({TYPE})' }, symbol: { type: 'esriTS' } },
            ],
        },
    });

    const properties = { NAME: 'Denver', TYPE: 'city', POP: 715522.4 };

    assert.equal(evaluate(style, 'esri-label-0', 'text-field', properties), 'Denver');
    assert.equal(evaluate(style, 'esri-label-1', 'text-field', properties), 'Denver\nCITY');
    assert.equal(evaluate(style, 'esri-label-2', 'text-field', properties), '715522 people');
    assert.equal(evaluate(style, 'esri-label-3', 'text-field', properties), 'n/a');
    assert.equal(evaluate(style, 'esri-label-5', 'text-field', properties), 'Denver (city)');

    // "+" between two fields may be addition, so the class is skipped
    assert.equal(ids(style).includes('esri-label-4'), false);
    assert.equal(warnings(style).length, 1);
});

test('StyleJSON - multi-statement Arcade label is skipped with a warning', () => {
    // https://services9.arcgis.com/RHVPKKiFTONKtxq3/arcgis/rest/services/USGS_Seismic_Data_v1/FeatureServer/0
    const metadata = fixture('usgs-seismic');
    assert.match(metadata.drawingInfo.labelingInfo[0].labelExpressionInfo.expression, /^var PAGER=\$feature\.alert/);

    const style = build(metadata);

    assert.deepEqual(ids(style), ['esri-layer']);
    assert.equal(warnings(style).length, 1);
    assert.match(warnings(style)[0], /Label class 0 was skipped/);
});

test('StyleJSON - label where clauses become filters', () => {
    // https://services.arcgis.com/P3ePLMYs2RVChkJx/arcgis/rest/services/USA_Freeway_System/FeatureServer/2
    const metadata = fixture('usa-freeways-detail');
    assert.deepEqual(metadata.drawingInfo.labelingInfo.map((info) => info.where), [
        '"CLASS" = \'I\'',
        '"CLASS" = \'U\'',
        '"CLASS" <> \'I\' AND "CLASS" <> \'U\' AND "CLASS" <> \'O\'',
    ]);

    const style = build(metadata);
    const labelled = (CLASS: string): string[] => ['esri-label-0', 'esri-label-1', 'esri-label-2'].filter((id) => shown(style, id, { CLASS }));

    assert.deepEqual(labelled('I'), ['esri-label-0']);
    assert.deepEqual(labelled('U'), ['esri-label-1']);
    assert.deepEqual(labelled('S'), ['esri-label-2']);
    assert.deepEqual(labelled('O'), []);

    assert.equal(layer(style, 'esri-label-0').layout?.['symbol-placement'], 'line');
});

test('StyleJSON - label where clause on a numeric field', () => {
    // https://hydro.nationalmap.gov/arcgis/rest/services/nhd/MapServer/6
    const metadata = fixture('nhd-flowline');
    const [info] = metadata.drawingInfo.labelingInfo;
    assert.equal(info.where, '"FTYPE" <> 558');
    assert.equal(info.labelPlacement, 'esriServerLinePlacementAboveAlong');

    const style = build(metadata);
    const label = layer(style, 'esri-label-0');

    assert.equal(shown(style, 'esri-label-0', { ftype: 460 }), true);
    assert.equal(shown(style, 'esri-label-0', { ftype: 558 }), false);
    assert.equal(label.layout?.['symbol-placement'], 'line');
    assert.equal(label.layout?.['text-anchor'], 'bottom');
    assert.deepEqual(label.layout?.['text-font'], ['Times New Roman Bold Italic', 'Times New Roman']);
});

test('StyleJSON - label where clause with LIKE, OR and NOT LIKE', () => {
    // https://tigerweb.geo.census.gov/arcgis/rest/services/TIGERweb/Transportation/MapServer/2
    const metadata = fixture('tiger-primary-roads');
    const [info] = metadata.drawingInfo.labelingInfo;
    assert.match(info.where, /^\("PRETYPEABRV" LIKE 'I-%' OR "NAME" LIKE 'I-%'\) and\s+\(basename NOT like '%-%'/);

    const style = build(metadata);
    assert.deepEqual(warnings(style), []);

    const label = style.layers.find((l) => l.type === 'symbol');
    assert.ok(label);

    assert.equal(shown(style, label.id, { PRETYPEABRV: 'I-', NAME: 'I- 70', BASENAME: '70' }), true);
    assert.equal(shown(style, label.id, { PRETYPEABRV: 'US Hwy', NAME: 'US Hwy 6', BASENAME: '6' }), false);
    assert.equal(shown(style, label.id, { PRETYPEABRV: 'I-', NAME: 'I- 70 Bus', BASENAME: '70 Bus' }), false);
});

test('StyleJSON - where clause operators', () => {
    // SQL-92 where clause
    // Ref: https://developers.arcgis.com/rest/services-reference/enterprise/query-feature-service-layer/#where
    const style = build({
        drawingInfo: {
            labelingInfo: [
                'POP > 1000 AND POP <= 5000',
                'TYPE IN (\'a\', \'b\') OR CODE NOT IN (1, 2)',
                'NAME IS NOT NULL AND ALT IS NULL',
                'POP BETWEEN 10 AND 20',
                'NOT (UPPER(NAME) = \'DENVER\')',
                'NAME LIKE \'%ville\'',
                '1=1',
                '1 = 0',
                'NAME = \'O\'\'Brien\'',
                'UPDATED > CURRENT_TIMESTAMP - INTERVAL \'1\' DAY',
                'TEMP < -5.5',
            ].map((where) => ({ labelExpression: '[NAME]', where, symbol: { type: 'esriTS' } })),
        },
    });

    const match = (i: number, properties: Properties): boolean => shown(style, `esri-label-${i}`, properties);

    assert.deepEqual([match(0, { POP: 1000 }), match(0, { POP: 5000 }), match(0, { POP: null })], [false, true, false]);
    assert.deepEqual([match(1, { TYPE: 'b', CODE: 1 }), match(1, { TYPE: 'c', CODE: 1 }), match(1, { TYPE: 'c', CODE: 3 })], [true, false, true]);
    assert.deepEqual([match(2, { NAME: 'x' }), match(2, { NAME: 'x', ALT: 1 }), match(2, {})], [true, false, false]);
    assert.deepEqual([match(3, { POP: 10 }), match(3, { POP: 20 }), match(3, { POP: 21 })], [true, true, false]);
    assert.deepEqual([match(4, { NAME: 'Denver' }), match(4, { NAME: 'Golden' })], [false, true]);
    assert.deepEqual([match(5, { NAME: 'Louisville' }), match(5, { NAME: 'Villeneuve' }), match(5, { NAME: 'le' })], [true, false, false]);
    assert.equal(layer(style, 'esri-label-6').filter, undefined);
    assert.equal(ids(style).includes('esri-label-7'), false);
    assert.deepEqual([match(8, { NAME: 'O\'Brien' }), match(8, { NAME: 'OBrien' })], [true, false]);
    assert.equal(ids(style).includes('esri-label-9'), false);
    assert.deepEqual([match(10, { TEMP: -6 }), match(10, { TEMP: 0 })], [true, false]);

    assert.equal(warnings(style).length, 1);
    assert.match(warnings(style)[0], /Label class 9 was skipped/);
});

test('StyleJSON - label and layer scale ranges become zoom ranges', () => {
    // https://services.arcgis.com/P3ePLMYs2RVChkJx/arcgis/rest/services/USA_Counties_Generalized_Boundaries/FeatureServer/0
    const metadata = fixture('usa-counties');
    assert.deepEqual([metadata.minScale, metadata.maxScale], [40000000, 0]);
    assert.deepEqual([metadata.drawingInfo.labelingInfo[0].minScale, metadata.drawingInfo.labelingInfo[0].maxScale], [4000000, 3000001]);

    const style = build(metadata);

    // minScale is the furthest out a layer is drawn, so it sets minzoom.
    // ArcGIS level 5 is 1:18489298 with 256px tiles, which is MapLibre zoom 4
    const fill = layer(style, 'esri-layer');
    assert.equal(fill.minzoom, 2.89);
    assert.equal(fill.maxzoom, undefined);

    const label = layer(style, 'esri-label-0');
    assert.equal(label.minzoom, 6.21);
    assert.equal(label.maxzoom, 6.62);
});

test('StyleJSON - scale to zoom conversion matches the ArcGIS tiling scheme', () => {
    // LODs of the ArcGIS Online web mercator tiling scheme
    // Ref: https://developers.arcgis.com/documentation/mapping-and-location-services/reference/zoom-levels-and-scale/
    assert.equal(minzoomAt(591657527.591555), undefined);
    assert.equal(minzoomAt(295828763.795777), undefined);
    assert.equal(minzoomAt(577790.554289), 9);
    assert.equal(minzoomAt(72223.819286), 12);
    assert.equal(minzoomAt(1128.497176), 18);
    assert.equal(minzoomAt(1), 24);
});

test('StyleJSON - labels are limited to the layer scale range', () => {
    // https://services.arcgis.com/P3ePLMYs2RVChkJx/arcgis/rest/services/USA_Freeway_System/FeatureServer/1
    const metadata = fixture('usa-freeways');
    assert.deepEqual([metadata.minScale, metadata.maxScale], [0, 500001]);

    const style = build(metadata);

    for (const l of style.layers) assert.equal(l.maxzoom, 9.21);
    assert.equal(layer(style, 'esri-layer').minzoom, undefined);
});

// ---------------------------------------------------------------------
// Options
// ---------------------------------------------------------------------

test('StyleJSON - options', () => {
    // https://sampleserver6.arcgisonline.com/arcgis/rest/services/Wildfire/FeatureServer/2
    const style = StyleJSON(fixture('wildfire-polygons') as unknown as EsriMetadata, {
        source: 'wildfire',
        sourceLayer: 'polygons',
        tiles: ['https://example.com/{z}/{x}/{y}.mvt'],
        fontstack: (font) => [font.weight === 'bold' ? 'Open Sans Bold' : 'Open Sans Regular'],
    });

    assert.deepEqual(validateStyleMin(style as unknown as StyleSpecification), []);
    assert.deepEqual(style.sources, { wildfire: { type: 'vector', tiles: ['https://example.com/{z}/{x}/{y}.mvt'] } });
    assert.equal(style.glyphs, undefined);

    for (const l of style.layers) {
        assert.equal(l.source, 'wildfire');
        assert.equal(l['source-layer'], 'polygons');
    }

    assert.deepEqual(layer(style, 'esri-label-0').layout?.['text-font'], ['Open Sans Bold']);
});
