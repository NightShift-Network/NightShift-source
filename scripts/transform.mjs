import { createRequire } from "node:module";
import { minify } from "html-minifier-terser";
import JavaScriptObfuscator from "javascript-obfuscator";

const require = createRequire(import.meta.url);
const CleanCSS = require("clean-css");

const obfuscate = code => {
  const output = JavaScriptObfuscator.obfuscate(code, {
    compact: true,
    controlFlowFlattening: true,
    controlFlowFlatteningThreshold: 0.75,
    deadCodeInjection: true,
    deadCodeInjectionThreshold: 0.25,
    identifierNamesGenerator: "hexadecimal",
    numbersToExpressions: true,
    renameGlobals: false,
    stringArray: true,
    stringArrayCallsTransform: true,
    stringArrayCallsTransformThreshold: 1,
    stringArrayEncoding: ["base64"],
    stringArrayRotate: true,
    stringArrayShuffle: true,
    stringArrayThreshold: 1,
  }).getObfuscatedCode();

  // The obfuscator does not have to emit hexadecimal identifiers for every
  // valid input (for example, scripts containing only literals or operators).
  // Treat an unchanged non-empty result as a failure, but do not infer failure
  // from the shape of the generated identifiers.
  if (code.trim() && output === code) {
    throw new Error("JavaScript obfuscation did not run; refusing to publish readable frontend code.");
  }

  return output;
};

// Applies the published form to one frontend file, chosen by its extension.
export async function transformFile(name, text) {
  if (name.endsWith(".js")) return obfuscate(text);
  if (name.endsWith(".css")) return new CleanCSS().minify(text).styles;
  if (name.endsWith(".html")) {
    return minify(text, {
      collapseWhitespace: true,
      minifyCSS: css => new CleanCSS().minify(css).styles,
      minifyJS: obfuscate,
      removeComments: true,
    });
  }
  throw new Error(`Cannot transform ${name}`);
}
