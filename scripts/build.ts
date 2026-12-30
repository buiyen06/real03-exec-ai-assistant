import { build } from "esbuild";
import { readFile } from "node:fs/promises";
import { pathToFileURL, fileURLToPath } from "node:url";
import { resolve } from "node:path";

// Resolve only explicit imports, without scanning ancestor directories.
await build({
  entryPoints: ["./src/index.ts"],
  bundle: true,
  format: "esm",
  outfile: "dist/index.js",
  plugins: [{
    name: "explicit-imports",
    setup(builder) {
      builder.onResolve({ filter: /.*/ }, args => {
        const path = args.kind === "entry-point" ? resolve(args.path)
          : args.path.startsWith(".") ? fileURLToPath(new URL(args.path, pathToFileURL(args.importer)))
            : fileURLToPath(import.meta.resolve(args.path));
        return { path, namespace: "module" };
      });
      builder.onLoad({ filter: /.*/, namespace: "module" }, async args => ({
        contents: await readFile(args.path, "utf8"),
        loader: args.path.endsWith(".ts") ? "ts" : "js",
      }));
    },
  }],
});
