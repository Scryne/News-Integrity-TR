/** esbuild's `binary` loader: the file's bytes, inside the bundle. */
declare module "*.woff2" {
  const bytes: Uint8Array<ArrayBuffer>;
  export default bytes;
}
