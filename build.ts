import { parseArgs } from "node:util";
import { join, basename } from "node:path";
import fs from "node:fs/promises";
import { build as viteBuild } from "vite";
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
    const dir = join("./src", mod);
    const metaRaw = await fs.readFile(join(dir, "mod.json"), "utf-8");
    const meta = JSON.parse(metaRaw);
    const entryPath = join(dir, meta.entry);
    const outdir = join("./build", mod);

    console.log(`\n🚀 Starting Vite build for [${mod}]...`);

    await viteBuild({
        configFile: false, // Tell Vite not to look for a vite.config.ts file
        build: {
            lib: {
                entry: entryPath,
                formats: ["es"], // Bundle as an ES Module
                fileName: basename(entryPath, ".js"),
            },
            outDir: outdir,
            emptyOutDir: true,
            minify: minify && "terser",
            // If true, Vite turns on its built-in Chokidar watcher and debouncer
            watch: isWatch ? {} : null,
        },
        plugins: [
            {
                name: "pack-mod-asar",
                // This hook fires automatically every time Vite successfully finishes a build (or rebuild)
                async closeBundle() {
                    await fs.writeFile(join(outdir, "mod.json"), metaRaw);
                    if (pack) {
                        const packPath = `./build_pack/${meta.id}.asar`;
                        await createPackage(outdir, packPath);
                        console.log(`📦 [${mod}] Packed to ${packPath}`);
                    }
                },
            },
        ],
    });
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
