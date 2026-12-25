// Puts the function code and everything it uses into one file, so that the file that was tested is the file that is deployed.
import { build } from 'vite'; import { fileURLToPath } from 'node:url';
const at = p => fileURLToPath(new URL(p, import.meta.url));
await build({ configFile: false, root: at('.'), logLevel: 'warn', ssr: { noExternal: true, target: 'node' }, build: { ssr: at('src/entry.ts'), outDir: at('lib'), emptyOutDir: true, target: 'node22', minify: false, rollupOptions: { output: { entryFileNames: 'live.mjs', format: 'es', codeSplitting: false } } } });
