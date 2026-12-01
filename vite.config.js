import { readFileSync } from "node:fs";
import { defineConfig } from "vite";

// Single source of truth for the version is package.json; Vite injects it
// into the bundle (and into Vitest runs) as __APP_VERSION__.
const pkg = JSON.parse(
  readFileSync(new URL("./package.json", import.meta.url), "utf8"),
);

export default defineConfig({
  // Relative asset URLs: the same build works at edsonbrusque.com/thegreyline/
  // or under any other path, with no --base flag.
  base: "./",
  define: {
    __APP_VERSION__: JSON.stringify(pkg.version),
  },
  // Emit JSON imports as one JSON.parse("...") rather than JS object literals:
  // the 760 kB coastline data parses several times faster that way. Named
  // exports would split the parse per top-level key; only the default is used.
  json: {
    stringify: true,
    namedExports: false,
  },
  build: {
    // The coastline data ships as a ~760 kB JS chunk on purpose: the server
    // gzips JavaScript but not application/json. The limit sits just above
    // that chunk; app code warns only past 800 kB.
    chunkSizeWarningLimit: 800,
    // The bundled libraries' MIT and ISC licenses require their notices to
    // travel with copies; minification drops them, so emit them as one file
    // (linked from the page footer). Plain .txt so any server shows it inline.
    license: { fileName: "third-party-licenses.txt" },
    rolldownOptions: {
      output: {
        // astronomy-engine ships no LICENSE file, so the file above lists it
        // without its notice; its MIT text lives in a @preserve comment that
        // minification would otherwise strip. cty.dat, no npm package, is not
        // in that file at all; its notice is a /*! comment in
        // src/data/countryFileData.js. Keep legal comments in the JS.
        comments: { legal: true },
      },
    },
  },
});
