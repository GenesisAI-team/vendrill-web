import { dirname, isAbsolute, relative, resolve, sep } from 'node:path';
import { fileURLToPath, URL } from 'node:url';

const sourceRoot = fileURLToPath(new URL('../packages/conversation/src/', import.meta.url));
export const nonDomainDirectories = [
  'adapter',
  'adapters',
  'application',
  'infra',
  'infrastructure',
  'presentation',
  '__tests__',
  'test',
  'tests',
  'fixtures',
];

function isDomainImport(filename, specifier) {
  if (!specifier.startsWith('./') && !specifier.startsWith('../')) {
    return false;
  }

  const target = resolve(dirname(filename), specifier);
  const fromSource = relative(sourceRoot, target);
  const segments = fromSource.split(sep);
  return (
    !isAbsolute(fromSource) &&
    segments[0] !== '..' &&
    !segments.some((segment) => nonDomainDirectories.includes(segment)) &&
    !/\.(?:test|spec)\.[^.]+$/u.test(fromSource)
  );
}

export const domainImports = {
  meta: {
    type: 'problem',
    schema: [],
    messages: {
      outsideDomain:
        'El dominio de conversación solo admite imports relativos a su código productivo en packages/conversation/src. Destino: {{specifier}}.',
      literalRequired:
        'Usa un especificador literal para que ESLint compruebe el destino del import del dominio de conversación.',
    },
  },
  create(context) {
    function check(specifierNode) {
      if (!specifierNode) {
        return;
      }

      const specifier =
        specifierNode.type === 'TemplateLiteral' && specifierNode.expressions.length === 0
          ? specifierNode.quasis[0].value.cooked
          : specifierNode.value;
      if (typeof specifier !== 'string') {
        context.report({ node: specifierNode, messageId: 'literalRequired' });
      } else if (!isDomainImport(context.filename, specifier)) {
        context.report({ node: specifierNode, messageId: 'outsideDomain', data: { specifier } });
      }
    }

    return {
      'ImportDeclaration, ExportNamedDeclaration, ExportAllDeclaration, ImportExpression, TSImportType'(
        node,
      ) {
        check(node.source);
      },
      TSExternalModuleReference(node) {
        check(node.expression);
      },
      'CallExpression[callee.type="Identifier"][callee.name="require"], CallExpression[callee.object.name="module"][callee.property.name="require"][callee.computed=false]'(
        node,
      ) {
        check(node.arguments[0]);
      },
    };
  },
};
