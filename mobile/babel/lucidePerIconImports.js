/**
 * Rewrites `import { Plus, Check } from 'lucide-react-native'` into one import per icon:
 *
 *   import Plus from 'lucide-react-native/icons/plus';
 *   import Check from 'lucide-react-native/icons/check';
 *
 * Metro does not tree-shake, so importing anything from the package's main entry pulled
 * in all ~1,900 icon modules — a fifth of the app's JavaScript — and ran every one at
 * launch. Per-icon imports bundle only the icons actually used. Sources keep the normal
 * named-import style; this runs at build time only.
 *
 * The name → file map is read from the installed package's own entry file, so aliases
 * (`Edit2` → `pen`, `CheckCircle2` → `circle-check`) resolve exactly as lucide defines
 * them. Anything not in the map — types such as `LucideIcon`, helpers such as
 * `createLucideIcon` — is left on the original import untouched.
 */
const fs = require('fs');
const path = require('path');

const PACKAGE = 'lucide-react-native';

function loadIconMap() {
  // The package does not export its package.json; its CommonJS entry sits at
  // `<pkg>/dist/cjs/lucide-react-native.js`, two levels below the package root.
  const pkgDir = path.resolve(path.dirname(require.resolve(PACKAGE)), '..', '..');
  const entry = fs.readFileSync(path.join(pkgDir, 'dist/esm/lucide-react-native.mjs'), 'utf8');
  const map = new Map();
  for (const match of entry.matchAll(/export \{([^}]*)\} from '\.\/icons\/([^']+)\.mjs'/g)) {
    for (const part of match[1].split(',')) {
      const name = part.trim().replace(/^default as /, '');
      if (name) map.set(name, match[2]);
    }
  }
  if (map.size === 0) {
    throw new Error(`[lucidePerIconImports] found no icons in ${PACKAGE}'s entry file — has its layout changed?`);
  }
  return map;
}

let iconMap;

module.exports = function lucidePerIconImports({ types: t }) {
  return {
    name: 'lucide-per-icon-imports',
    visitor: {
      ImportDeclaration(nodePath) {
        const { node } = nodePath;
        if (node.source.value !== PACKAGE || node.importKind === 'type') return;
        if (!iconMap) iconMap = loadIconMap();

        const perIcon = [];
        const remaining = [];
        for (const spec of node.specifiers) {
          const importedName =
            t.isImportSpecifier(spec) && spec.importKind !== 'type'
              ? t.isIdentifier(spec.imported)
                ? spec.imported.name
                : spec.imported.value
              : null;
          const file = importedName ? iconMap.get(importedName) : undefined;
          if (file) {
            perIcon.push(
              t.importDeclaration(
                [t.importDefaultSpecifier(t.identifier(spec.local.name))],
                t.stringLiteral(`${PACKAGE}/icons/${file}`)
              )
            );
          } else {
            remaining.push(spec);
          }
        }

        if (perIcon.length === 0) return;
        if (remaining.length > 0) {
          node.specifiers = remaining;
          nodePath.insertAfter(perIcon);
        } else {
          nodePath.replaceWithMultiple(perIcon);
        }
      },
    },
  };
};
