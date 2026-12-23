// Kraken: regras pelo log de eventos da biblioteca de salas (sem rede).
const test = require('node:test');
const assert = require('node:assert');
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
    island(kind) {
      const k = kind === 'mine' ? t.st.turn : kind === 'theirs' ? K.other(t.st.turn) : kind;
      return t.st.key.split('').findIndex((x, i) => x === k && !t.st.open[i]);
    },
    dig: (kind) => t.act(t.digger(), 'dig', { i: t.island(kind) }),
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
  assert.throws(() => t.act(t.cap(), 'dig', { i: 0 }), /Quem viu o mapa/);
  const outsider = t.ids.find((id) => t.st.teams[id] !== t.st.turn && !t.st.saw.includes(id));
  assert.throws(() => t.act(outsider, 'dig', { i: 0 }), /outra tripulação/);
  t.dig('mine');
  assert.equal(t.view(t.cap()).speak, false, 'a dica já foi');
});

test('achando tesouro, a tripulação continua: quem conta até o número da dica é a mesa', () => {
  const t = four();
  const first = t.st.turn;
  for (let k = 0; k < 8; k++) {
    t.dig('mine');
    assert.equal(t.st.turn, first);
    assert.equal(t.st.digs, k + 1);
  }
  assert.equal(t.st.phase, 'dig');
  t.dig('mine');
  assert.deepEqual(t.st.result, { winner: first, why: 'tesouros', team: first });
});

test('parar só depois de cavar uma', () => {
  const t = four();
  const first = t.st.turn;
  assert.equal(t.view(t.digger()).canStop, false);
  assert.throws(() => t.act(t.digger(), 'stop'), /pelo menos uma/);
  t.dig('mine');
  t.act(t.digger(), 'stop');
  assert.equal(t.st.turn, K.other(first));
  assert.equal(t.st.news.end, 'parou');
});

test('ilha deserta passa a vez; tesouro do rival passa a vez e conta para ele', () => {
  const t = four();
  const first = t.st.turn;
  t.dig('N');
  assert.equal(t.st.turn, K.other(first));
  assert.equal(t.st.news.end, 'deserta');
  assert.equal(t.st.digs, 0);
  const before = t.view('ana').left[first];
  t.dig('theirs');
  assert.equal(t.view('ana').left[first], before - 1);
  assert.equal(t.st.turn, first);
  assert.equal(t.st.news.end, 'rival');
});

test('Kraken: quem cavou perde na hora e o mapa aparece para todos', () => {
  const t = four();
  const first = t.st.turn;
  t.dig('K');
  assert.equal(t.st.phase, 'end');
  assert.deepEqual(t.st.result, { winner: K.other(first), why: 'kraken', team: first });
  assert.equal(t.st.wins[K.other(first)], 1);
  assert.ok(t.view('caio').islands.every((x) => x.kind));
});

test('o último tesouro vale mesmo quando é o rival que cava', () => {
  const t = four();
  const first = t.st.turn;
  for (let k = 0; k < 8; k++) t.dig('mine');
  t.act(t.digger(), 'stop');
  t.dig('theirs');
  assert.deepEqual(t.st.result, { winner: first, why: 'presente', team: K.other(first) });
});

test('duas pessoas confirmando juntas não cavam duas ilhas', () => {
  const t = four();
  const { step } = t.st;
  const a = t.island('mine');
  t.act(t.digger(), 'dig', { i: a, step });
  const b = t.island('mine');
  assert.throws(() => t.act(t.digger(), 'dig', { i: b, step }), /já passou/);
  assert.throws(() => t.act(t.digger(), 'dig', { i: a }), /já foi aberta/);
  assert.equal(t.st.digs, 1);
});

test('apontar: aparece para todos, some ao cavar, e só vale para quem cava', () => {
  const t = table(['Ana', 'Bia', 'Caio', 'Duda', 'Edu', 'Fe']);
  t.act('ana', 'start');
  const crew = t.ids.filter((id) => t.view(id).canDig);
  assert.equal(crew.length, 2);
  const i = t.island('mine');
  t.act(crew[0], 'aim', { i });
  t.act(crew[1], 'aim', { i });
  assert.deepEqual(t.view('ana').islands[i].aims, crew);
  t.act(crew[1], 'aim', { i: null });
  assert.deepEqual(t.view('ana').islands[i].aims, [crew[0]]);
  assert.throws(() => t.act(t.cap(), 'aim', { i }), /Quem viu o mapa/);
  t.act(crew[1], 'dig', { i });
  assert.ok(t.view('ana').islands.every((x) => !x.aims.length));
});

test('dica inválida: a vez passa e o capitão rival abre uma ilha sua (ou não)', () => {
  const t = four();
  const first = t.st.turn;
  const rival = K.other(first);
  assert.throws(() => t.act(t.cap(), 'invalid'), /outra tripulação/);
  assert.throws(() => t.act(t.digger(), 'invalid'), /outra tripulação/);
  t.act(t.cap(rival), 'invalid');
  assert.equal(t.st.phase, 'mark');
  assert.equal(t.st.turn, rival);
  assert.equal(t.st.news.end, 'invalida');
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
    t.act('caio', 'stop');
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
  t.dig('mine');
  t.act('bia', 'stop');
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
  while (t.st.phase === 'dig') t.dig('mine');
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

test('ampulheta: qualquer um vira, e some quando a fase anda', () => {
  const t = four();
  t.act('duda', 'sand');
  assert.equal(t.st.sand.by, 'duda');
  const { step } = t.st;
  t.act('caio', 'sand');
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
      else if (st.digs && rnd(3) === 0) t.act(t.digger(), 'stop');
      else if (!coop && rnd(15) === 0) t.act(t.cap(K.other(st.turn)), 'invalid');
      else {
        const shut = st.open.map((o, i) => (o ? -1 : i)).filter((i) => i >= 0);
        t.act(t.digger(), 'dig', { i: shut[rnd(shut.length)] });
      }
    }
    const { why, winner } = t.st.result;
    ends[why] = (ends[why] || 0) + 1;
    assert.ok(winner);
    if (why !== 'kraken') assert.equal(t.view('ana').left[winner], 0);
  }
  assert.ok(ends.kraken > 0 && Object.keys(ends).length >= 3, JSON.stringify(ends));
});
