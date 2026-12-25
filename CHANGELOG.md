# CHANGELOG

## Emoji Cheatsheet
- :pencil2: doc updates
- :bug: when fixing a bug
- :rocket: when making general improvements
- :white_check_mark: when adding tests
- :arrow_up: when upgrading dependencies
- :tada: when adding new features

## Version History

### Pending Release

### v6.9.0 - 2026-12-25

- :arrow_up: Update to TypeScript 7 and compile to ES2023
- :rocket: Replace ESLint with strict type-aware OXLint
- :rocket: Type ESRI metadata, features and query responses as `EsriMetadata`, `EsriFeature` and `EsriQueryResponse` in place of `any`
- :bug: `iter` approach emits `error` when the feature count cannot be determined
- :bug: Emit a single `error` from `fetch()` when layer metadata is unusable
- :bug: Features are no longer dropped when an attribute is missing from the layer's fields
- :arrow_up: Update GitHub Actions to latest versions

### v6.8.0 - 2026-12-25

- :tada: Add a `fetch` config option so a caller can supply the function used for every request

### v6.7.0 - 2026-11-29

- :rocket: Increase number of style options for ESRI Feature Server to MapLibre Style conversion
- :white_check_mark: Add tests for new style options

### v6.6.0 - 2026-06-26

- :rocket: Only require extent when using `BBOX` fetch method
- :arrow_up: Update Core Deps

### v6.5.0 - 2026-06-25

- :arrow_up: Update Core Deps

### v6.3.0 - 2026-05-19

- :arrow_up: Update Core Deps

### v6.2.0 - 2026-04-15

- :rocket: Add support for generating StyleJSON from an ESRI Feature Server
- :arrow_up: Update to Typescript 6.0

### v6.1.1 - 2026-03-31

- :bug: Include WKID.json in dist

### v6.1.0 - 2026-03-30

- :rocket: Enable TS Strict Mode

### v6.0.1 - 2026-03-30

- :bug: Ensure center coordinate has no elevation

### v6.0.0 - 2026-03-30

- :rocket: Add TileJSON Fragment support
- :arrow_up: Remove `minimist` in favour of core utils for CLI parsing
- :arrow_up: remove `tape` in favour of `node:test` and `node:assert` for testing
- :arrow_up: Update all other dependencies

### v5.5.1

- :bug: Fix ESRI Dump Approach config

### v5.5.0

- :rocket: Allow QueryTopFeatures option

### v5.4.0

- :rocket: Surface upstream response if no count is present

### v5.3.0

- :bug: If no `esriFeature.geometry` is returned, skip the Feature

### v5.2.0

- :bug: Fix `null` parsing as date in geometry parser
- :rocket: Switch to Flat Config ESLint
- :arrow_up: Update Core Deps

### v5.1.0

- :tada: Add optional config parameter with `map` feature for modifying features with full `Geometry` context

### v5.0.0

- :tada: Support the `format` tag in the Schema for Dates
- :rocket: Return Dates as ISO formatted strings to conform to schema

### v4.6.2

- :bug: Fix the way headers were appended

### v4.6.1

- :arrow_up: Update base deps

### v4.6.0

- :bug: If `meta.count` was 0 the unable to determine count error would be thrown incorrectly

### v4.5.0

- :rocket: Use user provided `where` parameter where possible

### v4.4.1

- :bug: Include built version

### v4.4.0

- :bug: Cleaner error messages in the CLI
- :tada: Set `feature.id` as the OID field
- :bug: Fix double `f=json` when fetching metadata causing a failure

### v4.3.2

- :bug: Don't throw on metadata.fields not being present

### v4.3.1

- :bug: Include dist directory for now

### v4.3.0

- :rocket: Add initial `discovery` mode for finding all services and layers on a server

### v4.2.1

- :bug: Output Schema to STDOut when using CLI

### v4.2.0

- :bug: Use `gzip` Encoding by default

### v4.1.1

- :bug: Fix JS build

### v4.1.0

- :rocket: Be more specific about type of returned schema

### v4.0.0

- :tada: Adds a `schema` mode to allow parsing a Feature Layer as JSON Schema
- :rocket: **Breaking** Update the CLI to have a "mode" that must be specified
- :rocket: Automatically rewind GeoJSON Polygons to enforce the Right-Hand-Rule
- :rocket: Add Support for `--header` param in CLI

### v3.1.0

- :rocket: Fix ESRI Dump Bin

### v3.0.1

- :bug: Include Types Field & Build for ES

### v3.0.0

- :rocket: Migrate library to TypeScript
- :tada: Add support for `params` and `headers` properties in initial config

### v2.0.0

- :tada: Rewrite as ES Module
- :tada: Add BBOX & Iter Fetch Methodologies
