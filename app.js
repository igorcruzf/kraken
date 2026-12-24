// Kraken — cada um no seu celular. A sala é compartilhada (vendor/salas.js); cada tela mostra as
// mesmas 25 ilhas, mas o mapa do tesouro só aparece para os dois capitães.
(() => {
  'use strict';

  const K = Kraken;
  const TEMAS = KRAKEN_TEMAS;
  const { bicho, retrato, icone, costas, terra } = Desenho;
  const $app = document.getElementById('app');
  const $toast = document.getElementById('toast');
  const params = new URLSearchParams(location.search);
  const TEAM = { A: { name: 'Barba Ruiva', cls: 'ta' }, B: { name: 'Barba Azul', cls: 'tb' } };
  const KIND = { A: 'tesouro do Barba Ruiva', B: 'tesouro do Barba Azul', N: 'ilha deserta', K: 'o Kraken' };
  const OPEN_FIRST = 900; // de confirmar até a primeira ilha abrir
  const OPEN_EACH = 1400; // entre uma ilha e a outra
  const SETTLE_MS = 700; // depois de mudar de fase, os botões da partida esperam este tempo
  const TWICE_MS = 450; // até aqui, outro toque na mesma ilha é o resto de um toque duplo (o mesmo tempo da "Mesa")
  // Estes não esperam: não mexem na partida, ou são sempre seguros.
  const ANYTIME = ['mode', 'share', 'leave', 'cancelSearch', 'reload', 'resume', 'claim', 'claimCancel', 'mapHide', 'isle'];

  const S = {
    room: null, // sala aberta (salas.js)
    state: null, // visão deste jogador
    joining: null, // { name } enquanto procura a sala para entrar
    claim: null, // jogador com o mesmo nome: "é você?"
    drafts: { name: localStorage.getItem('kraken:nome') || '', code: (params.get('sala') || '').toUpperCase().slice(0, 4) },
    homeMode: params.get('sala') ? 'join' : 'create',
    homeError: '',
    screenKey: '',
    map: { game: 0, on: false }, // o capitão abriu o mapa nesta partida?
    pick: { step: -1, i: null }, // ilha que o capitão escolheu para abrir, neste celular
    dig: { id: null, key: '', at: 0 }, // a última cavada, e quando este celular começou a abrir as ilhas dela
    busyUntil: 0, // a tela acabou de mudar: o botão embaixo do dedo já é outro
    tapping: false, // a mudança de marca que está chegando é deste celular
    aims: [], // marcas que estavam na tela, para saber quando alguém mexe nelas
    aimsUntil: 0, // outra pessoa acabou de mexer: "Cavar" espera a gente conferir
    fresh: {}, // ilha → até quando um toque nela não desfaz a marca que acabou de mudar
    sand: null, // { id, at }: quando este celular viu a ampulheta virar
    seen: null, // última ilha aberta que já apareceu com animação
    onScreen: null, // a visão desenhada: enquanto as ilhas abrem, não diz o que ainda vem
  };

  // ---------- util ----------

  const h = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;
  const list = (names) => (names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')} e ${names[names.length - 1]}`);

  let toastTimer;
  const phaseKey = () => (S.state ? S.state.step : null);
  // Confirmação dentro da página: o confirm() nativo é bloqueado em alguns navegadores embutidos
  // (link aberto dentro de outro app) e a pergunta some sem a pessoa conseguir responder.
  // A resposta só vale para o momento da pergunta: se a partida andou com a caixa aberta, ela fecha.
  // anyPhase: perguntas que não dependem da fase (sair, encerrar).
  function ask(message, okLabel = 'Sim', { anyPhase = false } = {}) {
    const at = phaseKey();
    return new Promise((resolve) => {
      const d = document.createElement('dialog');
      if (typeof d.showModal !== 'function') return resolve(confirm(message)); // navegador sem <dialog>
      d.className = 'ask-dialog';
      if (!anyPhase) d.dataset.at = String(at);
      d.innerHTML = '<p class="ask-msg"></p><div class="ask-actions"><button class="btn btn-line" type="button" value="no">Voltar</button><button class="btn btn-go" type="button" value="yes"></button></div>';
      d.querySelector('.ask-msg').textContent = message;
      d.querySelector('[value=yes]').textContent = okLabel;
      d.addEventListener('click', (e) => {
        const b = e.target.closest('button');
        if (b) return d.close(b.value);
        const r = d.getBoundingClientRect();
        const inside = e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom;
        if (!inside) d.close('no'); // tocou fora da caixa
      });
      d.addEventListener('close', () => {
        d.remove();
        const yes = d.returnValue === 'yes';
        const moved = !anyPhase && phaseKey() !== at;
        if (yes && moved) toast('A partida andou enquanto você decidia. Confira e tente de novo.');
        resolve(yes && !moved);
      });
      document.body.append(d);
      d.showModal();
      d.querySelector('[value=no]').focus(); // Enter sem querer não confirma nada
    });
  }

  function toast(msg) {
    $toast.textContent = msg;
    $toast.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => $toast.classList.remove('show'), 2800);
  }

  const buzz = (pattern) => navigator.vibrate && navigator.vibrate(pattern);
  const basePath = location.pathname.replace(/index\.html$/, '');
  const trocaBtn = (cls) => (window.Mesa ? Mesa.botao(cls) : ''); // "Trocar de jogo"
  const inviteUrl = (code) => `${location.origin}${basePath}?sala=${code}`;

  /** Toda ação diz de qual passo ela é: as regras recusam toque de uma fase que já passou. */
  function act(type, data, { quiet = false } = {}) {
    if (!S.room) return false;
    try {
      S.room.act(type, { step: S.state ? S.state.step : 0, ...data });
      return true;
    } catch (e) {
      if (!quiet) toast(e.message);
      return false;
    }
  }

  // ---------- sala ----------
  // A partida vive em todos os celulares (biblioteca salas.js, em vendor/): ninguém precisa ficar
  // com a página aberta, quem fecha a aba volta como o mesmo jogador, e quem some vira ausente
  // para o jogo não ficar esperando.

  const GAME = K.definition(TEMAS);
  const RESUME_MS = 12 * 60 * 60 * 1000;

  function roomOptions() {
    // Para testar com um retransmissor local: ?brokers=ws://localhost:3901/mqtt (só em localhost).
    // ?away=5 encurta o tempo até alguém virar ausente (segundos), também só para testes locais.
    if (!/^(localhost|127\.0\.0\.1)$/.test(location.hostname)) return {};
    const opts = {};
    if (params.get('brokers')) opts.brokers = params.get('brokers').split(',');
    if (params.get('away')) opts.awayAfterMs = Number(params.get('away')) * 1000;
    return opts;
  }

  /** Na aba "Mesa": a tripulação de cada um e, para quem organiza, encerrar a partida. */
  function crewNote(id) {
    const st = S.onScreen;
    const p = st && st.players.find((x) => x.id === id);
    return p ? [st.mode === 'times' && p.team ? TEAM[p.team].name : '', p.captain ? 'capitão' : ''].filter(Boolean).join(', ') : '';
  }
  function tableOptions() {
    const st = S.onScreen;
    return st && isHost(st) && live(st) ? [{ texto: 'Encerrar a partida', faz: endMatch }] : [];
  }

  async function endMatch() {
    if (await ask('Encerrar a partida agora? O mapa aparece para todo mundo.', 'Encerrar', { anyPhase: true })) act('finish');
  }

  function openRoom(code, joining) {
    closeRoom();
    const room = new Salas.Room(GAME, code, roomOptions());
    S.room = room;
    S.joining = joining || null;
    room.subscribe(onRoomChange);
    if (window.Mesa) Mesa.conecta(GAME.id, room, { convite: inviteUrl(room.code), nota: crewNote, opcoes: tableOptions });
    room.start().catch((e) => {
      if (S.room === room) goHome('', e.message);
    });
    const keep = ['brokers', 'away'].filter((k) => params.get(k)).map((k) => `&${k}=${encodeURIComponent(params.get(k))}`).join('');
    history.replaceState(null, '', `${basePath}?sala=${room.code}${keep}`);
    onRoomChange();
    return room;
  }

  function closeRoom() {
    if (window.Mesa) Mesa.desconecta();
    if (S.room) S.room.close();
    clearTimeout(openTimer);
    Object.assign(S, { room: null, state: null, joining: null, claim: null, map: { game: 0, on: false }, pick: { step: -1, i: null }, dig: { id: null, key: '', at: 0 }, sand: null, seen: null });
  }

  function goHome(code, error) {
    closeRoom();
    S.homeMode = code ? 'join' : 'create';
    S.drafts.code = code || '';
    S.homeError = error || '';
    history.replaceState(null, '', basePath);
    render();
  }

  function onRoomChange() {
    const room = S.room;
    if (!room || S.creating) return;
    const cur = room.current;
    if (!cur.player && S.joining) {
      // Entrando pelo código: espera achar a sala.
      if (cur.found === 'found') {
        const { name } = S.joining;
        S.joining = null;
        try {
          room.join(name);
          return;
        } catch (e) {
          if (e.code === 'name_taken' && e.player) S.claim = e.player;
          else return goHome(room.code, e.message);
        }
      } else if (cur.found === 'missing') {
        return goHome(room.code, 'Sala não encontrada. Confira o código.');
      }
    } else if (!cur.player && cur.removed) {
      return goHome('', cur.removed === 'kicked' ? 'A mesa votou para tirar você desta sala.' : 'Você saiu desta sala em outro aparelho.');
    } else if (!cur.player && !S.claim && cur.found === 'found') {
      // Voltei para uma sala da qual saí (ou me tiraram): entra de novo pelo início.
      return goHome(room.code, room.playerId ? 'Você não está mais nessa sala. Entre de novo.' : '');
    } else if (!cur.player && !S.claim && cur.found === 'missing') {
      return goHome('', 'Essa sala não existe mais. Crie uma nova.');
    }
    S.state = cur.player && cur.state ? { ...K.viewFor(cur.state, cur.me, cur.roster, (id) => room.isOnline(id)), code: room.code } : null;
    render();
  }

  function createRoom(name, code = Salas.newCode()) {
    const room = openRoom(code);
    S.creating = true; // criar = dois eventos (sala + entrar); não reage ao primeiro sozinho
    try {
      room.create(name, {});
    } finally {
      S.creating = false;
    }
    onRoomChange();
  }

  /** Sala em que este celular jogou por último (para o botão "Voltar para a sala"). */
  function lastRoom() {
    const r = Salas.recentRooms(GAME.id)[0];
    return r && r.playerId && Date.now() - r.at < RESUME_MS ? r : null;
  }

  // ---------- helpers de jogo ----------

  const isHost = (st) => st.me === st.hostId;
  const live = (st) => K.LIVE.includes(st.phase);
  const nameOf = (st, id) => h(st.people[id] || 'Alguém');
  const wordOf = (st, i) => `<b>${h(st.islands[i].word)}</b>`;
  const crewName = (t) => `<span class="nome ${TEAM[t].cls}">${TEAM[t].name}</span>`;
  /** O mapa está à mostra neste celular? (no fim da partida, para todo mundo) */
  const mapOn = (st) => st.phase === 'end' || (!!st.captain && S.map.on && S.map.game === st.games);
  const deckNames = (st) => st.decks.map((id) => TEMAS.find((t) => t.id === id).nome);

  /** Ilha que o capitão escolheu para abrir (só neste celular, até ele confirmar). */
  function picked(st) {
    const i = S.pick.step === st.step ? S.pick.i : null;
    return i !== null && !st.islands[i].open ? i : null;
  }

  /** Marcar uma ilha: quem cava marca para a tripulação inteira; o capitão escolhe só na tela dele. */
  function pick(st, i) {
    if (Date.now() < (S.fresh[i] || 0)) return;
    if (st.canDig) {
      S.tapping = true; // "Cavar" só espera quando quem mexeu foi outra pessoa
      act('aim', { i, on: !st.islands[i].order });
      S.tapping = false;
      return;
    }
    S.pick = { step: st.step, i: picked(st) === i ? null : i };
    S.fresh[i] = Date.now() + TWICE_MS;
    render();
  }

  // Depois de cavar, as ilhas abrem uma por uma. As regras já sabem o resultado; cada celular conta
  // o tempo sozinho, de quando soube da cavada, e só então mostra a vez seguinte.
  let openTimer;
  const openingAt = (n) => S.dig.at + OPEN_FIRST + n * OPEN_EACH; // quando aparece a ilha n (0 = primeira)

  /** As ilhas que a última cavada abriu, na ordem. */
  const dugIn = (n) => (n && n.how === 'dig' ? n.list.slice(0, n.opened) : []);

  /** Quantas ilhas da última cavada já apareceram nesta tela, ou null se não há nada abrindo. */
  function opening(st) {
    const n = st.news;
    if (!n || n.how !== 'dig') return null;
    if (S.dig.id !== n.id) {
      // Dois cavaram juntos nas mesmas ilhas, e vale a cavada do outro: a abertura não recomeça.
      // Abriu a página com a cavada já feita: vai direto ao resultado.
      const key = `${st.step}:${n.list}`;
      S.dig = { id: n.id, key, at: S.dig.key === key ? S.dig.at : S.watching ? performance.now() : -Infinity };
    }
    const shown = Math.floor((performance.now() - openingAt(0)) / OPEN_EACH) + 1;
    return shown > n.opened ? null : Math.max(0, shown);
  }

  /** Quanto falta de areia (ms), ou null. Conta de quando este celular viu a ampulheta virar. */
  function sandLeft(st) {
    if (!st || !st.sand) return null;
    if (!S.sand || S.sand.id !== st.sand.id) {
      // abriu a página com ela já virada: vale a hora de quem virou
      S.sand = { id: st.sand.id, at: S.watching ? Date.now() : Math.min(Date.now(), st.sand.ts) };
    }
    return Math.max(0, K.SAND_MS - (Date.now() - S.sand.at));
  }
  const clock = (ms) => `${Math.floor(Math.ceil(ms / 1000) / 60)}:${String(Math.ceil(ms / 1000) % 60).padStart(2, '0')}`;

  function needsMe(st) {
    return st.speak || st.canDig || !!(st.mark && st.mark.mine);
  }

  // Largura das letras maiúsculas na fonte das ilhas (em "em"): a letra encolhe só o necessário
  // para a palavra mais comprida caber na ilha.
  const LETTER = { I: 0.2, J: 0.2, '-': 0.33, L: 0.35, F: 0.37, E: 0.38, T: 0.38, Z: 0.38, S: 0.39, P: 0.4, M: 0.55, W: 0.61 };
  const widthOf = (word) => [...word.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase()].reduce((sum, c) => sum + (LETTER[c] || 0.44), 0);

  /** Como foi a última cavada. */
  function dugText(st) {
    const { team } = st.news;
    const dug = dugIn(st.news);
    const good = dug.filter((i) => st.islands[i].kind === team).length;
    const [hit, miss] = st.mode === 'coop' ? ['Vocês acertaram', 'Vocês erraram'] : [`O ${TEAM[team].name} acertou`, `O ${TEAM[team].name} errou`];
    const all = dug.length === 1 ? `em ${wordOf(st, dug[0])}` : `as ${dug.length}`;
    if (!good) return `${miss} ${all}.`;
    return good === dug.length ? `${hit} ${all}!` : `${hit} ${good} de ${dug.length}.`;
  }

  /** O que acabou de acontecer, em uma frase. */
  function newsText(st) {
    const n = st.news;
    if (!n) return '';
    const who = nameOf(st, n.by);
    if (n.how === 'dig') return dugText(st);
    if (n.how === 'invalid') return `${who} não aceitou a dica do ${TEAM[n.team].name}.`;
    if (n.how === 'mark') return st.mode === 'coop' ? `O ${TEAM.B.name} levou o tesouro de ${wordOf(st, n.i)}.` : `${who} abriu ${wordOf(st, n.i)}: tesouro do ${TEAM[n.team].name}.`;
    return `${who} não abriu nenhuma ilha.`;
  }

  // ---------- componentes ----------

  const dock = (inner) => `<footer class="dock">${inner}</footer>`;
  const wait = (txt) => `<p class="wait">${txt}</p>`;

  /** Placar: quantos tesouros faltam para cada tripulação, e de quem é a vez. */
  function scoreView(st) {
    const side = (t) => `
      <div class="lado ${TEAM[t].cls}${st.turn === t && live(st) ? ' vez' : ''}">
        ${retrato(t)}
        <span class="lado-nome">${TEAM[t].name}<small>${st.team === t ? 'vocês: ' : ''}${st.left[t] === 1 ? 'falta' : 'faltam'}</small></span>
        <b>${st.left[t]}</b>
      </div>`;
    return `<header class="placar">${side('A')}${side('B')}</header>`;
  }

  /** O que se espera agora, em poucas palavras. A dica é falada: o app só diz de quem é a vez. */
  function nowText(st) {
    const who = nameOf(st, st.chief.id);
    const crew = TEAM[st.turn].name;
    const rival = st.mode === 'coop' && TEAM.B.name;
    const marked = st.aims.length;
    if (st.phase === 'mark') {
      if (st.mark.mine) return rival ? `Que tesouro o ${rival} leva?` : 'Abra uma ilha sua, se quiser';
      return rival ? `O ${rival} vai levar um tesouro` : `${who} pode abrir uma ilha`;
    }
    if (st.speak) return 'Sua vez de falar a dica';
    if (marked) return plural(marked, 'ilha marcada', 'ilhas marcadas');
    return st.canDig ? `Escute a dica de ${who}` : `Vez do ${crew}`;
  }

  /** A tábua enquanto as ilhas abrem: certo ou errado, uma de cada vez. */
  function openingView(st) {
    const { team, list } = st.news;
    const i = list[st.opening - 1];
    const kind = i === undefined ? null : st.islands[i].kind;
    const title = !kind ? 'Cavando…' : kind === team ? 'Acertou!' : kind === K.KRAKEN ? 'O Kraken!' : 'Errou!';
    const text = !kind ? plural(list.length, 'ilha marcada', 'ilhas marcadas')
      : kind === K.KRAKEN ? `Era em ${wordOf(st, i)} que ele dormia.`
      : `${wordOf(st, i)}: ${KIND[kind]}.`;
    return `
      <section class="tabua ${TEAM[team].cls}">
        <div class="tabua-txt"><p class="agora">${title}</p><p class="aviso">${text}</p></div>
      </section>`;
  }

  /** A tábua entre o placar e o mar: a vez e a última novidade. */
  function boardView(st) {
    if (st.opening !== undefined) return openingView(st);
    const news = newsText(st) || (st.mode === 'times' && st.phase === 'dig' ? `O ${TEAM[st.starts].name} começa e tem 1 a mais.` : '');
    const left = sandLeft(st);
    const sand = left > 0
      ? `<button class="areia on" data-action="sand" aria-label="Voltar a ampulheta para 1 minuto">${icone('areia')}<span data-sand>${clock(left)}</span></button>`
      : `<button class="areia${left === 0 ? ' fim' : ''}" data-action="sand" aria-label="Virar a ampulheta de 1 minuto">${icone('areia')}${left === 0 ? '<span>Tempo!</span>' : ''}</button>`;
    return `
      <section class="tabua ${TEAM[st.turn].cls}">
        <div class="tabua-txt"><p class="agora">${nowText(st)}</p>${news ? `<p class="aviso">${news}</p>` : ''}</div>
        ${sand}
      </section>`;
  }

  /** Selo de uma ilha marcada: o número dela na fila ou, depois de aberta, se foi acerto ou erro. */
  const seal = (n, good) => (good === undefined ? `<i class="selo">${n}</i>` : `<i class="selo ${good ? 'certo' : 'errado'}">${icone(good ? 'certo' : 'errado')}</i>`);

  /** Uma ilha. Só vira botão quando este celular pode mexer nela agora. */
  function isleView(st, x, { map, chosen, fresh, next, dug }) {
    const kind = x.open || map ? x.kind : null;
    const longest = Math.max(...x.word.replace(/-/g, '- ').split(/\s+/).map(widthOf)).toFixed(2); // quebra no espaço e no hífen
    const can = !x.open && ((st.canDig && !st.mark) || (st.mark && st.mark.mine && map && kind === st.mark.side));
    const good = kind === (st.news && st.news.team);
    const cls = ['ilha'];
    if (x.open) cls.push('aberta');
    if (chosen || (x.order && !x.open)) cls.push('mira');
    if (dug || x.order) cls.push('alvo');
    if (dug && !good) cls.push('errada');
    if (fresh) cls.push('nova');
    if (next) cls.push('cavando');
    const label = [x.word, kind && KIND[kind], x.open && 'aberta', dug && (good ? 'acertou' : 'errou'), !x.open && x.order && `marcada, número ${x.order}`].filter(Boolean).join(', ');
    const inner = `
      ${terra(x.i)}${kind ? icone(kind) : ''}<span class="pal">${h(x.word)}</span>
      ${dug ? seal(0, good) : x.order && !x.open ? seal(x.order) : ''}`;
    const attrs = `class="${cls.join(' ')}" ${kind ? `data-k="${kind}"` : ''} style="--l:${longest}"`;
    return can
      ? `<button type="button" ${attrs} data-action="isle" data-i="${x.i}" aria-pressed="${chosen || !!x.order}" aria-label="${h(label)}">${inner}</button>`
      : `<div ${attrs} role="img" aria-label="${h(label)}">${inner}</div>`;
  }

  function seaView(st) {
    const map = mapOn(st);
    const mine = picked(st);
    const { news, opening: shown } = st;
    const dug = dugIn(news);
    // a ilha que acabou de abrir: a de agora, na fila, ou a que o capitão abriu
    const last = shown !== undefined ? dug[shown - 1] : news && news.how === 'mark' ? news.i : undefined;
    const key = last === undefined ? null : `${st.games}:${last}`;
    const fresh = key && key !== S.seen ? last : null;
    S.seen = key || S.seen;
    const cls = ['mar'];
    if (map && st.phase !== 'end') cls.push('mapa');
    if (st.phase === 'end') cls.push('fim');
    if (shown !== undefined) cls.push('abrindo');
    return `<section class="${cls.join(' ')}" aria-label="${map ? 'Ilhas, com o mapa à mostra' : 'Ilhas'}">${st.islands
      .map((x) => isleView(st, x, { map, chosen: mine === x.i, fresh: fresh === x.i, next: shown !== undefined && dug[shown] === x.i, dug: x.open && dug.includes(x.i) }))
      .join('')}</section>`;
  }

  // ---------- telas fora da partida ----------

  function resumeView() {
    const r = lastRoom();
    if (!r) return '';
    return `
      <div class="painel resume">
        <p>Você estava na sala <b>${h(r.code)}</b>${r.name ? ` como <b>${h(r.name)}</b>` : ''}.</p>
        <button class="btn btn-go" type="button" data-action="resume" data-code="${h(r.code)}">Voltar para a sala</button>
      </div>`;
  }

  function howto() {
    return `
      <details class="howto">
        <summary>Como se joga</summary>
        <ol>
          <li>Duas tripulações, <b>Barba Ruiva</b> e <b>Barba Azul</b>, cada pessoa no seu celular. Cada uma tem um <b>capitão</b>.</li>
          <li>São 25 ilhas, cada uma com uma palavra. Só os capitães veem o <b>mapa</b> que diz o que há em cada uma.</li>
          <li>Na sua vez, o capitão fala em voz alta <b>uma palavra e um número</b>. A palavra lembra as ilhas; o número diz quantas são. Para MANGA e BANANA: “fruta, 2”.</li>
          <li>A tripulação conversa e <b>marca todas as ilhas</b> que acha que são, até o número da dica mais uma. Quem faz essa conta são vocês.</li>
          <li>Uma pessoa toca em <b>Cavar</b>, e as ilhas abrem uma por uma, na ordem das marcas, mostrando os acertos e os erros. Depois, a vez passa.</li>
          <li>Vence quem achar primeiro todos os seus tesouros. Quem começa tem 9; a outra tripulação, 8.</li>
        </ol>
        <ul class="legenda">
          <li data-k="A">${icone('A')}Tesouro do Barba Ruiva</li>
          <li data-k="B">${icone('B')}Tesouro do Barba Azul. Cavou no do rival? O tesouro é dele.</li>
          <li data-k="N">${icone('N')}Ilha deserta (são 7): não vale nada.</li>
          <li data-k="K">${icone('K')}Kraken (é 1 só): quem cavar ali perde na hora, e o resto nem abre.</li>
        </ul>
        <p><b>Sobre as dicas.</b> Vale o sentido, não a letra nem a rima. Não pode ser uma palavra que ainda está na mesa, nem parte dela. Na dúvida, quem decide é o capitão da outra tripulação: se ele tocar em “Essa dica não vale”, a vez passa e ele pode abrir uma ilha sua.</p>
        <p><b>0 e ∞.</b> Zero quer dizer “nenhuma das nossas tem a ver com isso”; ∞, “marquem à vontade”. Nos dois, não há limite de ilhas.</p>
        <p><b>Demorou?</b> Qualquer pessoa pode virar a ampulheta de 1 minuto, e tocar nela de novo recomeça a contagem. Ela só avisa que o tempo acabou, não tira a vez de ninguém.</p>
        <p><b>Pouca gente?</b> Com 3, são dois capitães e uma pessoa que cava pelos dois. De 2 em diante, dá para jogar todo mundo junto contra um rival de mentira.</p>
      </details>`;
  }

  function homeView() {
    const d = S.drafts;
    const join = S.homeMode === 'join';
    return `
      <header class="hero">
        ${bicho({ sombra: true, olhos: true })}
        <h1 class="logo">Kraken</h1>
        <p class="tagline">São 25 ilhas, e só os capitães veem o mapa do tesouro. Uma palavra, um número, e a tripulação cava. Só não acordem o bicho.</p>
      </header>
      ${resumeView()}
      <form class="painel home-form" data-form="home" novalidate>
        <label class="field"><span>Seu nome</span>
          <input class="input" data-draft="name" maxlength="18" autocomplete="nickname" placeholder="Como te chamam?" enterkeyhint="go" value="${h(d.name)}">
        </label>
        ${join ? `
          <label class="field"><span>Código da sala</span>
            <input class="input input-code" data-draft="code" maxlength="4" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="ABCD" enterkeyhint="go" value="${h(d.code)}">
          </label>` : ''}
        ${S.homeError ? `<p class="err" role="alert">${h(S.homeError)}</p>` : ''}
        <button class="btn btn-go" type="submit">${join ? 'Entrar na sala' : 'Criar sala'}</button>
        <button class="btn btn-line" type="button" data-action="mode" data-mode="${join ? 'create' : 'join'}">${join ? 'Criar uma sala nova' : 'Entrar com código'}</button>
      </form>
      ${howto()}
      <a class="igoteca-link" href="https://igorcruzf.github.io/">Mais jogos na <b>Igoteca</b></a>`;
  }

  function claimView() {
    const p = S.claim;
    return `
      <section class="painel claim">
        <h2>Já tem ${h(p.name)} nessa sala</h2>
        <p>É você em outro celular, ou abriu o site de novo? Dá para continuar de onde parou.</p>
        <button class="btn btn-go" data-action="claim">Sou eu, continuar como ${h(p.name)}</button>
        <button class="btn btn-line" data-action="claimCancel">Não sou eu, usar outro nome</button>
      </section>`;
  }

  /** Uma tripulação na sala de espera, com quem vai segurar o mapa. */
  function crewView(st, t) {
    const crew = st.players.filter((p) => p.team === t);
    const solo = st.mode === 'coop';
    const row = (p) => {
      const role = [p.id === st.me ? 'você' : '', p.id === st.hostId ? 'organiza' : ''].filter(Boolean).join(' ');
      const tags = [role, p.away ? 'ausente' : p.online ? '' : 'sem conexão'].filter(Boolean).join(', ');
      return `<li class="${p.online && !p.away ? '' : 'off'}"><span class="quem">${h(p.name)}${tags ? `<small>${tags}</small>` : ''}</span>${p.next ? `<span class="leme">${icone('mapa')}mapa</span>` : ''}</li>`;
    };
    // um botão por tripulação: mudar para ela ou, na minha, ficar com o mapa
    const action = !solo && st.team !== t
      ? `<button class="btn btn-crew" data-action="team" data-team="${t}">Vir para cá</button>`
      : st.next[t] !== st.me ? '<button class="btn btn-crew" data-action="captain">Quero o mapa</button>' : '';
    return `
      <div class="tripulacao ${solo ? 'junta' : TEAM[t].cls}">
        <h3>${solo ? '' : retrato(t)}${solo ? 'No mesmo navio' : TEAM[t].name}</h3>
        <ul>${crew.map(row).join('') || '<li class="off">Ninguém ainda</li>'}</ul>
        ${action}
      </div>`;
  }

  function decksView(st) {
    const names = deckNames(st);
    const total = new Set(st.decks.flatMap((id) => TEMAS.find((t) => t.id === id).palavras.map(K.norm))).size;
    const note = total === K.SIZE ? `As 25 palavras de ${names[0]}, todas na mesa.` : `25 palavras sorteadas entre ${total}.`;
    if (!isHost(st)) return `<p class="nota"><b>${h(names.length === TEMAS.length ? 'Todos os temas' : list(names))}.</b> ${note} Quem organiza escolhe.</p>`;
    const all = st.decks.length === TEMAS.length;
    return `
      <div class="temas">
        ${TEMAS.map((t) => `<button type="button" class="tema" aria-pressed="${st.decks.includes(t.id)}" data-action="deck" data-id="${t.id}">${h(t.nome)}</button>`).join('')}
        <button type="button" class="tema tudo" data-action="${all ? 'noDecks' : 'allDecks'}">${all ? 'Só o Clássico' : 'Misturar tudo'}</button>
      </div>
      <p class="nota">${note}</p>`;
  }

  function missingText(st) {
    const here = st.players.filter((p) => !p.away);
    const need = st.mode === 'coop' ? K.MIN_COOP : K.MIN_TIMES;
    if (here.length < need) return `Falta${need - here.length > 1 ? 'm' : ''} ${plural(need - here.length, 'pessoa', 'pessoas')} para começar`;
    if (st.mode === 'coop') return '';
    const empty = K.TEAMS.find((t) => !here.some((p) => p.team === t));
    return empty ? `Falta gente no ${TEAM[empty].name}` : '';
  }

  function lobbyView(st) {
    const host = st.players.find((p) => p.id === st.hostId);
    const coop = st.mode === 'coop';
    const missing = missingText(st);
    const modes = [['times', 'Dois times'], ['coop', 'Todo mundo junto']];
    return `
      <section class="espera">
        <h2>Chame a tripulação</h2>
        <p class="lead">Quem for jogar entra pelo link ou digita o código no site. Fechou o app? É só abrir de novo.</p>
        <div class="codigo" aria-label="Código da sala ${st.code.split('').join(' ')}">${st.code.split('').map((c, i) => `<span>${terra(i)}${c}</span>`).join('')}</div>
        <div class="convite"><button class="btn btn-line" data-action="share">Convidar</button>${trocaBtn('btn btn-line')}</div>
        <div class="modos" role="radiogroup" aria-label="Modo">${modes.map(([id, name]) => `<button type="button" role="radio" aria-checked="${st.mode === id}" data-action="gameMode" data-mode="${id}" ${isHost(st) ? '' : 'disabled'}>${name}</button>`).join('')}</div>
        <p class="nota">${coop
          ? `Uma pessoa com o mapa, o resto cavando. O ${TEAM.B.name} é de mentira: a cada vez, leva um tesouro.`
          : 'A partir de 3 pessoas. Os dois capitães sentam do mesmo lado, de frente para as tripulações.'}</p>
        <div class="tripulacoes${coop ? ' uma' : ''}">${coop ? crewView(st, 'A') : crewView(st, 'A') + crewView(st, 'B')}</div>
        ${isHost(st) && !coop && st.players.length > 2 ? '<button class="link" data-action="shuffleTeams">Sortear as tripulações</button>' : ''}
        <h3 class="titulo">Palavras</h3>
        ${decksView(st)}
        ${howto()}
      </section>
      ${dock(isHost(st)
        ? `<button class="btn btn-go" data-action="start" ${missing ? 'disabled' : ''}>${missing || 'Começar a partida'}</button>`
        : wait(`Esperando ${h(host ? host.name : 'quem organiza')} começar`))}`;
  }

  // ---------- a partida ----------

  /** No rodapé, enquanto as ilhas abrem: a fila das marcas, cada uma virando certo ou errado. */
  function queueView(st) {
    const { team, list } = st.news;
    return `<p class="fila${list.length > 7 ? ' longa' : ''}" aria-hidden="true">${list.map((i, k) => (k < st.opening ? seal(0, st.islands[i].kind === team) : seal(k + 1))).join('')}</p>`;
  }

  /** Rodapé: o que esta pessoa pode fazer agora. */
  function gameDock(st) {
    const coop = st.mode === 'coop';
    const link = (action, label) => `<button class="link" data-action="${action}">${label}</button>`;
    const lines = (main, ...links) => dock(`${main}${links.some(Boolean) ? `<div class="links">${links.filter(Boolean).join('')}</div>` : ''}`);
    if (st.opening !== undefined) return lines(queueView(st), mapOn(st) ? link('mapHide', 'Esconder o mapa') : '');
    const { chief } = st;
    const gone = `${h(chief.name)} ${chief.left ? 'saiu' : 'sumiu'}`;
    const quit = st.stuck && isHost(st) ? link('finish', 'Encerrar a partida') : '';
    const halt = st.nobodyDigs ? 'Falta alguém para cavar' : st.stuck ? `${gone}, e não tem quem assuma o mapa` : '';

    if (st.captain) {
      const judge = st.canInvalid ? link('invalid', 'Essa dica não vale') : st.canSkip ? link('skipMark', `${gone}? Seguir sem abrir ilha`) : '';
      if (!mapOn(st)) {
        return lines(`<button class="btn btn-go" data-action="mapShow">Ver o mapa do tesouro</button>
          <p class="nota">${halt ? `${halt}.` : coop ? 'Só você pode ver. Vire o celular para longe da tripulação.' : 'Só você e o outro capitão podem ver. Vire o celular para longe das tripulações.'}</p>`, judge, quit);
      }
      const hide = link('mapHide', 'Esconder o mapa');
      if (st.mark && st.mark.mine) {
        const i = picked(st);
        const go = i === null
          ? `<button class="btn btn-go" disabled>Toque numa ilha ${st.mark.side === 'A' ? 'ruiva' : 'azul'}</button>`
          : `<button class="btn btn-go" data-action="mark">${coop ? 'Entregar' : 'Abrir'} ${h(st.islands[i].word)}</button>`;
        return lines(go, st.mark.skip ? link('skipMark', 'Não abrir nenhuma') : '', hide);
      }
      const text = halt || (st.speak ? 'Fale em voz alta uma palavra e um número. Tipo: “fruta, 2”.'
        : st.captain === st.turn ? 'Bico fechado: agora é com a tripulação'
        : 'Vá pensando na sua próxima dica');
      return lines(wait(text), judge, hide, quit);
    }

    if (st.canDig) {
      const n = st.aims.length;
      const go = n
        ? `<button class="btn btn-go" data-action="dig">${icone('pa')}${n === 1 ? `Cavar em ${h(st.islands[st.aims[0]].word)}` : `Cavar nas ${n} ilhas`}</button>`
        : '<button class="btn btn-go" disabled>Toque nas ilhas</button>';
      const note = `<p class="nota">${halt ? `${halt}.`
        : n ? 'Marquem todas antes de cavar: depois, a vez passa.'
        : st.forOther ? `Você cava pelas duas tripulações. Agora, pelo ${TEAM[st.turn].name}.`
        : 'Combinem em voz alta: a marca de um vale por todos.'}</p>`;
      return lines(go + note, st.canHelm ? link('helm', `${gone}? Assumir o mapa`) : '', quit);
    }
    if (st.canHelm && st.phase === 'mark') {
      return lines(`<button class="btn btn-go" data-action="helm">Assumir o mapa</button><p class="nota">${gone}, e falta escolher uma ilha. Quem assume vê o mapa e deixa de cavar.</p>`, st.canSkip ? link('skipMark', 'Seguir sem abrir ilha') : '');
    }
    if (st.canSkip) return dock(`<button class="btn btn-go" data-action="skipMark">Seguir sem abrir ilha</button><p class="nota">${gone} antes de escolher.</p>`);
    const text = halt || (st.phase === 'mark' ? `Esperando ${h(chief.name)}`
      : st.sawMap ? 'Você já viu o mapa: nesta partida, só assiste'
      : 'Agora é com a outra tripulação');
    return lines(wait(text), st.canHelm ? link('helm', `${gone}? Assumir o mapa`) : '', quit);
  }

  const COOP_TEXT = {
    8: 'Vocês estavam lendo o mapa por cima do ombro do capitão?',
    7: 'Lenda dos sete mares.',
    6: 'Nem o Kraken viu vocês passarem.',
    5: 'Tripulação de respeito.',
    4: 'Bom saque. Festa no convés!',
    3: 'O casco chegou furado, mas chegou.',
    2: 'Por um fio de vela.',
    1: 'O Barba Azul ainda não entendeu como perdeu.',
  };

  /** Título e explicação do fim da partida. */
  function endText(st) {
    const { winner, why, team } = st.result;
    const n = st.news;
    const last = n && n.how === 'dig' ? wordOf(st, n.list[n.opened - 1]) : ''; // a ilha que acabou com a partida
    const coop = st.mode === 'coop';
    if (why === 'encerrada') return ['Partida encerrada', 'Aqui está o mapa.'];
    if (why === 'kraken') return ['O Kraken acordou!', `Ele dormia em ${last}${coop ? ', e o navio de vocês foi para o fundo.' : `. O navio do ${TEAM[team].name} afundou, e o ${TEAM[winner].name} venceu.`}`];
    if (coop && winner === 'A') return ['O tesouro é de vocês!', `${st.left.B === 1 ? 'Faltava 1 tesouro' : `Faltavam ${st.left.B} tesouros`} para o rival. ${COOP_TEXT[st.left.B] || ''}`];
    if (coop) return [`O ${TEAM.B.name} chegou antes`, 'Ele levou os 8 tesouros dele. Mais uma?'];
    const title = `${TEAM[winner].name} venceu!`;
    if (why === 'presente') return [title, `O ${TEAM[team].name} cavou em ${last}, e era o último tesouro do rival.`];
    if (why === 'multa') return [title, `A dica do rival não valeu, e ${wordOf(st, n.i)} era o último tesouro.`];
    return [title, `O último dos ${winner === st.starts ? K.FIRST : K.SECOND} tesouros estava em ${last}.`];
  }

  function endView(st) {
    const { winner, why } = st.result;
    const [title, text] = endText(st);
    const coop = st.mode === 'coop';
    const caps = K.TEAMS.map((t) => st.next[t]).filter(Boolean).map((id) => (id === st.me ? 'você' : nameOf(st, id)));
    const missing = missingText(st);
    return `
      <section class="final ${why === 'kraken' ? 'acordou' : ''}">
        ${why === 'kraken' ? bicho() : winner && !(coop && winner === 'B') ? (coop ? `<div class="vencedor">${icone('A')}</div>` : `<div class="vencedor">${retrato(winner)}</div>`) : ''}
        <h2>${title}</h2>
        <p class="lead">${text}</p>
      </section>
      ${seaView(st)}
      <section class="depois">
        ${!coop && st.wins.A + st.wins.B ? `<p class="serie">${crewName('A')} <b>${st.wins.A}</b> × <b>${st.wins.B}</b> ${crewName('B')}</p>` : ''}
        <p class="nota">Próxima partida: ${caps.length > 1 ? `os capitães são ${list(caps)}, e o ${TEAM[K.other(st.starts)].name} começa` : `o mapa vai para ${caps[0] || 'quem quiser'}`}.</p>
        ${trocaBtn('btn btn-line')}
      </section>
      ${dock(isHost(st)
        ? `<button class="btn btn-go" data-action="start" ${missing ? 'disabled' : ''}>${missing || 'Outra partida'}</button><button class="btn btn-line" data-action="lobby">Trocar tripulações ou palavras</button>`
        : wait('Quem organiza começa outra partida'))}`;
  }

  function gameView(st) {
    const offline = S.room && S.room.status !== 'online';
    const outdated = S.room && S.room.current.outdated ? '<div class="banner"><span>Este celular está com outra versão do jogo.</span> <button class="link" data-action="reload">Recarregar</button></div>' : '';
    const body = live(st) ? `${scoreView(st)}${boardView(st)}${seaView(st)}${gameDock(st)}` : st.phase === 'end' ? endView(st) : lobbyView(st);
    return `
      <header class="topbar">
        <button class="roomchip" data-action="share">Sala <b>${h(st.code)}</b></button>
        ${offline ? '<span class="conn">Reconectando…</span>' : ''}
        <span class="top-actions"><button data-action="leave">Sair</button></span>
      </header>
      ${outdated ? `<div class="avisos">${outdated}</div>` : ''}
      ${body}`;
  }

  // ---------- render ----------

  document.getElementById('fundo').innerHTML = bicho({ sombra: true }) + costas();

  /** Como achar de novo, depois de redesenhar, o campo ou botão que estava com o foco. */
  function focusSelector(el) {
    const keys = Object.entries(el.dataset).filter(([k]) => ['draft', 'action', 'i', 'n', 'id', 'mode', 'team'].includes(k));
    return keys.length ? keys.map(([k, v]) => `[data-${k}="${CSS.escape(v)}"]`).join('') : null;
  }

  function render() {
    const shown = S.state ? opening(S.state) : null;
    const st = shown === null ? S.state : K.unveil(S.state, shown);
    S.onScreen = st;
    clearTimeout(openTimer);
    if (shown !== null) openTimer = setTimeout(render, Math.max(20, openingAt(shown) - performance.now()));
    const active = document.activeElement;
    const focusKey = $app.contains(active) ? focusSelector(active) : null;
    const sel = active && active.dataset.draft ? [active.selectionStart, active.selectionEnd] : null;
    const openHowto = !!$app.querySelector('.howto[open]');

    let key;
    let html;
    if (!S.room) {
      key = 'home';
      html = homeView();
    } else if (S.claim) {
      key = 'claim';
      html = claimView();
    } else if (!st) {
      key = 'loading';
      html = `<div class="loading"><p>${S.room.found === 'searching' ? 'Procurando a sala' : 'Entrando na sala'}…</p><button class="btn btn-line" data-action="cancelSearch">Voltar</button></div>`;
    } else {
      key = shown === null ? `${st.phase}:${st.step}` : `abre:${st.news.id}`;
      html = gameView(st);
    }
    const changed = key !== S.screenKey;
    S.screenKey = key;
    if (changed && st) S.busyUntil = Date.now() + SETTLE_MS;
    const aims = st ? st.aims : [];
    if (aims.join() !== S.aims.join()) {
      // O segundo toque de um toque duplo, ou o de quem queria a mesma ilha e chegou junto, tiraria a marca.
      const until = Date.now() + (S.tapping ? TWICE_MS : SETTLE_MS);
      for (const i of [...S.aims, ...aims]) if (S.aims.includes(i) !== aims.includes(i)) S.fresh[i] = until;
      if (!S.tapping) S.aimsUntil = until;
    }
    S.aims = aims;

    // a partida andou com uma pergunta aberta: ela não vale mais
    document.querySelectorAll('dialog.ask-dialog[data-at]').forEach((d) => {
      if (d.open && d.dataset.at !== String(phaseKey())) d.close('no');
    });
    const { dataset } = document.documentElement;
    dataset.screen = !st ? 'home' : live(st) ? 'game' : st.phase;
    dataset.turn = st && live(st) ? st.turn : '';
    const last = shown ? st.islands[st.news.list[shown - 1]].kind : null; // o que saiu na ilha que abriu agora
    const awake = !!st && (last === K.KRAKEN || (st.phase === 'end' && st.result.why === 'kraken'));
    dataset.awake = awake ? '1' : '';
    $app.innerHTML = html;
    if (changed) {
      const top = $app.querySelector('.hero, .espera, .final');
      if (top) top.classList.add('enter');
      window.scrollTo({ top: 0 });
    } else {
      const how = $app.querySelector('.howto');
      if (how && openHowto) how.open = true;
    }

    // restaura foco (os rascunhos já saem no HTML)
    const el = focusKey && $app.querySelector(focusKey);
    if (el) {
      el.focus({ preventScroll: true });
      if (sel) try { el.setSelectionRange(sel[0], sel[1]); } catch { /* campo sem seleção */ }
    }

    S.watching = !!st;
    const need = !!st && needsMe(st);
    document.title = !st ? 'Kraken' : need ? '• Sua vez — Kraken' : `Sala ${st.code} — Kraken`;
    if (awake && !S.awake) buzz([220, 90, 420]);
    else if (shown && shown !== S.shown) buzz(last === st.news.team ? 40 : [50, 50, 50]);
    else if (changed && need && !S.lastNeed) buzz(40);
    Object.assign(S, { awake, shown, lastNeed: need });
  }

  // A ampulheta: atualiza só o relógio; quando a areia acaba, redesenha e avisa. Ninguém é cortado.
  setInterval(() => {
    const el = $app.querySelector('[data-sand]');
    if (!el) return;
    const left = sandLeft(S.state);
    if (left > 0) el.textContent = clock(left);
    else {
      buzz([80, 60, 80]);
      render();
    }
  }, 250);

  // ---------- eventos ----------

  document.addEventListener('input', (e) => {
    const k = e.target.dataset && e.target.dataset.draft;
    if (!k) return;
    if (k === 'code') {
      const v = e.target.value.toUpperCase().replace(/[^A-Z]/g, '').slice(0, 4);
      if (v !== e.target.value) e.target.value = v;
    }
    S.drafts[k] = e.target.value;
  });

  document.addEventListener('submit', (e) => {
    e.preventDefault();
    if (e.target.dataset.form !== 'home') return;
    const name = (S.drafts.name || '').trim();
    if (!name) {
      S.homeError = 'Escreva seu nome para entrar.';
      render();
      $app.querySelector('[data-draft="name"]').focus();
      return;
    }
    localStorage.setItem('kraken:nome', name);
    try {
      if (S.homeMode === 'join') {
        const code = Salas.normalizeCode(S.drafts.code || '');
        if (code.length !== 4) throw new Error('O código tem 4 letras.');
        openRoom(code, { name });
      } else {
        createRoom(name);
      }
      S.homeError = '';
    } catch (err) {
      closeRoom();
      S.homeError = err.message;
    }
    render();
  });

  document.addEventListener('click', async (e) => {
    const el = e.target.closest('[data-action]');
    if (!el || el.disabled) return;
    const a = el.dataset.action;
    const st = S.state;
    // Toque duplo, ou outra pessoa mudou a fase um instante antes: este toque era para o botão de antes.
    if (Date.now() < S.busyUntil && !ANYTIME.includes(a)) return;
    switch (a) {
      case 'mode':
        S.homeMode = el.dataset.mode;
        S.homeError = '';
        render();
        if (S.homeMode === 'join') $app.querySelector('[data-draft="code"]').focus();
        break;
      case 'share': {
        if (window.Mesa && Mesa.convite()) return;
        const url = inviteUrl(st.code);
        if (navigator.share) {
          try { await navigator.share({ title: 'Kraken', text: `Bora jogar? Sala ${st.code}`, url }); return; } catch { /* cancelado */ }
        }
        try {
          await navigator.clipboard.writeText(url);
          toast('Link do convite copiado.');
        } catch {
          toast(url);
        }
        break;
      }
      case 'leave': {
        if (!(await ask('Sair desta sala? Os outros continuam jogando.', 'Sair', { anyPhase: true }))) return;
        const room = S.room;
        S.room = null; // a saída é minha: não tratar como "saí em outro aparelho"
        try { room.leave(); } catch { /* já tinha saído */ }
        room.close();
        goHome();
        break;
      }
      case 'cancelSearch':
        goHome(S.room ? S.room.code : '');
        break;
      case 'reload':
        location.reload();
        break;
      case 'resume':
        openRoom(el.dataset.code);
        break;
      case 'claim':
        try {
          S.room.claim(S.claim.id);
          S.claim = null;
          onRoomChange();
        } catch (err) {
          goHome(S.room.code, err.message);
        }
        break;
      case 'claimCancel':
        goHome(S.room.code, 'Escolha outro nome para entrar.');
        break;

      // sala de espera
      case 'gameMode':
        if (el.dataset.mode !== st.mode) act('mode', { mode: el.dataset.mode });
        break;
      case 'team':
        act('team', { team: el.dataset.team });
        break;
      case 'deck': {
        const { id } = el.dataset;
        const decks = st.decks.includes(id) ? st.decks.filter((x) => x !== id) : [...st.decks, id];
        act('decks', { decks });
        break;
      }
      case 'allDecks':
        act('decks', { decks: TEMAS.map((t) => t.id) });
        break;
      case 'noDecks':
        act('decks', { decks: [TEMAS[0].id] });
        break;

      // capitães
      case 'mapShow':
      case 'mapHide':
        S.map = { game: st.games, on: a === 'mapShow' };
        S.pick = { step: -1, i: null };
        render();
        break;
      case 'invalid':
        if (await ask(`A dica do ${TEAM[st.turn].name} não vale? A vez deles acaba, e você pode abrir uma ilha sua.`, 'Não vale')) act('invalid');
        break;
      case 'mark':
        act('mark', { i: picked(st) });
        break;
      case 'skipMark':
        act('mark', { i: null });
        break;
      case 'helm':
        if (await ask(`Assumir o mapa no lugar de ${st.chief.name}? Você deixa de cavar até o fim da partida.`, 'Assumir')) act('helm');
        break;

      // tripulação
      case 'isle':
        pick(st, Number(el.dataset.i));
        break;
      case 'dig':
        if (Date.now() < S.aimsUntil) toast('As marcas mudaram agora mesmo. Confira e cave de novo.');
        else if (act('dig', { list: st.aims })) buzz(20);
        break;
      case 'finish':
        endMatch();
        break;

      default:
        act(a); // start, lobby, captain, shuffleTeams, sand
    }
  });

  // Mantém a tela acesa durante a partida.
  let wakeLock = null;
  async function keepAwake() {
    if (!S.state || wakeLock || !('wakeLock' in navigator) || document.visibilityState !== 'visible') return;
    try {
      wakeLock = await navigator.wakeLock.request('screen');
      wakeLock.addEventListener('release', () => { wakeLock = null; });
    } catch { /* sem permissão: tudo bem */ }
  }
  document.addEventListener('visibilitychange', keepAwake);
  document.addEventListener('pointerdown', keepAwake);

  // ---------- início ----------

  // Abriu pelo link da sala (ou recarregou): se este celular já está nela, volta direto.
  const urlCode = Salas.normalizeCode(params.get('sala') || '');
  if (urlCode && Salas.recentRooms(GAME.id).some((r) => r.code === urlCode && r.playerId)) openRoom(urlCode);
  // Senão, a turma pode ter vindo de outro jogo da Igoteca: entra direto na sala nova (mesa.js).
  else if (!window.Mesa || !Mesa.recebe(GAME.id, {
    cria: (nome, code) => createRoom(nome, code),
    entra: (nome, code) => openRoom(code, { name: nome }),
    erro: goHome,
  })) render();
})();
