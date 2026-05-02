import { parseArgs } from "node:util";
import { join } from "node:path/posix";
import fs from "node:fs/promises";
import { createRslib } from "@rslib/core";
import { createPackage } from "@electron/asar";

const { values, positionals } = parseArgs({
    args: process.argv,
    options: {
        all: { type: "boolean", short: "A" },
        minify: { type: "boolean", default: true },
        pack: { type: "boolean", default: true },
        help: { type: "boolean", short: "h" },
        watch: { type: "boolean" },
    },
    strict: true,
    allowNegative: true,
    allowPositionals: true,
});

const toBuild: string[] = [];

if (values.help) {
    help();
    process.exit(0);
} else if (values.all) {
    // await Promise.all(
    //     (await fs.readdir("./src", { withFileTypes: true })).map(async entry => {
    //         if (entry.isDirectory()) {
    //             await buildMod(entry.name, values.minify, values.pack);
    //         }
    //     })
    // );

    const entries = await fs.readdir("./src", { withFileTypes: true });
    toBuild.push(...entries.filter(e => e.isDirectory()).map(e => e.name));
} else if (positionals.length > 2) {
    // await Promise.all(
    //     positionals.slice(2).map(async entry => {
    //         await buildMod(entry, values.minify, values.pack);
    //     })
    // );
    toBuild.push(...positionals.slice(2));
} else {
    help();
    process.exit(0);
}

await Promise.all(toBuild.map(entry => buildMod(entry, values.minify, values.pack, values.watch ?? false)));

async function buildMod(mod: string, minify: boolean, pack: boolean, isWatch: boolean): Promise<void> {
    const dir = join(mod, "src");
    const metaRaw = await fs.readFile(join(mod, "mod.json"), "utf-8");
    const meta = JSON.parse(metaRaw);
    const entryPath = join(mod, meta.entry);
    const outdir = join("./build", mod);
    console.warn(entryPath);

    console.log(`\n🦀 Starting Rsbuild for [${mod}]...`);

    // 1. Initialize Rsbuild
    const rslib = await createRslib({
        // cwd: "./" + mod,
        config: {
            lib: [
                {
                    format: "esm",
                    bundle: false,
                    // autoExtension: false,
                },
            ],
            output: {
                target: "web",
                distPath: outdir,
                // cleanDistPath: true,
                copy: [{ from: join(mod, "./mod.json"), to: "./" }],
                minify: true,
                sourceMap: { js: "source-map", css: true, extract: true },
            },

            // splitChunks: {
            //     fallbackCacheGroup: { chunks: "all" },
            // },
            source: {
                // entry: { index: { import: "./" + entryPath /*html: false*/ } },
                entry: {
                    index: [
                        // "./src/BPStrings/**",
                        `./${dir}/**`,
                        // "./src/BPStrings/index.js",
                        // "./src/BPStrings/BlueprintPacker.js",
                        // "./src/BPStrings/lzstring.js",
                        // `!${join(dir, "mod.json")}`,
                    ],
                },
            },
            // mode: minify ? "production" : "development",
            // source: {
            //     entry: { index: { import: "./" + entryPath, html: false } },
            //     // define: { shapez: "window.shapez" },
            // },
            // output: {
            //     distPath: { root: outdir },
            //     cleanDistPath: true,
            //     module: true,
            // },
        },
    });

    // 2. Configure Minification (Rsbuild minifies by default, so we disable if flagged)
    // if (!minify) {
    //     rsbuild.modifyBundlerChain(chain => {
    //         chain.optimization.minimize(false);
    //     });
    // }

    // 3. Register the Post-Build Hook
    // rslib.onAfterBuild(async () => {
    //     await fs.writeFile(join(outdir, "mod.json"), metaRaw);
    //     if (pack) {
    //         const packPath = `./build_pack/${meta.id}.asar`;
    //         await createPackage(outdir, packPath);
    //         console.log(`📦 [${mod}] Packed to ${packPath}`);
    //     }
    // });

    // 4. Execute Build or Watch
    if (isWatch) {
        // Rsbuild handles its own debouncing and file watching natively
        await rslib.build({ watch: true });
    } else {
        await rslib.build();
    }
}

function help(): void {
    console.log(
        `bun build.ts [flags] [mod]
    --[no-]pack:    pack into .asar, default true
    --[no-]minify:  minify code, default true
    --all, -A:      build all mods, default false
    --help, -h:     show usage

    specify a mod by the name of the dir, ex: BPStrings`
    );
}
