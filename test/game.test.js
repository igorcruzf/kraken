// Kraken: regras pelo log de eventos da biblioteca de salas (sem rede).
const test = require('node:test');
const assert = require('node:assert/strict');
const Salas = require('../vendor/salas.js');
const TEMAS = require('../palavras.js');
const K = require('../game.js');

const GAME = K.definition(TEMAS);

/** Uma mesa de mentira: cada ação entra no log e as regras respondem como na sala de verdade. */
function table(names, seed = '') {
  const events = [];
  let ts = 0;
  let seq = 0;
  const push = (type, by, data) => {
    const ev = { id: `ev${seed}${String(++seq).padStart(5, '0')}`, ts: ++ts, by, type, data };
    const d = Salas.derive(GAME, [...events, ev]);
    if (d.rejected.has(ev.id)) throw new Error(d.rejected.get(ev.id));
    events.push(ev);
    t.d = d;
    return d;
  };
  const ids = names.map((n) => n.toLowerCase());
  const t = {
    ids,
    d: null,
    events,
    act: (by, type, data = {}) => push(type, by, type.startsWith('$') ? data : { step: t.st.step, ...data }),
    get st() { return t.d.state; },
    view: (pid) => K.viewFor(t.st, pid, t.d.roster, () => true),
    cap: (team = t.st.turn) => t.st.captains[team],
    digger: () => t.ids.find((id) => t.d.roster.get(id) && t.view(id).canDig),
    /** Uma ilha fechada com este conteúdo (de quem é a vez: 'mine'; do outro: 'theirs'). */
    island(kind, skip = []) {
      const k = kind === 'mine' ? t.st.turn : kind === 'theirs' ? K.other(t.st.turn) : kind;
      return t.st.key.split('').findIndex((x, i) => x === k && !t.st.open[i] && !skip.includes(i));
    },
    /** Uma fila de ilhas fechadas com estes conteúdos, sem repetir. */
    row: (...kinds) => kinds.reduce((list, kind) => [...list, t.island(kind, list)], []),
    dig: (...kinds) => t.act(t.digger(), 'dig', { list: t.row(...kinds) }),
  };
  push('$create', ids[0], {});
  ids.forEach((id, i) => push('$join', id, { name: names[i] }));
  return t;
}
const four = (seed) => {
  const t = table(['Ana', 'Bia', 'Caio', 'Duda'], seed);
  t.act('ana', 'start');
  return t;
};

test('entra na tripulação menor, cada uma com capitão, e o mapa sai com 9, 8, 7 e 1', () => {
  const t = table(['Ana', 'Bia', 'Caio', 'Duda']);
  assert.deepEqual(t.st.teams, { ana: 'A', bia: 'B', caio: 'A', duda: 'B' });
  assert.deepEqual(t.st.next, { A: 'ana', B: 'bia' });
  assert.throws(() => t.act('bia', 'start'), /organiza/);
  t.act('ana', 'start');
  const { st } = t;
  assert.equal(st.phase, 'dig');
  assert.equal(st.turn, st.starts);
  const count = (k) => st.key.split('').filter((x) => x === k).length;
  assert.equal(count(st.starts), 9);
  assert.equal(count(K.other(st.starts)), 8);
  assert.equal(count('N'), 7);
  assert.equal(count('K'), 1);
  assert.equal(new Set(st.words.map(K.norm)).size, 25);
});

test('só os capitães veem o mapa; os outros, só o que já foi aberto', () => {
  const t = four();
  for (const id of ['ana', 'bia']) assert.ok(t.view(id).islands.every((x) => x.kind), `${id} vê o mapa`);
  for (const id of ['caio', 'duda']) assert.ok(t.view(id).islands.every((x) => x.kind === null), `${id} não vê`);
  const i = t.island('mine');
  t.dig('mine');
  for (const id of ['caio', 'duda']) {
    const seen = t.view(id).islands.filter((x) => x.kind);
    assert.deepEqual(seen.map((x) => x.i), [i]);
  }
  // nada do mapa escapa por outro campo da visão
  const { islands, ...rest } = t.view('caio');
  assert.ok(!JSON.stringify(rest).includes(t.st.key));
});

test('quem viu o mapa não cava, e a outra tripulação espera a vez', () => {
  const t = four();
  const rival = t.cap(K.other(t.st.turn));
  assert.equal(t.view(t.cap()).speak, true, 'o capitão da vez fala a dica');
  assert.equal(t.view(rival).speak, false);
  const outsider = t.ids.find((id) => t.st.teams[id] !== t.st.turn && !t.st.saw.includes(id));
  for (const [type, data] of [['dig', { list: [0] }], ['aim', { i: 0, on: true }]]) {
    assert.throws(() => t.act(t.cap(), type, data), /Quem viu o mapa/);
    assert.throws(() => t.act(outsider, type, data), /outra tripulação/);
  }
  t.act(t.digger(), 'aim', { i: 0, on: true });
  assert.equal(t.view(t.cap()).speak, false, 'já estão marcando: a dica foi dada');
});

test('as marcadas abrem todas, na ordem: errar uma não fecha as outras', () => {
  const t = four();
  const first = t.st.turn;
  const list = t.row('mine', 'N', 'theirs', 'mine');
  t.act(t.digger(), 'dig', { list });
  assert.deepEqual([t.st.news.list, t.st.news.opened, t.st.news.team], [list, 4, first]);
  assert.deepEqual(t.st.open.flatMap((o, i) => (o ? [i] : [])), [...list].sort((a, b) => a - b));
  assert.equal(t.view('ana').left[first], 7);
  assert.equal(t.view('ana').left[K.other(first)], 7, 'o tesouro do rival fica com ele');
  assert.equal(t.st.turn, K.other(first));
});

test('depois de cavar a vez passa, mesmo acertando tudo', () => {
  const t = four();
  const first = t.st.turn;
  t.dig('mine');
  assert.equal(t.st.turn, K.other(first));
  t.dig('mine', 'mine', 'mine');
  assert.equal(t.st.turn, first);
  assert.equal(t.st.phase, 'dig');
});

test('só cava uma fila de ilhas fechadas, sem repetir e com pelo menos uma', () => {
  const t = four();
  const [open] = t.row('N');
  t.dig('N');
  const [a, b] = t.row('mine', 'mine');
  for (const list of [undefined, null, [], 'a']) assert.throws(() => t.act(t.digger(), 'dig', { list }), /pelo menos uma/);
  assert.throws(() => t.act(t.digger(), 'dig', { list: [a, b, a] }), /repetida/);
  assert.throws(() => t.act(t.digger(), 'dig', { list: [a, open] }), /já foi aberta/);
  for (const bad of [-1, 25, 1.5, null, '3']) assert.throws(() => t.act(t.digger(), 'dig', { list: [a, bad] }), /inválida/);
  assert.equal(t.st.open.filter(Boolean).length, 1, 'fila recusada não abre nada');
});

test('Kraken: quem cavou perde na hora, o resto da fila nem abre e o mapa aparece para todos', () => {
  const t = four();
  const first = t.st.turn;
  const list = t.row('mine', 'K', 'mine', 'N');
  t.act(t.digger(), 'dig', { list });
  assert.equal(t.st.phase, 'end');
  assert.deepEqual(t.st.result, { winner: K.other(first), why: 'kraken', team: first });
  assert.equal(t.st.wins[K.other(first)], 1);
  assert.deepEqual([t.st.news.list, t.st.news.opened], [list, 2]);
  assert.deepEqual(list.map((i) => t.st.open[i]), [true, true, false, false]);
  assert.ok(t.view('caio').islands.every((x) => x.kind));
});

test('quem completa os tesouros vence ali mesmo: o Kraken que vinha depois não abre', () => {
  const t = four();
  const first = t.st.turn;
  t.dig(...Array(9).fill('mine'), 'K');
  assert.deepEqual(t.st.result, { winner: first, why: 'tesouros', team: first });
  assert.equal(t.st.news.opened, 9);
  assert.equal(t.st.open[t.st.key.indexOf('K')], false);
});

test('o último tesouro vale mesmo quando é o rival que cava', () => {
  const t = four();
  const first = t.st.turn;
  t.dig(...Array(8).fill('mine'));
  t.dig('mine', 'theirs', 'mine');
  assert.deepEqual(t.st.result, { winner: first, why: 'presente', team: K.other(first) });
  assert.equal(t.st.news.opened, 2);
});

test('duas pessoas confirmando juntas não cavam duas vezes', () => {
  const t = four();
  const { step } = t.st;
  t.act(t.digger(), 'dig', { list: t.row('mine'), step });
  assert.throws(() => t.act(t.digger(), 'dig', { list: t.row('mine'), step }), /já passou/);
  assert.equal(t.st.open.filter(Boolean).length, 1);
});

test('marcar: uma fila só para a tripulação, na ordem dos toques, que todos veem', () => {
  const t = table(['Ana', 'Bia', 'Caio', 'Duda', 'Edu', 'Fe']);
  t.act('ana', 'start');
  const [one, two] = t.ids.filter((id) => t.view(id).canDig);
  const [a, b, c] = t.row('mine', 'mine', 'N');
  t.act(one, 'aim', { i: a, on: true });
  t.act(two, 'aim', { i: b, on: true });
  t.act(two, 'aim', { i: a, on: true }); // os dois tocaram na mesma ilha: continua marcada, uma vez só
  t.act(one, 'aim', { i: c, on: true });
  for (const id of t.ids) {
    const v = t.view(id);
    assert.deepEqual(v.aims, [a, b, c]);
    assert.deepEqual([a, b, c].map((i) => v.islands[i].order), [1, 2, 3]);
    assert.equal(v.islands.filter((x) => x.order).length, 3);
  }
  t.act(two, 'aim', { i: a, on: false }); // um tira a marca do outro, e a fila anda
  t.act(one, 'aim', { i: a, on: false });
  assert.deepEqual([a, b, c].map((i) => t.view('ana').islands[i].order), [0, 1, 2]);
  assert.throws(() => t.act(one, 'aim', { i: 25, on: true }), /inválida/);

  // vale a fila de quem confirmou, mesmo que alguém tenha mexido um instante antes
  t.act(two, 'dig', { list: [b] });
  assert.deepEqual([a, b, c].map((i) => t.st.open[i]), [false, true, false]);
  assert.deepEqual(t.view('ana').aims, [], 'a próxima vez começa sem marcas');
  assert.throws(() => t.act(t.digger(), 'aim', { i: b, on: true }), /já foi aberta/);
});

test('abrindo uma por uma: a tela não adianta o que ainda vai abrir', () => {
  const t = four();
  const first = t.st.turn;
  const rival = K.other(first);
  const caps = { ...t.st.captains };
  const list = t.row('mine', 'theirs', 'K', 'N');
  t.act(t.digger(), 'dig', { list });
  assert.equal(t.st.phase, 'end');
  for (const id of t.ids) {
    const full = t.view(id);
    for (let shown = 0; shown <= t.st.news.opened; shown++) {
      const v = K.unveil(full, shown);
      const seen = list.slice(0, shown);
      assert.deepEqual([v.phase, v.turn, v.result, v.mark, v.opening], ['dig', first, null, null, shown]);
      assert.deepEqual(v.left, { [first]: shown > 0 ? 8 : 9, [rival]: shown > 1 ? 7 : 8 });
      assert.deepEqual(v.islands.filter((x) => x.open).map((x) => x.i), [...seen].sort((a, b) => a - b));
      assert.deepEqual(list.map((i) => v.islands[i].order), [1, 2, 3, 4], 'as marcas ficam, mesmo as que não vão abrir');
      const kinds = v.islands.filter((x) => x.kind).length;
      const captain = [caps.A, caps.B].includes(id);
      assert.equal(v.captain, captain ? K.TEAMS.find((x) => caps[x] === id) : null);
      assert.equal(kinds, captain ? 25 : shown, `${id} com ${shown} abertas`);
      assert.ok(!v.canDig && !v.speak && !v.canInvalid && !v.canHelm && !v.canSkip && !v.stuck, 'ninguém age');
    }
    assert.equal(full.phase, 'end', 'a visão de verdade não muda');
    assert.ok(full.players.every((p) => !p.captain));
    assert.deepEqual(K.unveil(full, 0).players.filter((p) => p.captain).map((p) => p.id).sort(), [caps.A, caps.B].sort());
  }
});

test('abrindo uma por uma no meio da partida: a vez seguinte, a entrega do rival e as marcas novas esperam', () => {
  for (const mode of ['times', 'coop']) {
    const t = table(['Ana', 'Bia', 'Caio', 'Duda'], mode);
    if (mode === 'coop') t.act('ana', 'mode', { mode });
    t.act('ana', 'start');
    const first = t.st.turn;
    t.dig('mine', 'N');
    assert.equal(t.st.phase, mode === 'coop' ? 'mark' : 'dig');
    // em outro celular a abertura já acabou, e a tripulação seguinte marcou uma
    if (mode === 'times') t.act(t.digger(), 'aim', { i: t.island('mine'), on: true });
    for (const id of t.ids) {
      for (const shown of [0, 1, 2]) {
        const v = K.unveil(t.view(id), shown);
        assert.deepEqual([v.phase, v.turn, v.mark, v.result, v.aims], ['dig', first, null, null, []]);
        assert.deepEqual(v.islands.filter((x) => x.order).length, 2, 'só as marcas desta cavada');
        assert.ok(!v.canDig && !v.speak && !v.canInvalid && !v.canHelm && !v.canSkip && !v.stuck && !v.nobodyDigs, 'ninguém age');
      }
    }
  }
});

test('dica inválida: a vez passa e o capitão rival abre uma ilha sua (ou não)', () => {
  const t = four();
  const first = t.st.turn;
  const rival = K.other(first);
  t.act(t.digger(), 'aim', { i: 0, on: true });
  assert.throws(() => t.act(t.cap(), 'invalid'), /outra tripulação/);
  assert.throws(() => t.act(t.digger(), 'invalid'), /outra tripulação/);
  t.act(t.cap(rival), 'invalid');
  assert.equal(t.st.phase, 'mark');
  assert.equal(t.st.turn, rival);
  assert.deepEqual(t.st.aims, [], 'as marcas daquela dica somem');
  assert.equal(t.st.news.how, 'invalid');
  assert.throws(() => t.act(t.cap(first), 'mark', { i: t.island('mine') }), /capitão/);
  assert.throws(() => t.act(t.cap(rival), 'mark', { i: t.island('N') }), /esse tesouro/);
  t.act(t.cap(rival), 'mark', { i: t.island('mine') });
  assert.equal(t.view('ana').left[rival], 7);
  assert.equal(t.st.phase, 'dig');
  assert.equal(t.st.turn, rival);
  // agora sem abrir nada
  t.act(t.cap(first), 'invalid');
  t.act(t.cap(first), 'mark', { i: null });
  assert.equal(t.st.turn, first);
  assert.equal(t.view('ana').left[first], 9);
});

test('três pessoas: dois capitães e uma tripulação que cava pelos dois', () => {
  const t = table(['Ana', 'Bia', 'Caio']);
  t.act('ana', 'start');
  const seen = [];
  for (let k = 0; k < 2; k++) {
    assert.equal(t.digger(), 'caio');
    seen.push(t.view('caio').forOther);
    t.dig('mine');
  }
  assert.deepEqual(seen.sort(), [false, true]);
  const two = table(['Ana', 'Bia']);
  assert.throws(() => two.act('ana', 'start'), /pelo menos 3/);
});

test('cada tripulação precisa de alguém', () => {
  const t = table(['Ana', 'Bia', 'Caio']);
  t.act('bia', 'team', { team: 'A' });
  assert.throws(() => t.act('ana', 'start'), /Cada tripulação/);
  t.act('ana', 'shuffleTeams');
  t.act('ana', 'start');
  assert.equal(t.st.phase, 'dig');
});

test('todo mundo junto: o capitão entrega uma ilha ao rival a cada vez', () => {
  const t = table(['Ana', 'Bia']);
  t.act('ana', 'mode', { mode: 'coop' });
  assert.deepEqual(t.st.teams, { ana: 'A', bia: 'A' });
  t.act('ana', 'start');
  assert.equal(t.st.turn, 'A');
  assert.deepEqual(t.st.captains, { A: 'ana', B: null });
  assert.equal(t.view('bia').left.A, 9);
  t.dig('mine', 'N', 'mine');
  assert.equal(t.st.phase, 'mark');
  assert.throws(() => t.act('ana', 'mark', { i: null }), /do rival/);
  assert.throws(() => t.act('bia', 'mark', { i: t.island('B') }), /capitão/);
  t.act('ana', 'mark', { i: t.island('B') });
  assert.equal(t.view('bia').left.B, 7);
  assert.equal(t.st.phase, 'dig');
  assert.equal(t.st.turn, 'A');
  // cavar no rival abre a ilha dele, e o capitão ainda entrega outra
  t.dig('B');
  t.act('ana', 'mark', { i: t.island('B') });
  assert.equal(t.view('bia').left.B, 5);
  t.dig(...Array(7).fill('mine'));
  assert.deepEqual(t.st.result, { winner: 'A', why: 'tesouros', team: 'A' });
  assert.deepEqual(t.st.wins, { A: 0, B: 0 });
});

test('todo mundo junto: perde quando o rival completa os tesouros', () => {
  const t = table(['Ana', 'Bia', 'Caio']);
  t.act('ana', 'mode', { mode: 'coop' });
  t.act('ana', 'start');
  while (t.st.phase !== 'end') {
    t.dig(t.island('N') < 0 ? 'B' : 'N');
    if (t.st.phase === 'mark') t.act(t.cap(), 'mark', { i: t.island('B') });
  }
  assert.deepEqual(t.st.result, { winner: 'B', why: 'rival', team: 'A' });
});

test('capitães se revezam, e quem começa também', () => {
  const t = table(['Ana', 'Bia', 'Caio', 'Duda']);
  const caps = [];
  const starts = [];
  for (let k = 0; k < 4; k++) {
    t.act('ana', 'start');
    caps.push(`${t.st.captains.A}+${t.st.captains.B}`);
    starts.push(t.st.starts);
    t.dig('K');
  }
  assert.deepEqual(caps, ['ana+bia', 'caio+duda', 'ana+bia', 'caio+duda']);
  assert.notEqual(starts[0], starts[1]);
  assert.equal(starts[0], starts[2]);
});

test('capitães em rodízio: quem chega empata com quem foi menos vezes, e quem some e volta não perde a vez', () => {
  const captains = (t, n) => Array.from({ length: n }, () => {
    t.act('ana', 'start');
    const cap = t.st.captains.A;
    t.act('ana', 'finish');
    return cap;
  });
  const t = table(['Ana', 'Bia', 'Caio', 'Duda']);
  assert.deepEqual(captains(t, 4), ['ana', 'caio', 'ana', 'caio']);
  t.act('edu', '$join', { name: 'Edu' });
  assert.equal(t.st.teams.edu, 'A');
  assert.deepEqual(captains(t, 6), ['ana', 'caio', 'edu', 'ana', 'caio', 'edu']);

  const five = table(['Ana', 'Bia', 'Caio', 'Duda', 'Edu']);
  assert.deepEqual(captains(five, 2), ['ana', 'caio']);
  five.act('ana', '$away', { player: 'edu' }); // o celular dormiu
  five.act('edu', '$back');
  assert.deepEqual(captains(five, 1), ['edu']);

  const away = table(['Ana', 'Bia', 'Caio', 'Duda', 'Gil', 'Edu']);
  away.act('ana', '$away', { player: 'gil' }); // sumiu, e ficou com zero
  captains(away, 4);
  away.act('hugo', '$join', { name: 'Hugo' });
  assert.equal(away.st.teams.hugo, 'A');
  const seq = captains(away, 6);
  assert.ok(seq.includes('hugo'));
  assert.ok(seq.filter((id) => id === 'hugo').length <= 2, seq.join());
});

test('na espera: quem quiser se oferece para capitão; trocar de lado arruma os capitães', () => {
  const t = table(['Ana', 'Bia', 'Caio', 'Duda']);
  t.act('caio', 'captain');
  assert.equal(t.st.next.A, 'caio');
  t.act('caio', 'team', { team: 'B' });
  assert.deepEqual(t.st.next, { A: 'ana', B: 'bia' });
  t.act('$', '$join', { name: 'Edu' });
  assert.equal(t.st.teams.$, 'A');
  t.act('ana', '$leave');
  assert.equal(t.st.next.A, '$');
});

test('capitão sumiu: alguém da tripulação assume o mapa e deixa de cavar', () => {
  const t = table(['Ana', 'Bia', 'Caio', 'Duda', 'Edu', 'Fe']);
  t.act('ana', 'start');
  const gone = t.cap();
  const mates = t.ids.filter((id) => t.st.teams[id] === t.st.turn && id !== gone);
  const rivals = t.ids.filter((id) => t.st.teams[id] !== t.st.turn);
  assert.equal(t.view(mates[0]).canHelm, false);
  t.act(rivals[0], '$away', { player: gone });
  assert.equal(t.view(mates[0]).canHelm, true);
  assert.equal(t.view(rivals[1]).canHelm, false, 'só a própria tripulação');
  t.act(mates[0], 'helm');
  assert.equal(t.cap(), mates[0]);
  assert.throws(() => t.act(mates[1], 'helm'), /não dá/);
  assert.deepEqual(t.ids.filter((id) => t.view(id).canDig), [mates[1]]);
  // o antigo capitão volta: já viu o mapa, então só assiste
  t.act(gone, '$back');
  assert.equal(t.view(gone).canDig, false);
  assert.equal(t.view(gone).sawMap, true);
  assert.ok(t.view(gone).islands.every((x) => x.kind === null));
});

test('ninguém assume o mapa se não sobrar quem cave', () => {
  const t = table(['Ana', 'Bia', 'Caio']);
  t.act('ana', 'start');
  t.act('caio', '$away', { player: t.cap() });
  assert.equal(t.view('caio').canHelm, false);
  assert.throws(() => t.act('caio', 'helm'), /não dá/);
});

test('o capitão que ia abrir uma ilha vai embora: qualquer um segue sem abrir', () => {
  const t = table(['Ana', 'Bia', 'Caio']);
  t.act('ana', 'start');
  const judge = t.cap(K.other(t.st.turn));
  const [digger] = t.ids.filter((id) => !t.st.saw.includes(id));
  t.act(judge, 'invalid');
  assert.equal(t.view(digger).canSkip, false);
  assert.throws(() => t.act(digger, 'mark', { i: null }), /capitão/, 'com ele na mesa, quem escolhe é ele');
  t.act(judge, '$leave', { player: judge });
  const v = t.view(digger);
  assert.deepEqual([v.canHelm, v.canSkip, v.stuck], [false, true, true]);
  assert.throws(() => t.act(digger, 'mark', { i: t.island('theirs') }), /capitão/, 'sem ver o mapa, não abre');
  t.act(digger, 'mark', { i: null });
  assert.equal(t.st.phase, 'dig');
  assert.ok(t.st.open.every((o) => !o));
});

test('todo mundo junto, em dois: sem o capitão, só resta encerrar', () => {
  const t = table(['Ana', 'Bia']);
  t.act('ana', 'mode', { mode: 'coop' });
  t.act('ana', 'start');
  assert.equal(t.view('bia').stuck, false);
  t.dig('N');
  t.act('ana', '$leave', { player: 'ana' });
  const v = t.view('bia');
  assert.deepEqual([v.phase, v.canHelm, v.canSkip, v.stuck, v.hostId], ['mark', false, false, true, 'bia']);
  t.act('bia', 'finish');
  assert.equal(t.st.phase, 'end');
});

test('quem cava some: a outra tripulação cava; sem ninguém, a partida espera', () => {
  const t = four();
  const own = t.digger();
  t.act('ana', '$away', { player: own });
  const sub = t.digger();
  assert.notEqual(sub, own);
  assert.equal(t.view(sub).forOther, true);
  t.act('ana', '$away', { player: sub });
  assert.equal(t.view('ana').nobodyDigs, true);
  assert.equal(t.view('ana').stuck, true);
  t.act('ana', 'finish');
  assert.deepEqual(t.st.result, { winner: null, why: 'encerrada', team: t.st.turn });
  assert.deepEqual(t.st.wins, { A: 0, B: 0 });
});

test('quem chega no meio entra cavando na menor tripulação', () => {
  const t = four();
  t.act('edu', '$join', { name: 'Edu' });
  assert.equal(t.st.teams.edu, 'A');
  assert.equal(t.st.captains.A !== 'edu' && t.st.captains.B !== 'edu', true);
  assert.ok(t.view('edu').islands.every((x) => x.kind === null));
});

test('temas: um só usa a cartela inteira; vários sorteiam sem repetir palavra nem partida', () => {
  const t = table(['Ana', 'Bia', 'Caio', 'Duda']);
  assert.throws(() => t.act('ana', 'decks', { decks: [] }), /pelo menos um/);
  assert.throws(() => t.act('ana', 'decks', { decks: ['nada'] }), /pelo menos um/);
  assert.throws(() => t.act('bia', 'decks', { decks: ['doces'] }), /organiza/);
  t.act('ana', 'decks', { decks: ['doces'] });
  t.act('ana', 'start');
  const doces = TEMAS.find((x) => x.id === 'doces').palavras;
  assert.deepEqual([...t.st.words].sort(), [...doces].sort());

  t.act('ana', 'finish');
  t.act('ana', 'lobby');
  t.act('ana', 'decks', { decks: ['carro', 'maquiagem', 'roupas'] }); // Espelho e Cinto se repetem entre eles
  const seen = [];
  for (let k = 0; k < 2; k++) {
    t.act('ana', 'start');
    assert.equal(new Set(t.st.words.map(K.norm)).size, 25);
    seen.push(...t.st.words);
    t.act('ana', 'finish');
  }
  assert.equal(new Set(seen).size, 50, 'a segunda partida não repete a primeira');
  t.act('ana', 'start'); // sobraram 23 inéditas: completa com as mais antigas
  assert.equal(new Set(t.st.words.map(K.norm)).size, 25);
  assert.equal(t.st.words.filter((w) => !seen.includes(w)).length, 23);
});

test('todos os temas têm 25 palavras ou mais, sem repetição, e cabem na ilha', () => {
  assert.equal(TEMAS.length, 14);
  for (const tema of TEMAS) {
    assert.ok(tema.palavras.length >= 25, tema.nome);
    assert.equal(new Set(tema.palavras.map(K.norm)).size, tema.palavras.length, `${tema.nome}: palavra repetida`);
    for (const w of tema.palavras) for (const part of w.split(/[\s-]/)) assert.ok(part.length <= 11, w);
  }
});

test('lista de palavras diferente muda a versão, e a sala avisa o celular desatualizado', () => {
  const edited = TEMAS.map((t, i) => (i === TEMAS.length - 1 ? { ...t, palavras: [...t.palavras.slice(1), 'outra'] } : t));
  assert.equal(K.definition(TEMAS).version, GAME.version);
  assert.notEqual(K.definition(edited).version, GAME.version);
});

test('ampulheta: qualquer um vira, virar de novo recomeça, e some quando a fase anda', () => {
  const t = four();
  t.act('duda', 'sand');
  assert.equal(t.st.sand.by, 'duda');
  const { step, sand } = t.st;
  t.act('caio', 'sand');
  assert.notEqual(t.st.sand.id, sand.id, 'virada nova: cada celular recomeça a contar');
  assert.equal(t.st.sand.by, 'caio');
  assert.equal(t.st.step, step, 'virar a ampulheta não atrapalha quem ia agir');
  t.dig('mine');
  assert.equal(t.st.sand, null);
});

test('sala de espera: volta depois da partida; modo e temas só ali', () => {
  const t = four();
  assert.throws(() => t.act('ana', 'mode', { mode: 'coop' }), /antes da partida/);
  assert.throws(() => t.act('bia', 'team', { team: 'A' }), /antes da partida/);
  assert.throws(() => t.act('ana', 'lobby'), /Agora não/);
  t.dig('K');
  t.act('ana', 'lobby');
  assert.equal(t.st.phase, 'lobby');
  assert.equal(t.st.news, null);
  assert.deepEqual(t.st.next, { A: 'caio', B: 'duda' });
  t.act('ana', 'mode', { mode: 'coop' });
  t.act('ana', 'mode', { mode: 'times' });
  assert.deepEqual(t.st.teams, { ana: 'A', bia: 'B', caio: 'A', duda: 'B' });
});

test('partidas ao acaso: sempre terminam, com contas certas e sem vazar o mapa', () => {
  let x = 7;
  const rnd = (n) => {
    x = (x * 1103515245 + 12345) % 2147483648;
    return Math.floor((x / 2147483648) * n);
  };
  const ends = {};
  for (let game = 0; game < 60; game++) {
    const size = 2 + rnd(6);
    const coop = size < 3 || rnd(3) === 0;
    const t = table(['Ana', 'Bia', 'Caio', 'Duda', 'Edu', 'Fe', 'Gil'].slice(0, size), `g${game}`);
    if (coop) t.act('ana', 'mode', { mode: 'coop' });
    t.act('ana', 'start');
    for (let guard = 0; t.st.phase !== 'end'; guard++) {
      assert.ok(guard < 200, 'a partida não acaba');
      const { st } = t;
      for (const id of t.ids) {
        const v = t.view(id);
        const sees = v.islands.filter((i) => i.kind).length;
        assert.equal(sees, v.captain ? 25 : st.open.filter(Boolean).length);
      }
      if (st.phase === 'mark') t.act(t.cap(), 'mark', { i: st.mark.skip && rnd(2) ? null : t.island(st.mark.side) });
      else if (!coop && rnd(15) === 0) t.act(t.cap(K.other(st.turn)), 'invalid');
      else {
        const shut = st.open.map((o, i) => (o ? -1 : i)).filter((i) => i >= 0);
        for (let k = 1 + rnd(4); k > 0; k--) {
          const i = shut[rnd(shut.length)];
          t.act(t.digger(), 'aim', { i, on: !t.st.aims.includes(i) || rnd(2) > 0 });
        }
        const { aims } = t.st;
        if (!aims.length) continue;
        const left = { ...t.view('ana').left };
        t.act(t.digger(), 'dig', { list: aims });
        // na tela, o placar desce uma ilha por vez, do que era até o que ficou
        const full = t.view('ana');
        assert.deepEqual(K.unveil(full, 0).left, left);
        assert.deepEqual(K.unveil(full, t.st.news.opened).left, full.left);
      }
    }
    const { why, winner } = t.st.result;
    ends[why] = (ends[why] || 0) + 1;
    assert.ok(winner);
    if (why !== 'kraken') assert.equal(t.view('ana').left[winner], 0);
  }
  assert.ok(ends.kraken > 0 && Object.keys(ends).length >= 3, JSON.stringify(ends));
});
