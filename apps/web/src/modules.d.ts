// Modul non-JS yang dimuat oleh plugin Cloudflare Vite (aturan bawaan: *.wasm, *.bin).
declare module '*.wasm?module' {
  const module: WebAssembly.Module;
  export default module;
}
declare module '*.bin' {
  const font: ArrayBuffer;
  export default font;
}
