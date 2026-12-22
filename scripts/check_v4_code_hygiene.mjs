#!/usr/bin/env node
/**
 * PerpetualDusk V4 & V4.1 · Anti-Mega-Code-Block & Boundary Hygiene Gate
 * Enforces docs/v4/13_TECHNICAL_ARCHITECTURE.md & docs/v4.1/00_V4_1_OVERVIEW_AND_ARCHITECTURE.md:
 *  - .ts / .tsx in V4 & V4.1 dirs: <= 600 lines AND <= 24,576 bytes (24 KB)
 *  - .mjs in scripts/v4/, scripts/v41/, scripts/v42/, scripts/v43/ & check_v4_code_hygiene.mjs: <= 500 lines
 *  - Function / method body length: <= 90 lines
 *  - switch branches (case + default): <= 20
 *  - Control-flow nesting depth (if/for/while/do/switch/try/catch): <= 4
 *  - Zero-DOM globals in src/core-sim/v4/**
 *  - Zero-LP tokens & Zero legacy v2/v3 cross-calls in all V4/V4.1 files
 *  - V4.1 strict namespace isolation: v41 modules forbidden from referencing v2/v3/v4 DBs or old archive prefixes
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');

export const HYGIENE_LIMITS = Object.freeze({
  maxSourceLines: 600,
  maxSourceBytes: 24 * 1024,
  maxScriptLines: 500,
  maxFunctionLines: 90,
  maxSwitchBranches: 20,
  maxControlNesting: 4,
});

const FORBIDDEN_DOM_PATTERNS = [
  { id: 'window', re: /\bwindow\b/ },
  { id: 'document', re: /\bdocument\b/ },
  { id: 'localStorage', re: /\blocalStorage\b/ },
  { id: 'sessionStorage', re: /\bsessionStorage\b/ },
  { id: 'navigator', re: /\bnavigator\b/ },
  { id: 'AudioContext', re: /\bAudioContext\b/ },
  { id: 'WebGLRenderingContext', re: /\bWebGLRenderingContext\b/ },
  { id: 'Date.now', re: /\bDate\s*\.\s*now\b/ },
  { id: 'performance.now', re: /\bperformance\s*\.\s*now\b/ },
  { id: 'Math.random', re: /\bMath\s*\.\s*random\b/ },
];

const FORBIDDEN_LP_PATTERNS = [
  { id: 'legendaryPotential', re: /\blegendaryPotential\b/i },
  { id: 'lpAltar', re: /\blpAltar\b/i },
  { id: 'lpFusion', re: /\blpFusion\b/i },
  { id: 'lpSlots', re: /\blpSlots\b/i },
  { id: 'LP_token', re: /\blegendary_potential\b/i },
];

const FORBIDDEN_LEGACY_PATTERNS = [
  { id: 'core-sim/v2', re: /core-sim\/v2\b/ },
  { id: 'core-sim/v3', re: /(?:core-sim|\.{1,2})\/v3\b/ },
  { id: 'relative-v2', re: /\.{1,2}\/v2\b/ },
  { id: 'storage-adapter/v3', re: /storage-adapter\/v3\b/ },
  { id: 'legacy-combat-import', re: /from\s+['"][^'"]*\/combat(?:\/|['"])/ },
  { id: 'ChronicleDB_v2_v3', re: /PerpetualDuskChronicleDB_v[23]\b/ },
];

const FORBIDDEN_V41_CROSS_GEN_PATTERNS = [
  { id: 'ChronicleDB_v4_in_v41', re: /PerpetualDuskChronicleDB_v[234]\b/ },
  { id: 'saves_v4_in_v41', re: /\bsaves\/v[234]\b/ },
  { id: 'pd_v4_prefix_in_v41', re: /\bpd:v[234](?::|\b)/ },
  { id: 'PD_CHRONICLE_V4_magic_in_v41', re: /\bPD_CHRONICLE_V4\b/ },
  { id: 'legacy_archive_prefix_in_v41', re: /(?:PD-CHRONICLE-V[24]-|D2CHRONICLE-V2-)/ },
  { id: 'upcast_migration_forbidden', re: /\bupcastEnvelopeV40ToV41\b/ },
];

export function stripStringsAndComments(source) {
  let out = '';
  let i = 0;
  const n = source.length;
  while (i < n) {
    const ch = source[i];
    const next = source[i + 1];
    if (ch === '/' && next === '/') {
      while (i < n && source[i] !== '\n') {
        out += ' ';
        i++;
      }
      continue;
    }
    if (ch === '/' && next === '*') {
      out += '  ';
      i += 2;
      while (i < n && !(source[i] === '*' && source[i + 1] === '/')) {
        out += source[i] === '\n' ? '\n' : ' ';
        i++;
      }
      if (i < n) {
        out += '  ';
        i += 2;
      }
      continue;
    }
    if (ch === "'" || ch === '"' || ch === '`') {
      const quote = ch;
      out += ' ';
      i++;
      while (i < n && source[i] !== quote) {
        if (source[i] === '\\' && i + 1 < n) {
          out += source[i + 1] === '\n' ? ' \n' : '  ';
          i += 2;
          continue;
        }
        out += source[i] === '\n' ? '\n' : ' ';
        i++;
      }
      if (i < n) {
        out += ' ';
        i++;
      }
      continue;
    }
    out += ch;
    i++;
  }
  return out;
}

function tokenizeCode(cleanSource) {
  const tokens = [];
  let line = 1;
  let i = 0;
  const n = cleanSource.length;
  while (i < n) {
    const ch = cleanSource[i];
    if (ch === '\n') {
      line++;
      i++;
      continue;
    }
    if (/\s/.test(ch)) {
      i++;
      continue;
    }
    if (ch === '=' && cleanSource[i + 1] === '>') {
      tokens.push({ type: 'arrow', value: '=>', line });
      i += 2;
      continue;
    }
    if ('{}();:'.includes(ch)) {
      tokens.push({ type: 'punct', value: ch, line });
      i++;
      continue;
    }
    if (/[A-Za-z_$]/.test(ch)) {
      let j = i + 1;
      while (j < n && /[A-Za-z0-9_$]/.test(cleanSource[j])) j++;
      tokens.push({ type: 'ident', value: cleanSource.slice(i, j), line });
      i = j;
      continue;
    }
    tokens.push({ type: 'other', value: ch, line });
    i++;
  }
  return tokens;
}

function findMatchingBrace(tokens, openIdx) {
  let depth = 0;
  for (let i = openIdx; i < tokens.length; i++) {
    if (tokens[i].type === 'punct' && tokens[i].value === '{') depth++;
    else if (tokens[i].type === 'punct' && tokens[i].value === '}') {
      depth--;
      if (depth === 0) return i;
    }
  }
  return -1;
}

function skipParenGroup(tokens, openParenIdx) {
  let depth = 0;
  for (let i = openParenIdx; i < tokens.length; i++) {
    if (tokens[i].type === 'punct' && tokens[i].value === '(') depth++;
    else if (tokens[i].type === 'punct' && tokens[i].value === ')') {
      depth--;
      if (depth === 0) return i;
    }
  }
  return -1;
}

function findBodyBraceAfterParens(tokens, closeParenIdx) {
  for (let i = closeParenIdx + 1; i < tokens.length; i++) {
    const tok = tokens[i];
    if (tok.type === 'punct' && tok.value === ';') return -1;
    if (tok.type === 'punct' && tok.value === '{') return i;
  }
  return -1;
}

function checkNamedFunctionToken(tokens, idx, relPath, violations) {
  const tok = tokens[idx];
  let cursor = idx + 1;
  let fnName = '<anonymous>';
  if (tokens[cursor]?.type === 'ident') {
    fnName = tokens[cursor].value;
    cursor++;
  }
  while (cursor < tokens.length && !(tokens[cursor].type === 'punct' && tokens[cursor].value === '(')) {
    if (tokens[cursor].type === 'punct' && tokens[cursor].value === ';') return;
    cursor++;
  }
  if (tokens[cursor]?.value !== '(') return;
  const closeP = skipParenGroup(tokens, cursor);
  const openB = closeP >= 0 ? findBodyBraceAfterParens(tokens, closeP) : -1;
  const closeB = openB >= 0 ? findMatchingBrace(tokens, openB) : -1;
  if (closeB <= openB) return;
  const span = tokens[closeB].line - tok.line + 1;
  if (span > HYGIENE_LIMITS.maxFunctionLines) {
    violations.push(`${relPath}:${tok.line} function "${fnName}" spans ${span} lines (limit ${HYGIENE_LIMITS.maxFunctionLines})`);
  }
}

function checkSwitchToken(tokens, idx, relPath, violations) {
  const tok = tokens[idx];
  if (tokens[idx + 1]?.value !== '(') return;
  const closeP = skipParenGroup(tokens, idx + 1);
  const openB = closeP >= 0 && tokens[closeP + 1]?.value === '{' ? closeP + 1 : -1;
  if (openB < 0) return;
  const closeB = findMatchingBrace(tokens, openB);
  let depth = 0;
  let branches = 0;
  for (let j = openB; j <= closeB && j < tokens.length; j++) {
    const t = tokens[j];
    if (t.type === 'punct' && t.value === '{') depth++;
    else if (t.type === 'punct' && t.value === '}') depth--;
    else if (depth === 1 && t.type === 'ident' && (t.value === 'case' || t.value === 'default')) branches++;
  }
  if (branches > HYGIENE_LIMITS.maxSwitchBranches) {
    violations.push(`${relPath}:${tok.line} switch has ${branches} branches (limit ${HYGIENE_LIMITS.maxSwitchBranches})`);
  }
}

function auditFunctionsAndSwitches(tokens, relPath, violations) {
  for (let i = 0; i < tokens.length; i++) {
    const tok = tokens[i];
    if (tok.type === 'ident' && tok.value === 'function') {
      checkNamedFunctionToken(tokens, i, relPath, violations);
    } else if (tok.type === 'arrow' && tokens[i + 1]?.type === 'punct' && tokens[i + 1]?.value === '{') {
      const closeB = findMatchingBrace(tokens, i + 1);
      const span = closeB > i + 1 ? tokens[closeB].line - tok.line + 1 : 0;
      if (span > HYGIENE_LIMITS.maxFunctionLines) {
        violations.push(`${relPath}:${tok.line} arrow function spans ${span} lines (limit ${HYGIENE_LIMITS.maxFunctionLines})`);
      }
    } else if (tok.type === 'ident' && tok.value === 'switch') {
      checkSwitchToken(tokens, i, relPath, violations);
    }
  }
}

const CONTROL_KEYWORDS = new Set(['if', 'for', 'while', 'do', 'switch', 'try', 'catch']);

function auditControlNesting(tokens, relPath, violations) {
  const braceStack = [];
  let pendingControl = false;
  for (let i = 0; i < tokens.length; i++) {
    const tok = tokens[i];
    if (tok.type === 'ident' && CONTROL_KEYWORDS.has(tok.value)) {
      const prev = tokens[i - 1];
      const isElseIf = tok.value === 'if' && prev?.type === 'ident' && prev.value === 'else';
      if (!isElseIf) pendingControl = true;
      continue;
    }
    if (tok.type === 'arrow' || (tok.type === 'ident' && tok.value === 'function')) {
      pendingControl = false;
    }
    if (tok.type === 'punct' && tok.value === '{') {
      const isControl = pendingControl;
      pendingControl = false;
      braceStack.push({ isControl, line: tok.line });
      const controlDepth = braceStack.reduce((acc, b) => acc + (b.isControl ? 1 : 0), 0);
      if (isControl && controlDepth > HYGIENE_LIMITS.maxControlNesting) {
        violations.push(`${relPath}:${tok.line} control-flow nesting depth ${controlDepth} exceeds limit ${HYGIENE_LIMITS.maxControlNesting}`);
      }
      continue;
    }
    if (tok.type === 'punct' && tok.value === ';') {
      pendingControl = false;
    }
    if (tok.type === 'punct' && tok.value === '}') {
      braceStack.pop();
    }
  }
}

export function auditSourceText(source, relPath, options = {}) {
  const {
    isTestScript = false,
    enforceZeroDom = false,
    enforceZeroLpAndLegacy = true,
    enforceV41Isolation = false,
  } = options;
  const violations = [];
  const bytes = Buffer.byteLength(source.replace(/\r\n/g, '\n'), 'utf8');
  const lines = source.split(/\r?\n/).length;

  const maxLines = isTestScript ? HYGIENE_LIMITS.maxScriptLines : HYGIENE_LIMITS.maxSourceLines;
  if (lines > maxLines) {
    violations.push(`${relPath} has ${lines} lines (limit ${maxLines})`);
  }
  if (!isTestScript && bytes > HYGIENE_LIMITS.maxSourceBytes) {
    violations.push(`${relPath} is ${bytes} bytes (limit ${HYGIENE_LIMITS.maxSourceBytes} bytes)`);
  }

  const clean = stripStringsAndComments(source);
  if (enforceZeroDom) {
    for (const pat of FORBIDDEN_DOM_PATTERNS) {
      if (pat.re.test(clean)) {
        violations.push(`${relPath} contains forbidden DOM/non-deterministic token "${pat.id}"`);
      }
    }
  }
  if (enforceZeroLpAndLegacy) {
    for (const pat of FORBIDDEN_LP_PATTERNS) {
      if (pat.re.test(source)) {
        violations.push(`${relPath} contains forbidden LP token "${pat.id}"`);
      }
    }
    for (const pat of FORBIDDEN_LEGACY_PATTERNS) {
      if (pat.re.test(source)) {
        violations.push(`${relPath} contains forbidden legacy cross-call "${pat.id}"`);
      }
    }
  }
  if (enforceV41Isolation) {
    for (const pat of FORBIDDEN_V41_CROSS_GEN_PATTERNS) {
      if (pat.re.test(source)) {
        violations.push(`${relPath} contains forbidden V4.0/legacy namespace reference "${pat.id}"`);
      }
    }
  }

  const tokens = tokenizeCode(clean);
  auditFunctionsAndSwitches(tokens, relPath, violations);
  auditControlNesting(tokens, relPath, violations);
  return { relPath, lines, bytes, violations };
}

function collectFiles(dirAbs, exts) {
  if (!fs.existsSync(dirAbs)) return [];
  const out = [];
  for (const entry of fs.readdirSync(dirAbs, { withFileTypes: true })) {
    const full = path.join(dirAbs, entry.name);
    if (entry.isDirectory()) out.push(...collectFiles(full, exts));
    else if (exts.some((ext) => entry.name.endsWith(ext))) out.push(full);
  }
  return out.sort();
}

function isV41IsolatedCoreFile(absPath, rootDir) {
  const rel = path.relative(rootDir, absPath).replace(/\\/g, '/');
  return (
    rel.startsWith('src/core-sim/v4/itemization/') ||
    rel === 'src/core-sim/v4/contracts/itemizationV41.ts'
  );
}

export function runV4HygieneAudit(rootDir = ROOT) {
  const targets = [
    ...collectFiles(path.join(rootDir, 'src/core-sim/v4'), ['.ts', '.tsx']).map((f) => ({
      abs: f,
      isTestScript: false,
      enforceZeroDom: true,
      enforceZeroLpAndLegacy: true,
      enforceV41Isolation: isV41IsolatedCoreFile(f, rootDir),
    })),
    ...collectFiles(path.join(rootDir, 'src/storage-adapter/v4'), ['.ts', '.tsx']).map((f) => ({
      abs: f,
      isTestScript: false,
      enforceZeroDom: false,
      enforceZeroLpAndLegacy: true,
      enforceV41Isolation: false,
    })),
    ...collectFiles(path.join(rootDir, 'src/storage-adapter/v41'), ['.ts', '.tsx']).map((f) => ({
      abs: f,
      isTestScript: false,
      enforceZeroDom: false,
      enforceZeroLpAndLegacy: true,
      enforceV41Isolation: true,
    })),
    ...collectFiles(path.join(rootDir, 'scripts/v4'), ['.mjs', '.js']).map((f) => ({
      abs: f,
      isTestScript: true,
      enforceZeroDom: false,
      enforceZeroLpAndLegacy: false,
      enforceV41Isolation: false,
    })),
    ...collectFiles(path.join(rootDir, 'scripts/v41'), ['.mjs', '.js']).map((f) => ({
      abs: f,
      isTestScript: true,
      enforceZeroDom: false,
      enforceZeroLpAndLegacy: false,
      enforceV41Isolation: false,
    })),
    ...collectFiles(path.join(rootDir, 'scripts/v42'), ['.mjs', '.js']).map((f) => ({
      abs: f,
      isTestScript: true,
      enforceZeroDom: false,
      enforceZeroLpAndLegacy: false,
      enforceV41Isolation: false,
    })),
    ...collectFiles(path.join(rootDir, 'scripts/v43'), ['.mjs', '.js']).map((f) => ({
      abs: f,
      isTestScript: true,
      enforceZeroDom: false,
      enforceZeroLpAndLegacy: false,
      enforceV41Isolation: false,
    })),
    ...collectFiles(path.join(rootDir, 'scripts/v44'), ['.mjs', '.js']).map((f) => ({
      abs: f,
      isTestScript: true,
      enforceZeroDom: false,
      enforceZeroLpAndLegacy: false,
      enforceV41Isolation: false,
    })),
  ];

  const selfScript = path.join(rootDir, 'scripts/check_v4_code_hygiene.mjs');
  if (fs.existsSync(selfScript)) {
    targets.push({
      abs: selfScript,
      isTestScript: true,
      enforceZeroDom: false,
      enforceZeroLpAndLegacy: false,
      enforceV41Isolation: false,
    });
  }

  const reports = [];
  const allViolations = [];
  for (const t of targets) {
    const rel = path.relative(rootDir, t.abs).replace(/\\/g, '/');
    const src = fs.readFileSync(t.abs, 'utf8');
    const rep = auditSourceText(src, rel, t);
    reports.push(rep);
    allViolations.push(...rep.violations);
  }

  return {
    checkedFiles: reports.length,
    violations: allViolations,
    reports,
  };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const res = runV4HygieneAudit(ROOT);
  if (res.violations.length > 0) {
    console.error(`[V4/V4.1 Hygiene FAILED] ${res.violations.length} violation(s) across ${res.checkedFiles} files:`);
    for (const v of res.violations) console.error('  - ' + v);
    process.exit(1);
  }
  console.log(`[V4/V4.1 Hygiene GREEN] Audited ${res.checkedFiles} V4/V4.1 file(s): 0 violations.`);
}
