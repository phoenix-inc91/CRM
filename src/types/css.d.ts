// Plain (non-module) stylesheet imports. Next handles these at build time;
// this declaration only exists so `tsc --noEmit` accepts the side-effect import.
declare module "*.css";
