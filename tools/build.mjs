// Build Neon Work: join src/ files (order in tools/files.json) into dist/<manifest id>/{main.js,styles.css,manifest.json}.
// No dependencies. node tools/build.mjs [--release]  (without --release: a beta, tools/version.mjs)
// Each module is wrapped in its own function scope (its top-level names can't clash with another
// module's); a "/* @src <path> */" line before every file leads from a main.js line back to its file.
import fs from 'node:fs';
import { execFileSync } from 'node:child_process'; // build tool only, never in the plugin
import { helpSections, HELP_REPO } from './help.mjs';
import { releaseNotes } from './release-notes.mjs';
import { betaVersion, gitInfo } from './version.mjs';

const o = JSON.parse(fs.readFileSync('tools/files.json', 'utf8'));
const read = (f) => fs.readFileSync(f, 'utf8').replace(/\n$/, '');
const part = (f) => `/* @src ${f} */\n${read(f)}`;
const manifest = JSON.parse(fs.readFileSync(o.manifest, 'utf8'));
// 1.16: a development build is <next>-beta.<N> (tools/version.mjs); tools/release.sh and the release workflow pass --release
const RELEASE = process.argv.includes('--release');
const notesDir = 'docs/release-notes';
const git = RELEASE ? null : gitInfo();
const version = RELEASE ? manifest.version : betaVersion({ ...git, manifest: manifest.version, notes: fs.readdirSync(notesDir).filter((f) => /^\d+\.\d+\.\d+\.md$/.test(f)).map((f) => f.slice(0, -3)) });
const linkVersion = RELEASE ? version : git.lastTag || 'main'; // help links: a beta has no tag on GitHub yet

const js = [read(o.header), ...o.shared.map((f) => part(f).replace(/const ND_VERSION = '[^']*';/, `const ND_VERSION = '${version}';`))];
// fork: the in-app help, cut from the README (links to GitHub at this version's tag)
js.push(`/* @src README.md (tools/help.mjs) */\nconst NEON_HELP = ${JSON.stringify(helpSections(read('README.md'), `${HELP_REPO}/blob/${linkVersion}`))};`);
// 1.16: the last few release notes (tools/release-notes.mjs), for the Dashboard's Release notes window
const noteFiles = Object.fromEntries(fs.readdirSync(notesDir).map((f) => [f, read(`${notesDir}/${f}`)]));
js.push(`/* @src docs/release-notes (tools/release-notes.mjs) */\nconst NEON_NOTES = ${JSON.stringify(releaseNotes(noteFiles, HELP_REPO))};`);
for (const m of o.modules) js.push(`/* ==== module ${m.id} ==== */`, `const ${m.cls}Module = (() => {`, ...m.files.map(part), `return ${m.cls};`, '})();');
js.push(`const NEON_MODULES = [\n${o.modules.map((m) => `  { id: '${m.id}', name: '${m.name}', old: '${m.old || m.name}', desc: '${m.desc}', cls: ${m.cls}Module },`).join('\n')}\n];`);
js.push(...o.kernel.map(part), 'module.exports = NeonMother;');

// fonts inside styles.css: the community installer only downloads main.js, manifest.json and styles.css
// WOFF2 made once from the .ttf sources (fonttools): the two UI fonts subset to Latin plus a few symbols, the mono font whole
//   pyftsubset X.ttf --unicodes="U+0020-017F,U+2010-203A,U+20AC,U+2190-2193,U+2205,U+2212,U+25CF" --layout-features='*' --flavor=woff2
const fonts = [['Unbounded', 'Unbounded.woff2'], ['Space Grotesk', 'SpaceGrotesk.woff2'], ['JetBrains Mono', 'JetBrainsMono.woff2']]
  .map(([family, file]) => `@font-face{font-family:"${family}";src:url(data:font/woff2;base64,${fs.readFileSync(`src/deck/fonts/${file}`).toString('base64')}) format("woff2");font-weight:100 900;font-style:normal;font-display:swap;}`)
  .join('\n');
const fontLicense = read('src/deck/fonts/OFL.txt');
const css = [`/*\n${fontLicense}\n*/\n${fonts}`, ...o.modules.map((m) => `/* @src ${m.id}/styles.css */\n${m.css.map((f) => `/* @css ${f} */\n${read(f)}`).join('\n')}`), ...(o.css || []).map((f) => `/* @css ${f} */\n${read(f)}`)].join('\n'); // fork: shared CSS (mobile) last

const dir = `dist/${manifest.id}`; // fork: the folder follows the plugin id (was dist/neon-deck)
fs.rmSync(dir, { recursive: true, force: true });
fs.mkdirSync(dir, { recursive: true });
fs.writeFileSync(`${dir}/main.js`, js.join('\n') + '\n');
fs.writeFileSync(`${dir}/styles.css`, css + '\n');
fs.writeFileSync(`${dir}/manifest.json`, JSON.stringify({ ...manifest, version }, null, 2) + '\n');
fs.copyFileSync(o.manifest, 'manifest.json'); // the community list reads manifest.json at the repo root
execFileSync(process.execPath, ['--check', `${dir}/main.js`]);
console.log(`built ${dir} (${version}, ${js.join('\n').split('\n').length} lines)`);
