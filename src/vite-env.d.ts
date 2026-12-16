/// <reference types="vite/client" />

declare const __APP_RELEASE_VERSION__: string | undefined;

declare module 'virtual:perpetual-dusk-inline-sprites' {
  const inlineSprites: Record<string, Record<string, string>> | null;
  export default inlineSprites;
}
