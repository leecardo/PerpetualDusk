/**
 * Build-time injected release version (`vite.config.ts` & `scripts/build_targets.mjs`).
 * Reads `APP_VERSION` / `VITE_APP_VERSION` env override or `package.json#version`.
 * Falls back safely when standalone test harnesses bundle UI modules without `define`.
 */
const RAW_RELEASE_VERSION =
  typeof __APP_RELEASE_VERSION__ === 'string' && __APP_RELEASE_VERSION__.trim().length > 0
    ? __APP_RELEASE_VERSION__.trim()
    : '4.3.0.20';

export const APP_VERSION_RAW = RAW_RELEASE_VERSION;

export const APP_RELEASE_VERSION = /^v/i.test(RAW_RELEASE_VERSION)
  ? RAW_RELEASE_VERSION
  : `v${RAW_RELEASE_VERSION}`;
