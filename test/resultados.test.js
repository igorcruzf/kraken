// Como a partida acabou, para o perfil de cada pessoa (a opção `results` do base.js).
const test = require('node:test');
const assert = require('node:assert/strict');
const G = require('../game.js');

const end = (winner, teams) => ({ phase: 'end', result: { winner }, teams });

test('a tripulação inteira vence ou perde', () => {
  assert.deepEqual(G.results(end('B', { a: 'A', b: 'B' })), { by: { a: 'lost', b: 'won' } });
  assert.deepEqual(G.results(end('B', { a: 'A', b: 'A' })), { by: { a: 'lost', b: 'lost' } });
  assert.deepEqual(G.results(end(null, { a: 'A', b: 'B' })), null);
  assert.deepEqual(G.results({ phase: 'dig', result: null, teams: { a: 'A' } }), null);
});
