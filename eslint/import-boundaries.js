import path from 'node:path';

/**
 * Keeps the parts of the app separate, so a feature can be added or deleted on its own:
 * - a feature never imports another feature;
 * - only a feature's own api.ts talks to the sample backend (tests may too, to set up data);
 * - shared code imports nothing from features, app or the sample backend;
 * - features do not import from app, and the sample backend uses only shared code.
 */
function areaOf(file, srcDir) {
  const parts = path.relative(srcDir, file).split(path.sep);
  if (parts[0] === '..' || path.isAbsolute(parts[0])) return null;
  if (parts[0] === 'features') return { name: 'features', feature: parts[1], rest: parts.slice(2).join('/') };
  return { name: parts[0], rest: parts.slice(1).join('/') };
}

function problem(from, to, isTest) {
  if (to.name === 'features') {
    if (from.name === 'features' && from.feature !== to.feature) {
      return `The "${from.feature}" feature must not import the "${to.feature}" feature. Move shared code to src/shared.`;
    }
    if (from.name === 'shared') return 'Shared code must not import a feature.';
    if (from.name === 'sample-backend') return 'The sample backend must not import a feature.';
  }
  if (to.name === 'sample-backend' && from.name !== 'sample-backend' && !isTest) {
    const isDataCallFile = from.name === 'features' && from.rest === 'api.ts';
    if (!isDataCallFile) return "Only a feature's api.ts may import the sample backend.";
  }
  if (to.name === 'app' && from.name !== 'app') return `Code in "${from.name}" must not import from app.`;
  return null;
}

export default {
  meta: { type: 'problem', schema: [], messages: { boundary: '{{text}}' } },
  create(context) {
    const srcDir = path.join(context.cwd, 'src');
    const from = areaOf(context.filename, srcDir);
    if (!from) return {};
    const isTest = /\.test\.tsx?$/.test(context.filename);

    function check(node) {
      const value = node?.value;
      if (typeof value !== 'string') return;
      let target = null;
      if (value.startsWith('.')) target = path.resolve(path.dirname(context.filename), value);
      else if (value.startsWith('/src/')) target = path.join(context.cwd, value);
      if (!target) return;
      const to = areaOf(target, srcDir);
      const text = to && problem(from, to, isTest);
      if (text) context.report({ node, messageId: 'boundary', data: { text } });
    }

    return {
      ImportDeclaration: (node) => check(node.source),
      ExportNamedDeclaration: (node) => check(node.source),
      ExportAllDeclaration: (node) => check(node.source),
      ImportExpression: (node) => check(node.source),
      TSImportType: (node) => check(node.source ?? node.argument?.literal),
    };
  },
};
