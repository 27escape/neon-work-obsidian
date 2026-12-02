// 1.7: the Weave — notes that name each other without linking.
import test from 'node:test';
import assert from 'node:assert/strict';
import { load } from './load.mjs';

const W = load('neon-deck', ['weaveName', 'weaveMask', 'weaveFind', 'weaveLink', 'weaveSnippet']);
const plain = (x) => JSON.parse(JSON.stringify(x));

test('names worth looking for', () => {
  assert.deepEqual(plain(W.weaveName('Local AI pilot')), ['local', 'ai', 'pilot']);
  assert.deepEqual(plain(W.weaveName('Kubernetes')), ['kubernetes']);
  assert.equal(W.weaveName('AI'), null, 'too short');
  assert.equal(W.weaveName('2026-11-30'), null, 'a date');
  assert.equal(W.weaveName('20261119_093015'), null, 'an inbox note');
  assert.equal(W.weaveName('about'), null, 'a common word');
  assert.equal(W.weaveName('Todo'), null, 'one short word');
  assert.equal(W.weaveName('The Other'), null, 'only common words');
});

test('the mask keeps positions and hides links, code and properties', () => {
  const t = '---\ntitle: Local AI pilot\n---\nSee [[Local AI pilot]] and `Local AI pilot` and https://x.y/Local';
  const m = W.weaveMask(t);
  assert.equal(m.length, t.length);
  assert.ok(!/Local/.test(m));
});

const notes = [
  { path: 'a.md', names: ['Local AI pilot', 'private AI'] },
  { path: 'b.md', names: ['Code factory'] },
  { path: 'c.md', names: ['Kubernetes'] },
  { path: 'd.md', names: ['Budget 2027'] },
];

test('unlinked mentions, pairs and order', () => {
  const docs = [
    { path: 'a.md', text: '# Plan\nThe code factory could host this.\nAgain: Code Factory.' },
    { path: 'b.md', text: 'Part of the Local AI pilot.\nkubernetes is lower case here.' },
    { path: 'c.md', text: 'Runs the [[Local AI pilot]]; see also Budget 2027.' },
    { path: 'd.md', text: 'Mentions Kubernetes once; private-AI and private AI both count.' },
  ];
  const linked = (a, b) => a === 'c.md' && b === 'a.md';
  const out = plain(W.weaveFind(docs, notes, linked));
  assert.deepEqual(out.map((x) => [x.from, x.to, x.mutual, x.count]), [
    ['a.md', 'b.md', true, 3],
    ['c.md', 'd.md', true, 2],
    ['d.md', 'a.md', false, 2],
  ]);
  assert.equal(out[0].snippet, 'The code factory could host this.');
  // c.md links to a.md already; b.md's lower-case "kubernetes" is not a proper noun
  assert.ok(!out.some((x) => x.from === 'c.md' && x.to === 'a.md'));
  assert.ok(!out.some((x) => x.from === 'b.md' && x.to === 'c.md'));
  // ignored pairs stay out
  const ign = plain(W.weaveFind(docs, notes, linked, ['d.md → c.md']));
  assert.ok(ign.some((x) => x.from === 'c.md' && x.to === 'd.md' && !x.mutual), 'one way ignored: the other way stays');
});

test('one-word names keep their capitals; person notes are left out', () => {
  const ns = [{ path: 'CLAUDE.md', names: ['CLAUDE'] }, { path: 'k.md', names: ['kubernetes'] }, { path: '@Kevin.md', names: ['@Kevin Mulholland', 'Kevin'] }];
  const out = plain(W.weaveFind([{ path: 'x.md', text: 'Claude runs on Kubernetes for Kevin Mulholland; see CLAUDE.' }], ns));
  assert.deepEqual(out.map((x) => x.to).sort(), ['CLAUDE.md', 'k.md']);
  assert.equal(out.find((x) => x.to === 'CLAUDE.md').count, 1, 'only the CLAUDE written in capitals');
});

test('a name several notes share is skipped', () => {
  const ns = [{ path: 'a/README.md', names: ['README'] }, { path: 'b/README.md', names: ['README'] }, { path: 'g.md', names: ['Glossary'] }];
  assert.deepEqual(plain(W.weaveFind([{ path: 'x.md', text: 'See the README and the Glossary.' }], ns)).map((x) => x.to), ['g.md']);
});

test('a name inside a longer word or a tag is not a mention', () => {
  const out = W.weaveFind([{ path: 'x.md', text: 'Kubernetesy things #Kubernetes and Code factoryish.' }], notes);
  assert.equal(out.length, 0);
});

test('Link: the first plain mention becomes a link, keeping how it was written', () => {
  const t = '---\ntags: [x]\n---\nSee [[Other]]. The code factory is busy; the code factory again.';
  assert.equal(W.weaveLink(t, 'Code factory', 'Code factory'), '---\ntags: [x]\n---\nSee [[Other]]. The [[Code factory|code factory]] is busy; the code factory again.');
  assert.equal(W.weaveLink('Code factory today', 'Code factory', 'Code factory'), '[[Code factory]] today');
  assert.equal(W.weaveLink('Use Kubernetes.', 'Kubernetes', 'Infra/Kubernetes'), 'Use [[Infra/Kubernetes|Kubernetes]].');
  assert.equal(W.weaveLink('nothing here', 'Code factory', 'Code factory'), 'nothing here');
});

test('snippet: the line around the mention, list and heading marks taken out', () => {
  const t = '- [ ] ask **Sam** about the Code factory budget';
  const at = t.indexOf('Code');
  assert.equal(W.weaveSnippet(t, at, at + 12), 'ask Sam about the Code factory budget');
});

test('Weave: folders left out (1.9)', () => {
  const S = load('neon-deck', ['weaveFolders', 'weaveSkipped']);
  const f = S.weaveFolders(' 2.Resources/ClaudeLogs/, Daily ,, ');
  assert.deepEqual(plain(f), ['2.Resources/ClaudeLogs', 'Daily']);
  assert.equal(S.weaveSkipped('2.Resources/ClaudeLogs/2026-11-13 Dashboard refresh.md', f), true);
  assert.equal(S.weaveSkipped('Daily/2026/2026-12-02.md', f), true, 'and below');
  assert.equal(S.weaveSkipped('Daily notes/x.md', f), false, 'a folder whose name only starts the same');
  assert.equal(S.weaveSkipped('2.Resources/Dashboard.md', f), false);
});
