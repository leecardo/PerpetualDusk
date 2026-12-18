/**
 * Single-source release version & Git metadata helper (V4.2-F08).
 * Dynamically derives version strings and report filenames from `package.json#version`,
 * and tolerates exported/archive environments without a `.git` directory.
 */

import { execSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const REPO_ROOT = path.resolve(__dirname, '../..');

export function resolvePackageVersionMeta(root = REPO_ROOT) {
  const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
  const rawVersion = String(pkg.version || '').trim();
  const displayVersion = /^v/i.test(rawVersion) ? rawVersion : `v${rawVersion}`;
  const upperVersion = displayVersion.toUpperCase();
  const slug = rawVersion.toUpperCase().replace(/^V/, '').replace(/[^A-Z0-9]+/g, '_').replace(/^_+|_+$/g, '');
  const docsDir = rawVersion.startsWith('4.2') ? 'docs/v4.2' : 'docs/v4.1';
  const fileStem = `V${slug}`;
  return Object.freeze({
    rawVersion,
    displayVersion,
    upperVersion,
    docsDir,
    fileStem,
    releaseAuditRelPath: `${docsDir}/${fileStem}_RELEASE_AUDIT.json`,
    balanceMetricsRelPath: `${docsDir}/${fileStem}_BALANCE_METRICS.json`,
    balanceReportRelPath: `${docsDir}/${fileStem}_BALANCE_REPORT.md`,
    browserE2eReportRelPath: `${docsDir}/${fileStem}_BROWSER_E2E_REPORT.md`,
  });
}

export function getSafeGitHead(root = REPO_ROOT) {
  try {
    return execSync('git rev-parse --short HEAD', {
      cwd: root,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
    }).trim() || 'unknown';
  } catch {
    return 'unknown';
  }
}

export function getSafeWorkingTreeDirty(root = REPO_ROOT) {
  try {
    const out = execSync('git status --porcelain -- src scripts package.json package-lock.json', {
      cwd: root,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
    });
    return Boolean(out.trim());
  } catch {
    return null;
  }
}
