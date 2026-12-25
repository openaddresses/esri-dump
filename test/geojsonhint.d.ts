declare module 'geojsonhint' {
    const geojsonhint: {
        hint(input: unknown): Array<{ message: string; line?: number }>;
    };

    export default geojsonhint;
}
