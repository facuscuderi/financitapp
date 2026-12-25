/** Lo que Vite reemplaza al armar el Worker. */
interface ImportMeta {
  readonly env: { readonly DEV: boolean };
}
