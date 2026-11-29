<h1 align=center>esri-dump</h1>

<p align=center>A Node module to assist with pulling data out of an ESRI ArcGIS REST server into GeoJSON or ImageryURLs</p>

Based On [PyEsriDump](http://github.com/openaddresses/pyesridump) by [@iandees](https://github.com/iandees)

## Install

```sh
npm install -g esri-dump
```

## API

exposes a function, which if you give it a url, will return a stream of the geojson features.

```js
import EsriDump from 'esri-dump';
const esri = new EsriDump(url);

const  featureCollection = {
  type: 'FeatureCollection',
  features: []
}

esri.fetch();

esri.on('type', (type) => {
    //Emitted before any data events
    //emits one of
    // - `MapServer'
    // - `FeatureServer'
});

esri.on('feature', (feature) => {
    featureCollection.features.push(feature);
});

esri.on('done', () => {
    doSomething(null, featureCollection)
});

esri.on('error', (err) => {
    doSomething(err);
});

const tilejson = await esri.tilejson();
```

### MapLibre Style

`stylejson()` converts the layer's `drawingInfo` into a [MapLibre Style](https://maplibre.org/maplibre-style-spec/).

```js
const style = await esri.stylejson({
    source: 'esri',           // source name used by the layers (default: esri)
    sourceLayer: 'out',       // vector tile layer name (default: out)
    tiles: ['https://example.com/{z}/{x}/{y}.mvt']
});
```

| ESRI | MapLibre |
| ---- | -------- |
| Simple, unique value & class breaks renderers | `circle`, `line`, `fill` & `symbol` layers with `match` / `case` expressions |
| Heatmap renderer | `heatmap` layer (intensity is approximate) |
| `colorInfo`, `sizeInfo`, `transparencyInfo` & `rotationInfo` visual variables on a field | `interpolate` expressions |
| Picture markers & fills, non-circle markers, hatched fills | `icon-image` / `fill-pattern` referencing `metadata["esri:sprites"]` |
| `labelingInfo` label expressions, `where`, placement & scale range | `symbol` layers with `text-field`, `filter`, `minzoom` & `maxzoom` |
| Layer `minScale` / `maxScale` & `transparency` | `minzoom` / `maxzoom` & opacity |

The style does not include `glyphs`, so MapLibre GL JS (5.11+) draws labels with locally installed fonts:
`text-font` is `["<family> <Bold|Italic|Regular>", "<family>"]` using the font family named by the ESRI
text symbol. To use a glyph server instead, set `style.glyphs` and pass a `fontstack` function that maps an
ESRI font to the fontstacks it serves.

The style does not include a `sprite`. Every image a layer references is listed in `metadata["esri:sprites"]`
as `{ id, contentType, width, height, imageData | url }` where `width` & `height` are the size in pixels the
image should be displayed at. Generated marker & hatch images are SVG.

```js
for (const sprite of style.metadata['esri:sprites'] || []) {
    const img = new Image();
    img.src = sprite.url || `data:${sprite.contentType};base64,${sprite.imageData}`;
    await img.decode();
    map.addImage(sprite.id, await createImageBitmap(img), { pixelRatio: img.naturalWidth / sprite.width });
}
```

Anything that could not be converted, such as Arcade driven renderers, multi-statement Arcade labels or
CIM symbols, is listed in `metadata["esri:warnings"]`.

## Command Line

Streams a geojson feature collection to stdout

```sh
esri-dump fetch http://services2.bhamaps.com/arcgis/rest/services/AGS_jackson_co_il_taxmap/MapServer/0 > output.geojson
```

## Data Output

### FeatureServer and MapServer

Output from an ESRI `FeatureServer` or an ESRI `MapServer` is returned as GeoJSON as in the example below.

```json
{
    "type": "Feature",
    "properties": {
        "objectid": 1
    },
    "geometry": {
        "type": "Polygon",
        "coordinates": [
            [
                [
                    -65.6231319,
                    31.7127058
                ],
                [
                    -65.6144566,
                    31.7020286
                ],
                [
                    -65.6231319,
                    31.698692
                ],
                [
                    -65.6231319,
                    31.7127058
                ]
            ]
        ]
    }
}
```

# Development

`esri-dump` is written in TypeScript. To compile it locally, run:

```sh
npx tsc
```

See `/dist` for the compiled code.
