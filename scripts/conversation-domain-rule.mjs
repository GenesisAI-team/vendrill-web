import { realpathSync, statSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, isAbsolute, relative, resolve, sep } from 'node:path';
import { fileURLToPath, pathToFileURL, URL } from 'node:url';
import ts from 'typescript';

export const generatedDirectories = ['coverage', 'reports', 'dist', 'build', '.stryker-tmp'];
const nonProductionDirectories = [
  ...generatedDirectories,
  '__tests__',
  '__fixtures__',
  'test',
  'tests',
  'fixtures',
  'node_modules',
];
const sourceExtensions = '{js,mjs,cjs,ts,mts,cts}';
export const nonProductionGlobs = [
  `**/{${nonProductionDirectories.join(',')}}/**`,
  `**/*.{test,spec}.${sourceExtensions}`,
  '**/*.{test,spec}.d.{ts,mts,cts}',
];

const nodeNext = {
  module: ts.ModuleKind.NodeNext,
  moduleResolution: ts.ModuleResolutionKind.NodeNext,
};
const sourceFile = /\.(?:[cm]?[jt]s)$/u;
const declaration = /\.d\.[cm]?ts$/u;

function isProductionPath(root, path) {
  const localPath = relative(root, path);
  const segments = localPath.split(sep);
  return (
    !isAbsolute(localPath) &&
    segments[0] !== '..' &&
    !segments.some((segment) => nonProductionDirectories.includes(segment)) &&
    !/\.(?:test|spec)(?:\.d)?\.[cm]?[jt]s$/u.test(localPath)
  );
}

function resolveCommonJS(filename, specifier) {
  try {
    return createRequire(filename).resolve(specifier);
  } catch (error) {
    if (error.code !== 'MODULE_NOT_FOUND') throw error;
    return undefined;
  }
}

function resolveImport(root, realRoot, filename, specifier, mode, typeOnly) {
  if (!/^\.\.?($|\/)/u.test(specifier)) return 'outsideDomain';

  const lexicalPath = resolve(dirname(filename), specifier);
  if (!isProductionPath(root, lexicalPath)) return 'outsideDomain';

  try {
    const commonJS = mode === ts.ModuleKind.CommonJS;
    const directPath = commonJS
      ? lexicalPath
      : fileURLToPath(new URL(specifier, pathToFileURL(filename)));
    if (!isProductionPath(root, directPath)) return 'outsideDomain';

    const direct =
      !typeOnly && statSync(directPath, { throwIfNoEntry: false })?.isFile()
        ? directPath
        : undefined;
    const runtime = !typeOnly && commonJS ? resolveCommonJS(filename, specifier) : undefined;
    const typed = ts.resolveModuleName(
      specifier,
      filename,
      nodeNext,
      ts.sys,
      undefined,
      undefined,
      mode,
    ).resolvedModule?.resolvedFileName;
    const files = [direct, runtime, typed].filter(Boolean).map((path) => realpathSync(path));
    if (files.some((path) => !isProductionPath(realRoot, path) || !sourceFile.test(path))) {
      return 'outsideDomain';
    }
    if (!files.some((path) => typeOnly || !declaration.test(path))) return 'unresolved';
    return undefined;
  } catch {
    return 'unresolved';
  }
}

function importsOnlyTypes(node) {
  return (
    node.importKind === 'type' ||
    node.exportKind === 'type' ||
    (node.specifiers.length > 0 &&
      node.specifiers.every((item) => item.importKind === 'type' || item.exportKind === 'type'))
  );
}

export const domainImports = {
  meta: {
    type: 'problem',
    schema: [{ type: 'string', minLength: 1 }],
    messages: {
      outsideDomain: 'El destino {{specifier}} debe pertenecer al código productivo de {{domain}}.',
      unresolved: 'No se pudo verificar un módulo para {{specifier}} en {{domain}}.',
      literalRequired: 'Usa un especificador literal para que ESLint pueda verificar el destino.',
    },
  },
  create(context) {
    const [domain] = context.options;
    const root = resolve(context.cwd, domain);
    const realRoot = resolve(realpathSync(context.cwd), domain);
    const filename = context.filename;
    const { CommonJS, ESNext } = ts.ModuleKind;
    const staticMode =
      ts.getImpliedNodeFormatForFile(filename, undefined, ts.sys, nodeNext) ?? CommonJS;

    function typeMode(node) {
      const source = context.sourceCode.parserServices.esTreeNodeToTSNodeMap?.get(node);
      return source
        ? (ts.getModeForUsageLocation(source.getSourceFile(), source, nodeNext) ?? staticMode)
        : staticMode;
    }

    function check(node, mode, typeOnly = false) {
      if (!node) return;

      const specifier =
        node.type === 'TemplateLiteral' && node.expressions.length === 0
          ? node.quasis[0].value.cooked
          : node.value;
      if (typeof specifier !== 'string') {
        context.report({ node, messageId: 'literalRequired' });
        return;
      }

      const messageId = resolveImport(root, realRoot, filename, specifier, mode, typeOnly);
      if (messageId) context.report({ node, messageId, data: { specifier, domain } });
    }

    return {
      'ImportDeclaration, ExportNamedDeclaration'(node) {
        if (!node.source) return;
        const typeOnly = importsOnlyTypes(node);
        check(node.source, typeOnly ? typeMode(node.source) : staticMode, typeOnly);
      },
      ExportAllDeclaration(node) {
        const typeOnly = node.exportKind === 'type';
        check(node.source, typeOnly ? typeMode(node.source) : staticMode, typeOnly);
      },
      ImportExpression(node) {
        check(node.source, ESNext);
      },
      TSImportType(node) {
        check(node.source, typeMode(node.source), true);
      },
      TSExternalModuleReference(node) {
        check(node.expression, CommonJS, node.parent.importKind === 'type');
      },
      'CallExpression[callee.type="Identifier"][callee.name="require"], CallExpression[callee.object.name="module"][callee.property.name="require"][callee.computed=false]'(
        node,
      ) {
        check(node.arguments[0], CommonJS);
      },
    };
  },
};
