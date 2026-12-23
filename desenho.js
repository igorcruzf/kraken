// Desenhos do Kraken, todos feitos em código: o bicho, os dois capitães e os símbolos do mapa.
(function (root) {
  'use strict';

  const f = (n) => (Math.round(n * 10) / 10).toString();

  /**
   * Um braço do bicho: sai de (x, y) no rumo `ang` (graus; 0 = direita, 90 = baixo), entorta com
   * `bend` e enrola na ponta com `curl`. Devolve o contorno e as ventosas do lado de dentro.
   */
  function braco({ x, y, ang, len, w, bend, curl, p }) {
    const STEPS = 160;
    const POINTS = 16;
    const rumo = (s) => (ang * Math.PI) / 180 + bend * s + curl * s ** p;
    const meia = (s) => (w / 2) * (1 - s) ** 0.85 + 0.9;
    const eixo = [];
    let [px, py] = [x, y];
    for (let i = 0; i <= STEPS; i++) {
      const s = i / STEPS;
      eixo.push({ x: px, y: py, a: rumo(s), s });
      px += (Math.cos(rumo(s)) * len) / STEPS;
      py += (Math.sin(rumo(s)) * len) / STEPS;
    }
    const lado = (q, sinal, k = 1) => [q.x + sinal * Math.sin(q.a) * meia(q.s) * k, q.y - sinal * Math.cos(q.a) * meia(q.s) * k];
    const nos = eixo.filter((_, i) => i % (STEPS / POINTS) === 0);
    const pts = [...nos.map((q) => lado(q, 1)), ...nos.map((q) => lado(q, -1)).reverse()];
    let d = `M${f(pts[0][0])} ${f(pts[0][1])}`;
    for (let i = 1; i < pts.length - 1; i++) {
      d += `Q${f(pts[i][0])} ${f(pts[i][1])} ${f((pts[i][0] + pts[i + 1][0]) / 2)} ${f((pts[i][1] + pts[i + 1][1]) / 2)}`;
    }
    let ventosas = '';
    for (let s = 0.12; s < 0.93; ) {
      const q = eixo[Math.round(s * STEPS)];
      const r = meia(s) * 0.36;
      const [cx, cy] = lado(q, curl > 0 ? -1 : 1, 0.5);
      ventosas += `<circle cx="${f(cx)}" cy="${f(cy)}" r="${f(r)}"/>`;
      s += Math.max(0.03, (r * 2.7) / len);
    }
    return { d: `${d}Z`, ventosas };
  }

  const BRACOS = [
    { x: 168, y: 196, ang: 200, len: 225, w: 30, bend: -0.5, curl: 6.2, p: 3 },
    { x: 166, y: 208, ang: 170, len: 262, w: 33, bend: -0.75, curl: 5.4, p: 3.4 },
    { x: 174, y: 218, ang: 143, len: 262, w: 33, bend: -0.9, curl: 5.6, p: 3.6 },
    { x: 188, y: 226, ang: 112, len: 218, w: 31, bend: -0.6, curl: 5.8, p: 3.3 },
  ]
    .flatMap((a) => [a, { ...a, x: 400 - a.x, ang: 180 - a.ang, bend: -a.bend, curl: -a.curl }])
    .map((a) => ({ ...braco(a), x: a.x, y: a.y }));
  const MANTO = 'M200 18C214 44 262 60 268 92C262 100 250 100 243 98C250 128 250 160 240 188C234 212 218 230 200 230C182 230 166 212 160 188C150 160 150 128 157 98C150 100 138 100 132 92C138 60 186 44 200 18Z';

  /** O Kraken visto de cima. `sombra`: só o vulto debaixo da água (sem ventosas). */
  function bicho({ sombra = false, olhos = !sombra, cls = '' } = {}) {
    return `<svg class="bicho ${sombra ? 'sombra' : 'vivo'} ${cls}" viewBox="-24 6 448 352" aria-hidden="true">
      <g class="bracos">${BRACOS.map((b) => `<g style="transform-origin:${b.x}px ${b.y}px"><path d="${b.d}"/>${sombra ? '' : `<g class="ventosas">${b.ventosas}</g>`}</g>`).join('')}<ellipse cx="200" cy="214" rx="42" ry="24"/></g>
      <path class="manto" d="${MANTO}"/>
      ${olhos ? '<g class="olhos"><ellipse cx="176" cy="182" rx="15" ry="11" transform="rotate(14 176 182)"/><ellipse cx="224" cy="182" rx="15" ry="11" transform="rotate(-14 224 182)"/><path d="M176 174v16M224 174v16"/></g>' : ''}
    </svg>`;
  }

  /**
   * Costa de uma ilha vista de cima: um retângulo de cantos bem moles, para a palavra caber, com
   * enseadas. As ondas são menores nas pontas da esquerda e da direita, onde a palavra encosta.
   */
  function costa(ondas) {
    const N = 26;
    const pts = Array.from({ length: N }, (_, i) => {
      const t = (2 * Math.PI * i) / N;
      const [c, s] = [Math.cos(t), Math.sin(t)];
      const r = (Math.abs(c) ** 2.9 + Math.abs(s) ** 2.9) ** (-1 / 2.9);
      const onda = 1 + (1 - 0.7 * c * c) * ondas.reduce((sum, [k, a, fase]) => sum + a * Math.sin(k * t + fase), 0);
      return [50 + 50 * r * c * onda, 40 + 39 * r * s * onda];
    });
    const meio = (i) => [(pts[i % N][0] + pts[(i + 1) % N][0]) / 2, (pts[i % N][1] + pts[(i + 1) % N][1]) / 2];
    let d = `M${meio(0).map(f).join(' ')}`;
    for (let i = 1; i <= N; i++) d += `Q${pts[i % N].map(f).join(' ')} ${meio(i).map(f).join(' ')}`;
    return `${d}Z`;
  }
  const COSTAS = [
    [[2, 0.05, 0.6], [3, 0.06, 2.1], [5, 0.05, 0.3], [8, 0.025, 1]],
    [[2, 0.04, 2.6], [3, 0.05, 4.4], [6, 0.05, 1.2], [7, 0.03, 3]],
    [[3, 0.07, 0.2], [4, 0.05, 3.3], [7, 0.035, 5.1]],
    [[2, 0.06, 4.1], [5, 0.055, 2.4], [6, 0.03, 0.5], [9, 0.02, 2]],
    [[3, 0.05, 5.6], [4, 0.06, 0.9], [5, 0.04, 3.9], [8, 0.02, 4]],
  ].map(costa);
  /** Os contornos ficam uma vez na página; cada ilha só aponta para o seu. */
  const costas = () => `<svg width="0" height="0" style="position:absolute" aria-hidden="true"><defs>${COSTAS.map((d, i) => `<path id="costa${i}" d="${d}"/>`).join('')}</defs></svg>`;
  const terra = (i) => `<svg class="terra${i % 2 ? ' vira' : ''}" viewBox="0 0 100 80" preserveAspectRatio="none" aria-hidden="true"><use href="#costa${(i * 7) % COSTAS.length}"/></svg>`;

  const RETRATO = {
    // chapéu de três pontas, tapa-olho e barba ruiva em pontas
    A: `<circle cx="32" cy="33" r="16" fill="#F0B88C"/>
      <path d="M14 30C13 45 18 55 23 62L28 55L32 63L36 55L41 62C46 55 51 45 50 30C47 38 40 41 32 39C24 41 17 38 14 30Z" fill="#E0482A"/>
      <path d="M32 38.5C28 34.5 20 36 16.5 41C22 44.5 29 44.5 32 41C35 44.5 42 44.5 47.5 41C44 36 36 34.5 32 38.5Z" fill="#A92F16"/>
      <path d="M17 22L47 32" stroke="#1C1712" stroke-width="2"/><ellipse cx="25" cy="28.5" rx="5" ry="4.5" fill="#1C1712"/><circle cx="39" cy="29.5" r="2.2" fill="#1C1712"/>
      <path d="M4 23C12 5 24 12 32 4C40 12 52 5 60 23C50 17 41 20 32 20C23 20 14 17 4 23Z" fill="#1C1712"/>
      <path d="M8 20.5C16 15 24 17.5 32 17.5C40 17.5 48 15 56 20.5" fill="none" stroke="#F3D79B" stroke-width="1.8"/>`,
    // lenço amarrado, argola e barba azul redonda
    B: `<circle cx="32" cy="33" r="16" fill="#B87850"/>
      <path d="M15 29C7 34 8 45 14 48C13 57 24 62 32 60C40 62 51 57 50 48C56 45 57 34 49 29C47 38 40 41 32 39C24 41 17 38 15 29Z" fill="#2F55D4"/>
      <path d="M32 41C27 37 20 39 15.5 34.5C16.5 43 25 46 32 43C39 46 47.5 43 48.5 34.5C44 39 37 37 32 41Z" fill="#16297F"/>
      <path d="M21 25.5L29 27.5M43 25.5L35 27.5" stroke="#16297F" stroke-width="2.8" stroke-linecap="round"/><circle cx="26" cy="31" r="2.2" fill="#1C1712"/><circle cx="38" cy="31" r="2.2" fill="#1C1712"/>
      <path d="M14 25C13 7 51 7 50 25C42 19 22 19 14 25Z" fill="#F3D79B"/><path d="M48 19L60 13L56 21L62 28L49 25Z" fill="#D9B36A"/>
      <g fill="#C24A22"><circle cx="24" cy="16.5" r="1.8"/><circle cx="33" cy="13.5" r="1.8"/><circle cx="41" cy="17.5" r="1.8"/></g>
      <circle cx="13.5" cy="37" r="3" fill="none" stroke="#FFD84D" stroke-width="1.8"/>`,
  };
  const retrato = (t) => `<svg class="retrato" viewBox="0 0 64 64" aria-hidden="true">${RETRATO[t]}</svg>`;

  const ICONE = {
    // caveira: tesouro do Barba Ruiva
    A: '<path fill-rule="evenodd" d="M12 2C6.8 2 3 5.6 3 10.3c0 2.9 1.4 5 3.5 6.2v3.3c0 .9.7 1.7 1.7 1.7h7.6c1 0 1.7-.8 1.7-1.7v-3.3c2.1-1.2 3.5-3.3 3.5-6.2C21 5.6 17.2 2 12 2ZM8.3 8.6a2.3 2.3 0 1 1 0 4.6 2.3 2.3 0 0 1 0-4.6Zm7.4 0a2.3 2.3 0 1 1 0 4.6 2.3 2.3 0 0 1 0-4.6ZM12 13.2l1.5 2.9h-3Z"/>',
    // âncora: tesouro do Barba Azul
    B: '<g fill="none" stroke="currentColor" stroke-width="2.7" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="4.7" r="2.3"/><path d="M12 7.2V21M7.5 10.6h9M3.5 13.5c.5 4.8 4 7.5 8.5 7.5s8-2.7 8.5-7.5M2.2 16l1.3-2.7 2.7 1.5M21.8 16l-1.3-2.7-2.7 1.5"/></g>',
    // palmeira: ilha deserta
    N: '<path d="M11.2 21c.1-4 .6-7 1.9-10l1.9.7c-1 2.9-1.3 5.7-1.2 9.3Z"/><path d="M14 11C12.6 7.6 9 6.3 4.5 8.6 8.3 8.2 11.2 9 14 11ZM14 11C14.2 7.3 11.5 3.9 7 3.4 10.7 5.2 12.9 7.6 14 11ZM14 11C16.5 8.5 16.6 5 14.5 2 14.9 5.5 14.7 8.2 14 11ZM14 11C17.3 10 21 11.6 21.5 15.5 19.5 12.8 17.2 11.5 14 11ZM14 11C16.2 8 19.5 7.1 22.5 8.6 19.3 8.8 16.8 9.5 14 11Z" stroke="currentColor" stroke-linejoin="round"/><path d="M4 21.5c2.5-1.7 14-1.7 16.5 0Z"/>',
    // tentáculo: a ilha do Kraken
    K: `<path d="${braco({ x: 7.5, y: 24, ang: -98, len: 36, w: 9.5, bend: 0.55, curl: 5.6, p: 2.3 }).d}"/>`,
    pa: '<g fill="none" stroke="currentColor" stroke-linecap="round" stroke-width="2.6"><path d="M18.8 5.2L11 13M15.8 2.2l6 6"/></g><path d="M7.2 10.8l6 6c.6.6.5 1.4 0 2C10.8 21.4 7.4 22.5 2 22c-.5-5.4.6-8.8 3.2-11.2.6-.5 1.4-.6 2 0Z"/>',
    mapa: '<path fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" d="M3 6l6-2.5 6 2.5 6-2.5V18l-6 2.5L9 18l-6 2.5ZM9 3.5V18M15 6v14.5"/>',
    certo: '<path fill="none" stroke="currentColor" stroke-width="4.4" stroke-linecap="round" stroke-linejoin="round" d="M5 12.8l4.8 4.7L19 7.2"/>',
    errado: '<path fill="none" stroke="currentColor" stroke-width="4.4" stroke-linecap="round" d="M6.5 6.5l11 11M17.5 6.5l-11 11"/>',
    olho: '<path fill="none" stroke="currentColor" stroke-width="2" d="M2 12s3.6-6.5 10-6.5S22 12 22 12s-3.6 6.5-10 6.5S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/>',
    areia: '<path fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" d="M5 2.5h14M5 21.5h14M7 2.5c0 5 3 6.5 5 9.5 2-3 5-4.5 5-9.5M7 21.5c0-5 3-6.5 5-9.5 2 3 5 4.5 5 9.5"/><path d="M9 20.5c.5-2 1.8-3 3-4.5 1.2 1.5 2.5 2.5 3 4.5Z"/>',
  };
  const icone = (k) => `<svg class="ic ic-${k}" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">${ICONE[k]}</svg>`;

  const api = { bicho, retrato, icone, costas, terra };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Desenho = api;
})(typeof window !== 'undefined' ? window : globalThis);
