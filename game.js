// Kraken — regras para a biblioteca de salas (vendor/salas.js).
//
// 25 ilhas na mesa, cada uma com uma palavra. Só os capitães veem o mapa: quais ilhas guardam
// tesouro do Barba Ruiva, quais do Barba Azul, quais são desertas e onde dorme o Kraken. Na sua
// vez, o capitão fala uma palavra e um número, e a tripulação marca todas as ilhas que acha que são.
// Elas abrem uma por uma, na ordem em que foram marcadas; errar uma não fecha as outras. Quem achar
// todos os seus tesouros primeiro vence; quem cavar na ilha do Kraken perde na hora.
//
// O jogo é para gente sentada na mesma mesa: a dica é falada, e o app não pede a palavra nem o
// número. Contar até o número da dica é com a mesa; o app só sabe o que cada ilha guarda.
//
// A partida é um log de eventos que todo celular aplica igual. O mapa fica no estado de todos, mas
// cada tela só mostra o que a pessoa pode ver (viewFor). Toda ação leva `step`: toque de uma fase
// que já passou é recusado, então duas pessoas confirmando juntas não cavam duas vezes.
(function (root) {
  'use strict';

  const TEAMS = ['A', 'B']; // A = Barba Ruiva, B = Barba Azul
  const DESERT = 'N';
  const KRAKEN = 'K';
  const SIZE = 25;
  const FIRST = 9; // tesouros de quem começa
  const SECOND = 8;
  const MIN_TIMES = 3;
  const MIN_COOP = 2;
  const MAX_PLAYERS = 20;
  const SAND_MS = 60000;
  /** Fases de partida em andamento: a vez de uma tripulação e o capitão abrindo uma ilha. */
  const LIVE = ['dig', 'mark'];
  const RULES = 3; // suba quando os mesmos eventos passarem a dar outro resultado

  class GameError extends Error {}
  const fail = (msg) => {
    throw new GameError(msg);
  };
  const other = (t) => (t === 'A' ? 'B' : 'A');
  /** Sem acento, sem espaço, minúscula: para comparar palavras. */
  const norm = (s) =>
    String(s ?? '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]/g, '');

  const isHere = (roster, id) => {
    const p = roster.get(id);
    return !!p && !p.left && !p.away;
  };
  const captainOf = (st, id) => TEAMS.find((t) => st.captains[t] === id) || null;
  const leftOf = (st, t) => st.open.filter((o, i) => !o && st.key[i] === t).length;

  /**
   * Quem cava para a tripulação `t`: quem está presente e não viu o mapa nesta partida. Se ela só
   * tem o capitão (três pessoas na mesa), quem cava é a outra, jogando pelas duas.
   */
  function diggers(st, roster, t) {
    const crew = (team) => roster.present().map((p) => p.id).filter((id) => st.teams[id] === team && !st.saw.includes(id));
    const own = crew(t);
    return own.length || st.mode === 'coop' ? own : crew(other(t));
  }

  const captainHere = (st, roster) => isHere(roster, st.captains[st.turn]);

  /** O capitão da vez sumiu: `id` pode assumir o mapa? Só se ainda sobrar alguém para cavar. */
  function canTakeHelm(st, roster, id) {
    if (!LIVE.includes(st.phase)) return false;
    if (captainHere(st, roster) || !isHere(roster, id) || captainOf(st, id)) return false;
    const mates = roster.present().some((p) => st.teams[p.id] === st.turn);
    if (mates && st.teams[id] !== st.turn) return false;
    return roster.present().some((p) => p.id !== id && !st.saw.includes(p.id));
  }

  /** O capitão que podia abrir uma ilha foi embora: qualquer pessoa segue a partida sem abrir. */
  const canSkipMark = (st, roster) => st.phase === 'mark' && st.mark.skip && !captainHere(st, roster);

  /** Sem ninguém para cavar, ou sem capitão e sem quem assuma: só anda se alguém voltar ou chegar. */
  function isStuck(st, roster) {
    if (st.phase === 'dig' && !diggers(st, roster, st.turn).length) return true;
    return LIVE.includes(st.phase) && !captainHere(st, roster) && !roster.present().some((p) => canTakeHelm(st, roster, p.id));
  }

  /** Muda junto com os temas e as palavras: um celular com outra lista sortearia outras ilhas. */
  function decksPrint(temas) {
    let h = 0;
    for (const c of JSON.stringify(temas.map((t) => [t.id, t.palavras]))) h = (h * 31 + c.charCodeAt(0)) >>> 0;
    return h % 100000;
  }

  function definition(temas) {
    const byId = new Map(temas.map((t) => [t.id, t]));

    function next(st, phase) {
      st.phase = phase;
      st.step += 1;
      st.aims = [];
      st.sand = null;
    }

    /** Quem entra vai para a tripulação com menos gente. */
    function seat(st, ctx, id) {
      if (st.mode === 'coop') st.teams[id] = 'A';
      if (st.teams[id]) return;
      const size = (t) => ctx.roster.active().filter((p) => p.id !== id && st.teams[p.id] === t).length;
      st.teams[id] = size('A') <= size('B') ? 'A' : 'B';
    }

    /**
     * Quem chega empata com quem foi capitão menos vezes na tripulação, e quem volta fica no máximo uma vez atrás: com
     * zero, ficaria com o mapa partida sim, partida não. Quem está ausente parou de contar, e só serve de medida se não
     * tem mais ninguém.
     */
    function catchUp(st, ctx, id, isNew) {
      const crew = ctx.roster.active().filter((p) => p.id !== id && st.teams[p.id] === st.teams[id]);
      if (!crew.length) return;
      const here = crew.filter((p) => !p.away);
      const least = Math.min(...(here.length ? here : crew).map((p) => st.turns[p.id] || 0));
      st.turns[id] = Math.max(st.turns[id] || 0, isNew ? least : least - 1);
    }

    /** Capitães da próxima partida: quem se ofereceu fica; senão, quem foi menos vezes. */
    function pickNext(st, people) {
      for (const t of TEAMS) {
        const crew = people.map((p) => p.id).filter((id) => st.teams[id] === t);
        if (crew.includes(st.next[t])) continue;
        const others = crew.filter((id) => id !== st.captains[t]);
        const pool = others.length ? others : crew;
        st.next[t] = pool.reduce((best, id) => (best === null || (st.turns[id] || 0) < (st.turns[best] || 0) ? id : best), null);
      }
    }

    /** 25 palavras dos temas escolhidos, deixando por último as que já saíram nesta sala. */
    function drawWords(st, ctx) {
      const seen = new Set();
      const pool = [];
      for (const id of st.decks) {
        for (const w of byId.get(id).palavras) {
          if (seen.has(norm(w))) continue; // a mesma palavra em dois temas
          seen.add(norm(w));
          pool.push(w);
        }
      }
      const mixed = ctx.shuffle(pool);
      const fresh = mixed.filter((w) => !st.recent.includes(w));
      const old = mixed.filter((w) => st.recent.includes(w)).sort((a, b) => st.recent.indexOf(a) - st.recent.indexOf(b));
      const words = ctx.shuffle([...fresh, ...old].slice(0, SIZE));
      st.recent = [...st.recent.filter((w) => !words.includes(w)), ...words];
      return words;
    }

    function deal(st, ctx) {
      for (const id of Object.keys(st.teams)) if (ctx.roster.get(id).left) delete st.teams[id];
      pickNext(st, ctx.roster.present());
      if (st.mode === 'coop') st.starts = 'A';
      else {
        // a primeira partida é no sorteio; depois as tripulações revezam quem começa
        st.opener = st.opener ? other(st.opener) : TEAMS[ctx.randomInt(2)];
        st.starts = st.opener;
      }
      const kinds = [
        ...Array(FIRST).fill(st.starts),
        ...Array(SECOND).fill(other(st.starts)),
        ...Array(SIZE - FIRST - SECOND - 1).fill(DESERT),
        KRAKEN,
      ];
      st.words = drawWords(st, ctx);
      st.key = ctx.shuffle(kinds).join('');
      st.open = Array(SIZE).fill(false);
      st.captains = { A: st.next.A, B: st.mode === 'coop' ? null : st.next.B };
      st.saw = TEAMS.map((t) => st.captains[t]).filter(Boolean);
      for (const id of st.saw) st.turns[id] = (st.turns[id] || 0) + 1;
      Object.assign(st, { turn: st.starts, mark: null, news: null, result: null });
      st.games += 1;
      next(st, 'dig');
    }

    function finish(st, ctx, winner, why) {
      st.result = { winner, why, team: st.turn };
      if (winner && st.mode === 'times') st.wins[winner] += 1;
      st.next = { A: null, B: null };
      pickNext(st, ctx.roster.active());
      next(st, 'end');
    }

    function endTurn(st) {
      if (st.mode === 'coop') {
        // o rival não está na mesa: a cada vez, o capitão entrega uma ilha para ele
        st.mark = { side: 'B', skip: false };
        return next(st, 'mark');
      }
      st.turn = other(st.turn);
      next(st, 'dig');
    }

    /** Índice de uma ilha ainda fechada. */
    function closed(st, i) {
      if (!Number.isInteger(i) || i < 0 || i >= SIZE) fail('Ilha inválida.');
      if (st.open[i]) fail('Essa ilha já foi aberta.');
      return i;
    }

    return {
      id: 'kraken',
      version: RULES * 100000 + decksPrint(temas),
      maxPlayers: MAX_PLAYERS,

      setup() {
        return {
          phase: 'lobby',
          step: 0,
          mode: 'times',
          decks: [temas[0].id],
          teams: {}, // pessoa -> tripulação
          next: { A: null, B: null }, // capitães da próxima partida
          captains: { A: null, B: null }, // capitães desta
          turns: {}, // pessoa -> quantas vezes já foi capitã
          games: 0,
          wins: { A: 0, B: 0 },
          opener: null,
          starts: null,
          words: [],
          key: '',
          open: [],
          saw: [], // quem viu o mapa nesta partida
          turn: null,
          aims: [], // ilhas que a tripulação da vez marcou, na ordem
          mark: null, // { side, skip }: o capitão da vez abre uma ilha de `side`
          sand: null, // ampulheta virada nesta fase
          news: null, // a última coisa que aconteceu, para contar a todo mundo
          result: null,
          recent: [],
        };
      },

      apply(st, ev, ctx) {
        const pid = ev.by;
        const d = ev.data || {};
        const { roster } = ctx;
        const idle = st.phase === 'lobby' || st.phase === 'end';
        switch (ev.type) {
          case '$create':
          case '$join':
          case '$back':
            seat(st, ctx, pid);
            catchUp(st, ctx, pid, ev.type === '$join');
            if (idle) pickNext(st, roster.active());
            return;
          case '$rename':
          case '$away':
            return;
          case '$leave':
            if (idle) {
              delete st.teams[d.player];
              pickNext(st, roster.active());
            }
            return;
        }

        if (d.step !== st.step) fail('Essa fase já passou.');
        const onlyHost = () => {
          if (roster.host()?.id !== pid) fail('Só quem organiza a sala faz isso.');
        };
        const inLobby = () => {
          if (st.phase !== 'lobby') fail('Só antes da partida.');
        };
        const digger = () => {
          if (st.phase !== 'dig') fail('Agora não.');
          if (diggers(st, roster, st.turn).includes(pid)) return;
          fail(st.saw.includes(pid) ? 'Quem viu o mapa não cava.' : 'Agora quem cava é a outra tripulação.');
        };

        switch (ev.type) {
          case 'mode': {
            onlyHost();
            inLobby();
            if (d.mode !== 'times' && d.mode !== 'coop') fail('Modo inválido.');
            if (d.mode === st.mode) return;
            st.mode = d.mode;
            st.teams = {};
            for (const p of roster.active()) seat(st, ctx, p.id);
            pickNext(st, roster.active());
            return;
          }
          case 'decks': {
            onlyHost();
            inLobby();
            const ids = Array.isArray(d.decks) ? temas.map((t) => t.id).filter((id) => d.decks.includes(id)) : [];
            if (!ids.length) fail('Escolha pelo menos um tema.');
            st.decks = ids;
            return;
          }
          case 'team': {
            inLobby();
            if (st.mode !== 'times' || !TEAMS.includes(d.team)) fail('Tripulação inválida.');
            st.teams[pid] = d.team;
            pickNext(st, roster.active());
            return;
          }
          case 'captain': {
            inLobby();
            st.next[st.teams[pid]] = pid;
            return;
          }
          case 'shuffleTeams': {
            onlyHost();
            inLobby();
            if (st.mode !== 'times') fail('Todo mundo está no mesmo navio.');
            const people = ctx.shuffle(roster.present().map((p) => p.id));
            people.forEach((id, i) => (st.teams[id] = i % 2 ? 'B' : 'A'));
            st.next = { A: null, B: null };
            pickNext(st, roster.active());
            return;
          }
          case 'start': {
            onlyHost();
            if (!idle) fail('A partida já começou.');
            const here = roster.present();
            for (const p of here) seat(st, ctx, p.id);
            if (st.mode === 'coop') {
              if (here.length < MIN_COOP) fail(`Precisa de pelo menos ${MIN_COOP} pessoas.`);
            } else {
              if (here.length < MIN_TIMES) fail(`Com dois times, precisa de pelo menos ${MIN_TIMES} pessoas.`);
              if (TEAMS.some((t) => !here.some((p) => st.teams[p.id] === t))) fail('Cada tripulação precisa de pelo menos uma pessoa.');
            }
            return deal(st, ctx);
          }
          case 'aim': {
            // a marca é da tripulação: vale para todos, e qualquer um que cava põe ou tira
            digger();
            const i = closed(st, d.i);
            const at = st.aims.indexOf(i);
            if (d.on && at < 0) st.aims.push(i);
            if (!d.on && at >= 0) st.aims.splice(at, 1);
            return;
          }
          case 'dig': {
            // vale a lista que estava na tela de quem confirmou
            digger();
            if (!Array.isArray(d.list) || !d.list.length) fail('Marquem pelo menos uma ilha.');
            if (new Set(d.list).size !== d.list.length) fail('Ilha repetida.');
            d.list.forEach((i) => closed(st, i));
            const { turn } = st;
            // `opened` fica menor que a lista quando a partida acaba no meio dela
            st.news = { how: 'dig', id: ev.id, by: pid, team: turn, list: [...d.list], opened: 0 };
            for (const i of d.list) {
              st.open[i] = true;
              st.news.opened += 1;
              if (st.key[i] === KRAKEN) return finish(st, ctx, other(turn), 'kraken');
              const winner = TEAMS.find((t) => !leftOf(st, t));
              if (winner) return finish(st, ctx, winner, winner === turn ? 'tesouros' : st.mode === 'coop' ? 'rival' : 'presente');
            }
            return endTurn(st);
          }
          case 'invalid': {
            // quem julga a dica é o capitão rival; a vez passa e ele pode abrir uma ilha sua
            if (st.phase !== 'dig' || st.mode !== 'times') fail('Agora não.');
            if (captainOf(st, pid) !== other(st.turn)) fail('Quem julga a dica é o capitão da outra tripulação.');
            st.news = { how: 'invalid', by: pid, team: st.turn };
            endTurn(st);
            st.mark = { side: st.turn, skip: true };
            st.phase = 'mark';
            return;
          }
          case 'mark': {
            if (st.phase !== 'mark') fail('Agora não.');
            if (captainOf(st, pid) !== st.turn && !(d.i === null && canSkipMark(st, roster))) fail('Quem escolhe é o capitão.');
            const { side, skip } = st.mark;
            if (d.i === null) {
              if (!skip) fail('Escolha uma ilha do rival.');
              st.news = { how: 'skip', by: pid, team: side };
            } else {
              const i = closed(st, d.i);
              if (st.key[i] !== side) fail('Escolha uma ilha com esse tesouro.');
              st.open[i] = true;
              st.news = { how: 'mark', i, by: pid, team: side };
              if (!leftOf(st, side)) return finish(st, ctx, side, st.mode === 'coop' ? 'rival' : 'multa');
            }
            st.mark = null;
            return next(st, 'dig');
          }
          case 'sand': {
            if (!LIVE.includes(st.phase)) fail('Agora não.');
            st.sand = { id: ev.id, ts: ev.ts, by: pid };
            return;
          }
          case 'helm': {
            if (!canTakeHelm(st, roster, pid)) fail('Agora não dá para assumir o mapa.');
            st.teams[pid] = st.turn;
            st.captains[st.turn] = pid;
            st.turns[pid] = (st.turns[pid] || 0) + 1;
            if (!st.saw.includes(pid)) st.saw.push(pid);
            return;
          }
          case 'finish': {
            onlyHost();
            if (!LIVE.includes(st.phase)) fail('Agora não.');
            return finish(st, ctx, null, 'encerrada');
          }
          case 'lobby': {
            onlyHost();
            if (st.phase !== 'end') fail('Agora não.');
            for (const p of roster.active()) seat(st, ctx, p.id);
            st.news = null;
            return next(st, 'lobby');
          }
          default:
            fail('Ação desconhecida.');
        }
      },
    };
  }

  /** A tripulação inteira vence ou perde. No mesmo navio, a mesa vence do rival de mentira, ou perde para ele. */
  function results(st) {
    if (st.phase !== 'end' || !st.result || !st.result.winner) return null;
    return { by: Object.fromEntries(Object.keys(st.teams).map((id) => [id, st.teams[id] === st.result.winner ? 'won' : 'lost'])) };
  }

  /** O que cada celular mostra: o mapa só para os capitães (e para todos no fim da partida). */
  function viewFor(st, me, roster, isOnline) {
    const host = roster.host();
    const live = LIVE.includes(st.phase);
    const captain = live ? captainOf(st, me) : null;
    const showMap = !!captain || st.phase === 'end';
    const digging = st.phase === 'dig' ? diggers(st, roster, st.turn) : [];
    const canDig = digging.includes(me);
    const person = (id) => {
      const p = roster.get(id);
      return { id, name: p ? p.name : 'Alguém', left: !p || !!p.left, away: !!(p && p.away), online: !!(p && !p.left && isOnline(id)) };
    };
    return {
      me,
      hostId: host ? host.id : null,
      phase: st.phase,
      step: st.step,
      mode: st.mode,
      decks: [...st.decks],
      games: st.games,
      wins: { ...st.wins },
      starts: st.starts,
      turn: st.turn,
      players: roster.active().map((p) => ({
        ...person(p.id),
        team: st.teams[p.id] || null,
        captain: live && !!captainOf(st, p.id),
        next: st.next[st.teams[p.id]] === p.id,
      })),
      people: Object.fromEntries(roster.list.map((p) => [p.id, p.name])), // inclui quem já saiu (histórico)
      team: st.teams[me] || null,
      captain,
      sawMap: live && st.saw.includes(me),
      islands: st.words.map((word, i) => ({
        i,
        word,
        open: st.open[i],
        kind: showMap || st.open[i] ? st.key[i] : null,
        order: st.aims.indexOf(i) + 1, // 1, 2, 3… na ordem em que vão abrir; 0 = sem marca
      })),
      left: { A: leftOf(st, 'A'), B: leftOf(st, 'B') },
      aims: [...st.aims],
      canDig,
      forOther: canDig && st.teams[me] !== st.turn,
      nobodyDigs: st.phase === 'dig' && !digging.length,
      speak: st.phase === 'dig' && captain === st.turn && !st.aims.length, // é a minha vez de falar a dica
      canInvalid: st.phase === 'dig' && st.mode === 'times' && captain === other(st.turn),
      mark: st.phase === 'mark' ? { ...st.mark, mine: captain === st.turn } : null,
      captains: { ...st.captains },
      next: { ...st.next },
      chief: live ? person(st.captains[st.turn]) : null, // o capitão da vez
      canHelm: canTakeHelm(st, roster, me),
      canSkip: captain !== st.turn && canSkipMark(st, roster),
      stuck: isStuck(st, roster),
      sand: st.sand,
      news: st.news,
      result: st.result,
    };
  }

  /**
   * A tela enquanto as ilhas da última cavada abrem uma por uma: `v` é a visão de agora, já com o
   * resultado, e `shown` diz quantas já apareceram. As outras, o placar delas, de quem é a vez e
   * quem venceu ficam escondidos, e ninguém pode agir.
   */
  function unveil(v, shown) {
    const { team, list, opened } = v.news;
    const captain = TEAMS.find((t) => v.captains[t] === v.me) || null;
    const covered = list.slice(shown, opened);
    const left = { ...v.left };
    for (const i of covered) if (v.islands[i].kind in left) left[v.islands[i].kind] += 1;
    return {
      ...v,
      phase: 'dig',
      turn: team,
      opening: shown,
      captain,
      players: v.players.map((p) => ({ ...p, captain: TEAMS.some((t) => v.captains[t] === p.id) })),
      left,
      islands: v.islands.map((x) => {
        const open = x.open && !covered.includes(x.i);
        return { ...x, open, kind: open || captain ? x.kind : null, order: list.indexOf(x.i) + 1 };
      }),
      aims: [],
      mark: null,
      result: null,
      canDig: false, speak: false, canInvalid: false, canHelm: false, canSkip: false, nobodyDigs: false, stuck: false,
    };
  }

  const api = {
    definition, viewFor, results, unveil, GameError, other, norm,
    TEAMS, DESERT, KRAKEN, SIZE, FIRST, SECOND, MIN_TIMES, MIN_COOP, MAX_PLAYERS, SAND_MS, LIVE,
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Kraken = api;
})(typeof window !== 'undefined' ? window : globalThis);
