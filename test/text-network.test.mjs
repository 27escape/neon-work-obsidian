// Review R7.4: the graph's maths on small graphs with known answers.
import test from 'node:test';
import assert from 'node:assert/strict';
import { load } from './load.mjs';

const N = load('neon-deck', ['tokenize', 'lemma', 'louvain', 'modularity', 'betweenness', 'analyzeNetwork', 'STOPWORDS']);
const plain = (x) => JSON.parse(JSON.stringify(x));
// two groups of four, fully joined inside, with one edge between them (3 – 4)
const clique = (ids) => ids.flatMap((a, i) => ids.slice(i + 1).map((b) => [a, b, 1]));
const EDGES = [...clique([0, 1, 2, 3]), ...clique([4, 5, 6, 7]), [3, 4, 1]];

test('words: lower case, plurals made singular, stop words and short words left out', () => {
  assert.equal(N.lemma('policies'), 'policy');
  assert.equal(N.lemma('status'), 'status');
  const words = plain(N.tokenize('The Servers and the networks', new Set(N.STOPWORDS)));
  assert.ok(words.includes('server') && words.includes('network'), words.join(' '));
  assert.ok(!words.includes('the') && !words.includes('and'));
});

test('topics: two groups joined by one edge are found as two topics', () => {
  const comm = plain(N.louvain(8, EDGES));
  assert.equal(new Set(comm.slice(0, 4)).size, 1);
  assert.equal(new Set(comm.slice(4)).size, 1);
  assert.notEqual(comm[0], comm[4]);
  assert.ok(N.modularity(EDGES, comm) > 0.35, 'well separated');
  assert.ok(N.modularity(EDGES, comm) > N.modularity(EDGES, [0, 0, 0, 0, 0, 0, 0, 0]));
});

test('bridges: the two nodes on the joining edge carry the most shortest paths', () => {
  const adj = Array.from({ length: 8 }, () => []);
  for (const [a, b] of EDGES) adj[a].push(b), adj[b].push(a);
  const bc = [...N.betweenness(8, adj)];
  const top = bc.map((v, i) => [v, i]).sort((x, y) => y[0] - x[0]).slice(0, 2).map((x) => x[1]).sort();
  assert.deepEqual(top, [3, 4]);
  assert.equal(bc[0], 0, 'a node inside a group bridges nothing');
});

test('the whole analysis: two topics, and a structure called diversified or dispersed', () => {
  const an = N.analyzeNetwork(8, EDGES);
  assert.equal(an.topics.length, 2);
  assert.ok(['Diversified', 'Dispersed'].includes(an.diversity), an.diversity);
});
