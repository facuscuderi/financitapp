/** Lo que Vite reemplaza al armar el Worker. */
interface ImportMeta {
  readonly env: { readonly DEV: boolean };
}

/** Un archivo como texto (en los tests). */
declare module "*?raw" {
  const texto: string;
  export default texto;
}
