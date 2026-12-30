// Load the local TypeScript modules without generating .js files in Creator's assets.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('typescript');

function gameLoader(cc) {
    const modules = new Map();
    return function load(name) {
        if (cc && name === 'cc') return cc;
        if (modules.has(name)) return modules.get(name);
        assert.match(name, /^\.\/\w+$/);
        const filename = path.join(__dirname, '..', 'assets', 'scripts', name + '.ts');
        const { outputText } = ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
            compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, experimentalDecorators: true },
        });
        const exports = {};
        modules.set(name, exports);
        vm.compileFunction(outputText, ['exports', 'require'], { filename })(exports, load);
        return exports;
    };
}

module.exports = { gameLoader };
