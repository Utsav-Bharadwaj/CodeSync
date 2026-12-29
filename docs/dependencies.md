# Third-party components

The lockfiles pin npm dependencies. The client build bundles browser runtimes during npm run build. See client/prepare.mjs and client/execute.js for the packaging process and adapters.

| Component | Role | Upstream |
|---|---|---|
| java2js | Java translator, GPL-3.0-only | https://www.npmjs.com/package/java2js/v/1.2.22 |
| JSCPP | C and C++ interpreter | https://www.npmjs.com/package/JSCPP |
| Skulpt | Python interpreter | https://www.npmjs.com/package/skulpt |
| quickjs-emscripten | WebAssembly runtime | https://www.npmjs.com/package/quickjs-emscripten |

The java2js translator is copied from its npm distribution. Its licence text is included in this directory. This repository does not select a licence for your own code. Review third-party notices and source distribution requirements before distributing compiled assets.
