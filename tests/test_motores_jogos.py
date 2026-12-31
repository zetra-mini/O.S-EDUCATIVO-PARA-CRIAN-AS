"""
As regras dos jogos por idade (static/mobile/kid_motores.js), rodadas no Node: xadrez, damas, velha, quatro em
linha, sudoku, cruzadinha, caça-palavras, tangram, figuras de espelho e o robô.
"""
import json
import shutil
import subprocess
from pathlib import Path

import pytest

RAIZ = Path(__file__).resolve().parent.parent
pytestmark = pytest.mark.skipif(not shutil.which("node"), reason="precisa do Node")


def node(codigo):
    p = subprocess.run(["node", "-e", "const M = require('./static/mobile/kid_motores.js');\n" + codigo],
                       cwd=str(RAIZ), capture_output=True, text=True, timeout=120)
    assert p.returncode == 0, p.stderr
    return json.loads(p.stdout)


def test_xadrez_gera_os_lances_certos():
    """Contagens conhecidas (perft): roque, en passant, promoção e xeque."""
    r = node("""
const posicoes = [M.FEN_INICIAL, 'r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R w KQkq -', '8/2p5/3p4/KP5r/1R3p1k/8/4P1P1/8 w - -'];
console.log(JSON.stringify([M.perft(M.deFen(posicoes[0]), 4), M.perft(M.deFen(posicoes[1]), 3), M.perft(M.deFen(posicoes[2]), 4)]));
""")
    assert r == [197281, 97862, 43238]


def test_nobi_no_xadrez_nao_entrega_a_dama_e_da_mate():
    r = node("""
const mate = M.deFen('6k1/5ppp/8/8/8/8/5PPP/3R2K1 w - -');          // torre em d8 é mate
const dama = M.deFen('rnb1kbnr/pppp1ppp/8/4p3/4P2q/5N2/PPPP1PPP/RNBQKB1R w KQkq -'); // a dama preta está solta
const j1 = M.jogadaXadrez(mate, 2), j2 = M.jogadaXadrez(dama, 2);
console.log(JSON.stringify([M.nomeCasa(j1.de) + M.nomeCasa(j1.para), M.nomeCasa(j2.de) + M.nomeCasa(j2.para), M.matesEm1(mate).length]));
""")
    assert r == ["d1d8", "f3h4", 1]


def test_damas_captura_e_obrigatoria_e_vale_a_maior():
    r = node("""
const vazio = () => Array.from({ length: 8 }, () => Array(8).fill(''));
const b = vazio();
b[5][0] = 'v'; b[4][1] = 'a'; b[2][3] = 'a';   // v come duas em sequência
b[6][5] = 'v'; b[5][6] = 'a';                  // ou só uma com a outra peça
const j = M.jogadasDamas(b, 'v');
const depois = M.moverDamas(b, j[0]);
const inicio = M.jogadasDamas(M.damasInicial(), 'v').length;
const volta = vazio(); volta[2][3] = 'v'; volta[3][4] = 'a';   // homem também come para trás
const d = vazio(); d[7][0] = 'V'; d[4][3] = 'a';               // dama anda e come de longe
console.log(JSON.stringify({ n: j.length, comidas: j[0].comidas.length, para: j[0].para, sobrou: depois.flat().filter(Boolean).length,
  inicio, volta: M.jogadasDamas(volta, 'v').map(m => m.para), dama: M.jogadasDamas(d, 'v').map(m => m.para) }));
""")
    assert r["n"] == 1 and r["comidas"] == 2 and r["para"] == [1, 4] and r["sobrou"] == 3
    assert r["inicio"] == 7
    assert r["volta"] == [[4, 5]]
    assert sorted(r["dama"]) == [[0, 7], [1, 6], [2, 5], [3, 4]]


def test_nobi_na_velha_nunca_perde_quando_pensa_direito():
    r = node("""
let perdeu = 0, jogos = 0;
(function joga(b, vez) {
  const v = M.venceuVelha(b);
  if (v) { jogos++; if (v === 'X') perdeu++; return; }
  if (vez === 'X') { b.forEach((x, i) => { if (!x) { const n = b.slice(); n[i] = 'X'; joga(n, 'O'); } }); return; }
  const i = M.jogadaVelha(b, 'O', 'X', 1, () => 0.3);
  const n = b.slice(); n[i] = 'O'; joga(n, 'X');
})(Array(9).fill(''), 'X');
console.log(JSON.stringify([jogos > 50, perdeu]));
""")
    assert r == [True, 0]


def test_quatro_em_linha_ganha_quando_pode_e_tapa_o_adversario():
    r = node("""
let g = M.tabuleiro4();
[0, 1, 2].forEach(c => { g = M.soltar4(g, c, 'v').g; });
const tapa = M.jogada4(g, 'a', 'v', 3, () => 0);
const ganha = M.jogada4(g, 'v', 'a', 3, () => 0);
console.log(JSON.stringify([tapa, ganha, !!M.linhaDe4(M.soltar4(g, 3, 'v').g, 'v')]));
""")
    assert r == [3, 3, True]


@pytest.mark.parametrize("tam,vazios", [(4, 8), (6, 18), (9, 45)])
def test_sudoku_tem_uma_resposta_so(tam, vazios):
    r = node(f"""
let a = 42; const rng = () => ((a = (a * 16807) % 2147483647) / 2147483647);
const s = M.sudoku({tam}, {vazios}, rng);
const unico = M.contarSudoku(s.grade.map(l => l.slice()), {tam}, 2);
const ok = s.resposta.every((l, r) => new Set(l).size === {tam} && new Set(s.resposta.map(x => x[r])).size === {tam});
const bate = s.grade.every((l, r) => l.every((v, c) => !v || v === s.resposta[r][c]));
console.log(JSON.stringify([unico, ok, bate, s.grade.flat().filter(v => !v).length]));
""")
    assert r[:3] == [1, True, True]
    assert r[3] >= vazios - 6, "poucas casas vazias: o sudoku ficou fácil demais"


def test_cruzadinha_cruza_letras_iguais_sem_grudar_palavras():
    r = node("""
const itens = ['GATO','SAPO','PATO','BOLA','LUA','CASA','RATO','LOBO','SOPA','VACA','FOCA','MAPA'].map(p => ({ palavra: p, dica: p }));
let a = 7; const rng = () => ((a = (a * 16807) % 2147483647) / 2147483647);
const erros = [], tamanhos = [];
for (let n = 0; n < 40; n++) {
  const c = M.cruzadinha(itens, 6, rng);
  tamanhos.push(c.palavras.length);
  const g = {};
  c.palavras.forEach(p => [...p.palavra].forEach((l, k) => {
    const id = (p.r + (p.h ? 0 : k)) + ',' + (p.c + (p.h ? k : 0));
    if (g[id] && g[id] !== l) erros.push('letra diferente ' + id);
    g[id] = l;
  }));
  // cada sequência de 2 ou mais casas, na horizontal e na vertical, tem de ser uma das palavras
  [true, false].forEach(h => {
    for (let i = 0; i < (h ? c.linhas : c.colunas); i++) {
      let s = '';
      for (let j = 0; j <= (h ? c.colunas : c.linhas); j++) {
        const l = g[h ? i + ',' + j : j + ',' + i];
        if (l) s += l; else { if (s.length > 1 && !c.palavras.some(p => p.h === h && p.palavra === s)) erros.push(s); s = ''; }
      }
    }
  });
}
console.log(JSON.stringify({ erros, min: Math.min(...tamanhos) }));
""")
    assert r["erros"] == []
    assert r["min"] >= 3


def test_caca_palavras_esconde_todas_as_palavras():
    r = node("""
const palavras = ['GATO', 'SAPO', 'LUA', 'PEIXE'];
let a = 11; const rng = () => ((a = (a * 16807) % 2147483647) / 2147483647);
const achou = [];
for (let n = 0; n < 30; n++) {
  const c = M.caca(palavras, 8, [[0, 1], [1, 0], [1, 1]], rng);
  achou.push(c.posicoes.every(p => M.lerReta(c.grade, p.r0, p.c0, p.r1, p.c1) === p.palavra) && c.posicoes.length === 4);
}
console.log(JSON.stringify([achou.every(Boolean), M.lerReta([['a','b'],['c','d']], 0, 0, 1, 0)]));
""")
    assert r == [True, "ac"]


def test_tangram_as_figuras_usam_pecas_de_verdade_sem_sobrepor():
    r = node("""
const R = {};
Object.entries(M.FIGURAS_TANGRAM).forEach(([id, f]) => {
  const problemas = [];
  f.pecas.forEach(([tipo, pts], i) => {
    const cabe = [0,1,2,3,4,5,6,7].some(k => M.mesmaPosicao(M.girarPontos(M.PECAS_TANGRAM[tipo], k), pts));
    if (!cabe) problemas.push('peça ' + i + ' não é a ' + tipo);
  });
  for (let x = -3; x <= 12; x += 0.137) for (let y = -1; y <= 13; y += 0.141) {
    if (f.pecas.filter(([, pts]) => M.dentro([x, y], pts)).length > 1) { problemas.push('sobrepõe em ' + x.toFixed(1) + ',' + y.toFixed(1)); y = 99; x = 99; }
  }
  R[id] = problemas;
});
const usados = M.FIGURAS_TANGRAM.quadrado.pecas.map(([t]) => t).sort().join('');
const area = M.FIGURAS_TANGRAM.quadrado.pecas.reduce((s, [, p]) => s + M.areaPoligono(p), 0);
console.log(JSON.stringify({ R, usados, area }));
""")
    assert all(not v for v in r["R"].values()), r["R"]
    assert r["usados"] == "GGLMPPQ" and r["area"] == pytest.approx(64)


def test_gira_e_encaixa_figuras_com_lado():
    r = node("""
console.log(JSON.stringify(Object.fromEntries(Object.entries(M.FORMAS).map(([k, v]) => [k, M.quiral(v)]))));
""")
    assert all(r[k] for k in ("L4", "S4", "F5", "L5", "N5", "P5", "Y5"))
    assert not any(r[k] for k in ("L3", "T4", "I3", "Q4", "I4"))


def test_robo_anda_vira_e_bate():
    r = node("""
const m = M.lerMapa(['>..#', '##.#', '##.*']);
const certo = M.rodarRobo(m, [{ c: 'A', n: 2 }, { c: 'D' }, { c: 'A', n: 2 }, { c: 'E' }, { c: 'A' }]);
const bate = M.rodarRobo(m, [{ c: 'A', n: 3 }]);
const parou = M.rodarRobo(m, [{ c: 'A' }]);
console.log(JSON.stringify([certo.fim, bate.fim, parou.fim]));
""")
    assert r == ["chegou", "bateu", "parou"]


def test_todo_mapa_do_programar_tem_solucao():
    r = node("""
const ruins = [];
M.MAPAS_ROBO.forEach((fase, f) => fase.forEach((x, i) => {
  const blocos = M.lerPrograma(x.sol);
  const fim = M.rodarRobo(M.lerMapa(x.mapa), blocos, f > 0).fim;
  // o app aceita até 10 blocos; e da fase 2 em diante, sem repetir não dá
  if (fim !== 'chegou' || blocos.length > 10) ruins.push([f, i, fim, blocos.length]);
}));
console.log(JSON.stringify([M.MAPAS_ROBO.map(f => f.length), ruins]));
""")
    assert r == [[4, 3, 3], []]


def test_cada_figura_escondida_tem_uma_resposta_so():
    r = node("""
const ruins = [];
M.FIGURAS_NONO.forEach((fase, f) => fase.forEach((x, i) => {
  const g = x.g.map(l => [...l].map(ch => ch === '#' ? 1 : 0)), n = g.length;
  const linhas = Array.from({ length: 1 << n }, (_, m) => Array.from({ length: n }, (_, k) => (m >> k) & 1));
  const igual = (a, b) => a.join() === b.join();
  const porLinha = g.map(l => linhas.filter(c => igual(M.pistas(c), M.pistas(l))));
  let achadas = 0;
  (function montar(feitas) {
    if (achadas > 1) return;
    if (feitas.length === n) { if (g.every((_, c) => igual(M.pistas(M.coluna(feitas, c)), M.pistas(M.coluna(g, c))))) achadas++; return; }
    porLinha[feitas.length].forEach(l => montar(feitas.concat([l])));
  })([]);
  if (achadas !== 1 || x.g.some(l => l.length !== n) || x.nome.length !== 3) ruins.push([f, i, x.nome[0], achadas]);
}));
console.log(JSON.stringify([M.FIGURAS_NONO.map(f => f.length), ruins]));
""")
    assert r == [[4, 4, 4], []]


def test_quadrado_magico_fecha_a_soma_e_da_para_achar_sem_chutar():
    r = node("""
const linhas = [[0,1,2],[3,4,5],[6,7,8],[0,3,6],[1,4,7],[2,5,8],[0,4,8],[2,4,6]];
const ruins = [];
for (let nivel = 0; nivel < 3; nivel++) for (let k = 0; k < 300; k++) {
  const q = M.quadradoMagico(nivel);
  const soma = linhas.every(l => l.reduce((s, i) => s + q.resposta[i], 0) === q.soma);
  const achou = M.completaPorLinhas(q.grade, q.soma).join() === q.resposta.join();
  const vazias = q.grade.filter(v => !v).length;
  const faltam = q.resposta.filter((v, i) => !q.grade[i]).every(v => q.fichas.includes(v));
  const linhaCheia = q.mostraSoma || linhas.some(l => l.every(i => q.grade[i]));
  if (!(soma && achou && vazias === 3 + nivel && faltam && linhaCheia && new Set(q.resposta).size === 9)) ruins.push({ nivel, q });
}
console.log(JSON.stringify(ruins.slice(0, 2)));
""")
    assert r == []


def test_enigma_tem_uma_resposta_so_e_nenhuma_pista_sobrando():
    r = node("""
const ruins = [];
for (const [n, tipos] of [[3, 1], [3, 2], [4, 2]]) for (let k = 0; k < 60; k++) {
  const e = M.enigma(n, tipos);
  const res = M.respostasDoEnigma(e.pistas, n, tipos);
  const unica = res.length === 1 && JSON.stringify(res[0]) === JSON.stringify(e.solucao);
  const semSobra = e.pistas.every((_, i) => M.respostasDoEnigma(e.pistas.filter((__, k2) => k2 !== i), n, tipos).length > 1);
  if (!unica || !semSobra || e.pistas.filter(x => x.t === 'tem').length > 1) ruins.push({ n, tipos, e });
}
console.log(JSON.stringify(ruins.slice(0, 2)));
""")
    assert r == []


def test_todo_problema_de_xeque_mate_tem_mate_em_um():
    r = node("""
const ruins = [];
M.MATES_EM_1.forEach((nivel, n) => nivel.forEach(fen => [fen, M.espelharFEN(fen)].forEach(f => {
  const e = M.deFen(f);
  const reis = e.b.filter(p => p === 'K').length === 1 && e.b.filter(p => p === 'k').length === 1;
  if (!reis || M.emXeque(Object.assign({}, e, { vez: 'b' })) || M.emXeque(e) || !M.matesEm1(e).length) ruins.push([n, f]);
})));
console.log(JSON.stringify([ruins, M.MATES_EM_1.map(n => n.length)]));
""")
    assert r == [[], [6, 6, 6]]
