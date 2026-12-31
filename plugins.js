import fs from "node:fs/promises";
import path from "node:path";

// Reads every installed plugin store under root and returns the plugins the
// browser may load, with validated asset URLs under /plugins/.
export async function listPlugins(root) {
  const stores = await fs.readdir(root, { withFileTypes: true });
  const plugins = [];
  for (const store of stores.filter(entry => entry.isDirectory())) {
    const storeDirectory = path.join(root, store.name);
    let pluginDirectories;
    try {
      const storeManifest = JSON.parse(await fs.readFile(path.join(storeDirectory, "plugin.json"), "utf8"));
      if (Array.isArray(storeManifest.plugins)) {
        // A store manifest is an explicit index: each listed folder contains
        // the actual plugin.json and its assets.
        pluginDirectories = storeManifest.plugins.filter(folder =>
          typeof folder === "string" && /^[A-Za-z0-9][A-Za-z0-9._-]{0,127}$/.test(folder)
        );
      }
    } catch {}
    if (!pluginDirectories) {
      // Keep existing stores working while they migrate to an explicit index.
      pluginDirectories = [""];
      try {
        const children = await fs.readdir(storeDirectory, { withFileTypes: true });
        pluginDirectories.push(...children.filter(entry => entry.isDirectory() && !entry.name.startsWith(".")).map(entry => entry.name));
      } catch {}
    }
    for (const relativeDirectory of pluginDirectories) {
      try {
        const directory = path.join(storeDirectory, relativeDirectory);
        const manifest = JSON.parse(await fs.readFile(path.join(directory, "plugin.json"), "utf8"));
        if (!/^[a-z0-9][a-z0-9._-]{0,63}$/i.test(manifest.id || "") || typeof manifest.name !== "string") continue;
        const basePath = [store.name, relativeDirectory].filter(Boolean);
        const assetUrl = file => {
          if (typeof file !== "string" || !/^[A-Za-z0-9._/-]+$/.test(file) || file.startsWith("/") || file.split("/").some(part => !part || part === "." || part === "..")) return null;
          return `/plugins/${[...basePath, ...file.split("/")].map(encodeURIComponent).join("/")}`;
        };
        plugins.push({
          id: manifest.id,
          name: manifest.name.slice(0, 100),
          description: typeof manifest.description === "string" ? manifest.description.slice(0, 300) : "",
          version: typeof manifest.version === "string" ? manifest.version.slice(0, 40) : "",
          hasSettings: manifest.settings === true,
          script: assetUrl(manifest.script),
          styles: Array.isArray(manifest.styles) ? manifest.styles.map(assetUrl).filter(Boolean) : [],
        });
      } catch {}
    }
  }
  return plugins;
}
