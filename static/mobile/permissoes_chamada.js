/*
 * Câmera e microfone das chamadas da família (fonte única: tela da criança e Painel dos Pais).
 * Quem LIBERA são os pais, no Painel aberto no aparelho da criança. Aqui só se LÊ o que já está
 * liberado, sem abrir pergunta nenhuma: a tela da criança nunca pergunta nada.
 *   LumiPermissoes.ler()      -> { camera, microfone }
 *   LumiPermissoes.informar() -> lê e conta ao Lumi (o Painel de fora de casa mostra o que falta)
 */
(function () {
  'use strict';

  async function ler() {
    const a = window.AndroidOS;
    if (a && typeof a.permissoesDaChamada === 'function') {
      try {
        const p = JSON.parse(a.permissoesDaChamada());
        return { camera: !!p.camera, microfone: !!p.microfone };
      } catch (e) { /* cai para o navegador */ }
    }
    if (!navigator.permissions || !navigator.permissions.query) return { camera: false, microfone: false };
    const consulta = async nome => {
      try { return (await navigator.permissions.query({ name: nome })).state === 'granted'; } catch (e) { return false; }
    };
    const [camera, microfone] = await Promise.all([consulta('camera'), consulta('microphone')]);
    return { camera, microfone };
  }

  async function informar() {
    const p = await ler();
    try {
      await fetch('/api/familia/aparelho', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(p) });
    } catch (e) { /* sem servidor agora: conta na próxima vez */ }
    return p;
  }

  window.LumiPermissoes = { ler, informar };
})();
