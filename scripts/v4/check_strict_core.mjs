import path from 'node:path';
import ts from 'typescript';

const root = path.resolve(import.meta.dirname, '../..');
const configPath = path.join(root, 'tsconfig.json');
const { config, error } = ts.readConfigFile(configPath, ts.sys.readFile);
const { options, fileNames, errors } = ts.parseJsonConfigFileContent(
  { ...config, include: ['src/core-sim/v4/**/*.ts', 'src/core-sim/v4/**/*.tsx'] },
  ts.sys, root, { strict: true, noEmit: true }, configPath,
);
// Resolve the real legacy implementations, but enforce strict diagnostics only on V4 roots.
const program = ts.createProgram(fileNames, options);
const diagnostics = [
  ...(error ? [error] : []), ...errors, ...program.getOptionsDiagnostics(), ...program.getGlobalDiagnostics(),
];
for (const name of fileNames) {
  const file = program.getSourceFile(name);
  if (!file) throw new Error(`Missing V4 source: ${name}`);
  diagnostics.push(...program.getSyntacticDiagnostics(file), ...program.getSemanticDiagnostics(file));
}
if (diagnostics.length) {
  console.error(ts.formatDiagnostics(diagnostics, ts.createCompilerHost(options)));
  process.exitCode = 1;
} else {
  console.log(`[V4 strict] ${fileNames.length} files passed`);
}
