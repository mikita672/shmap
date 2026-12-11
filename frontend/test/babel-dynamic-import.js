/**
 * Jest-only Babel plugin: turns `import("x")` in app files into
 * `Promise.resolve().then(() => require("x"))`.
 *
 * Metro bundles a dynamic import() as an async require, so the app can load a module
 * lazily (components/place-actions.tsx loads expo-clipboard this way). Jest runs files as
 * CommonJS and rejects import() unless Node runs with --experimental-vm-modules, so the
 * success path of such code could never run in tests. With this plugin the module is
 * resolved through Jest's module registry, which also applies jest.mock().
 *
 * Only files outside node_modules are rewritten, so library code behaves as before.
 * Used from jest.config.js; the app's own babel.config.js is not changed.
 */
const { sep } = require("path");

const nodeModules = `${sep}node_modules${sep}`;

module.exports = function dynamicImportToRequire({ types: t }) {
  return {
    name: "jest-dynamic-import-to-require",
    visitor: {
      CallExpression(path, state) {
        if (!path.get("callee").isImport()) return;
        if ((state.filename ?? "").includes(nodeModules)) return;

        const requireCall = t.callExpression(
          t.identifier("require"),
          path.node.arguments,
        );
        path.replaceWith(
          t.callExpression(
            t.memberExpression(
              t.callExpression(
                t.memberExpression(
                  t.identifier("Promise"),
                  t.identifier("resolve"),
                ),
                [],
              ),
              t.identifier("then"),
            ),
            [t.arrowFunctionExpression([], requireCall)],
          ),
        );
      },
    },
  };
};
