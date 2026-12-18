/**
 * Single-source release version, Git metadata & isolated `/reports/` path helper (V4.2-F08 / .18).
 * Dynamically derives version strings and report filenames from `package.json#version`,
 * writes runtime generated reports/screenshots into gitignored `reports/`, and tolerates `.git`-less archives.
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
  const fileStem = `V${slug}`;
  return Object.freeze({
    rawVersion,
    displayVersion,
    upperVersion,
    reportsDir: 'reports',
    fileStem,
    releaseAuditRelPath: `reports/${rawVersion}_RELEASE_AUDIT.json`,
    m4ReleaseAuditRelPath: `reports/${rawVersion}_M4_RELEASE_AUDIT.json`,
    balanceMetricsRelPath: `reports/${rawVersion}_BALANCE_METRICS.json`,
    balanceReportRelPath: `reports/${rawVersion}_BALANCE_REPORT.md`,
    browserE2eReportRelPath: `reports/${rawVersion}_BROWSER_E2E_REPORT.md`,
  });
}

export function reportPath(name, root = REPO_ROOT) {
  const { rawVersion } = resolvePackageVersionMeta(root);
  const dir = path.join(root, 'reports');
  fs.mkdirSync(dir, { recursive: true });
  return path.join(dir, `${rawVersion}_${name}`);
}

export function getSafeGitHead(root = REPO_ROOT) {
  try {
    if (execSync('git rev-parse --show-prefix', { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim()) {
      return 'unknown';
    }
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
    if (execSync('git rev-parse --show-prefix', { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim()) {
      return null;
    }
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
