import Bun from "bun";
import { join } from "node:path";
import { parseArgs } from "node:util";
import { readdir, watch } from "node:fs/promises";
import { createPackage } from "@electron/asar";
import { debounce } from "ts-debounce";

const { values, positionals } = parseArgs({
    args: Bun.argv,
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

    const entries = await readdir("./src", { withFileTypes: true });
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

await Promise.all(toBuild.map(entry => buildMod(entry, values.minify, values.pack)));

// 3. The Promisified Watch Feature
if (values.watch) {
    console.log("\n👀 Watching for changes...");

    // Fire off async loops for each target without awaiting them here
    toBuild.forEach(async mod => {
        const modDir = join("./src", mod);
        const watcher = watch(modDir, { recursive: true });

        let debounced = debounce(
            async () => {
                console.log(`\nRebuilding [${mod}]...`);
                await buildMod(mod, values.minify, values.pack);
                console.log(`[${mod}] Build complete.`);
            },
            100,
            { isImmediate: true }
        );

        // Iterate over the AsyncIterator
        for await (const _event of watcher) {
            void debounced();
        }
    });
}

async function buildMod(mod: string, minify: boolean, pack: boolean): Promise<void> {
    const dir = join("./src", mod);
    const metaFile = Bun.file(join(dir, "mod.json"));
    const meta = await metaFile.json();
    const entryPath = join(dir, meta.entry);
    const outdir = join("./build", mod);

    await Bun.build({
        entrypoints: [entryPath],
        minify,
        sourcemap: "linked",
        outdir,
    });
    await Bun.write(join(outdir, "mod.json"), metaFile);

    if (pack) {
        await packMod(outdir, meta.id);
    }
}

async function packMod(dir: string, modId: string): Promise<void> {
    await createPackage(dir, `./build_pack/${modId}.asar`);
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
