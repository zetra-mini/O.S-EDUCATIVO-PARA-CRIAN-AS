/* TELA 02 — LOJA DO TESOURO & ARMÁRIO DO JARVIS */
(function (global) {
  'use strict';
  const Core = global.JarvisMobileCore;
  const Screens = global.JarvisMobileScreens || (global.JarvisMobileScreens = {});

  Screens.loja = {
    id: 'loja',
    mount(container) {
      let aba = 'armario';
      let saldo = 20;

      const body = Core.renderSubScreen(container, {
        title: 'Loja',
        badge: '🪙 20',
        bodyHtml: `
          <div class="jk-tabs">
            <button type="button" id="jk-tab-armario" class="jk-tab-btn active">👕 Armário</button>
            <button type="button" id="jk-tab-real" class="jk-tab-btn">🎁 Tesouro Real</button>
          </div>
          <button type="button" id="jk-btn-unequip" class="jk-btn-3d jk-btn-berry" style="min-height:56px; font-size:1rem;">
            🚫 Tirar Acessórios do Jarvis
          </button>
          <div id="jk-loja-grid" class="jk-grid-2"></div>
        `,
      });

      const grid = body.querySelector('#jk-loja-grid');
      const tabArm = body.querySelector('#jk-tab-armario');
      const tabReal = body.querySelector('#jk-tab-real');
      const unequipBtn = body.querySelector('#jk-btn-unequip');

      const updateBadge = (val) => {
        saldo = Number(val) || 0;
        const b = container.querySelector('.jk-topbar .jk-pill-sun');
        if (b) b.textContent = `🪙 ${saldo}`;
      };

      const carregar = async () => {
        const st = await Core.apiGet('/api/fichas/status', { saldo });
        updateBadge(st.saldo ?? saldo);

        if (aba === 'armario') {
          unequipBtn.style.display = 'inline-flex';
          const data = await Core.apiGet('/api/pet/acessorios', { acessorios: [] });
          const lista = (data.acessorios || []).slice(0, 8);
          if (!lista.length) {
            grid.innerHTML = '<div class="jk-card" style="grid-column:span 2;">Nenhum item no armário ainda.</div>';
            return;
          }
          grid.innerHTML = lista.map((it) => `
            <button type="button" class="jk-tile-btn" data-buy="${Core.esc(it.id)}" data-owned="${it.desbloqueado || it.comprado ? 1 : 0}">
              <span class="jk-tile-icon">${Core.esc(it.icone || '👑')}</span>
              <span>${Core.esc(it.nome)}</span>
              <span class="jk-pill jk-pill-sun" style="min-height:32px; font-size:0.85rem;">
                ${(it.desbloqueado || it.comprado) ? (it.equipado ? '✅ Vestido' : '👕 Vestir') : `🪙 ${it.preco || 5}`}
              </span>
            </button>
          `).join('');
        } else {
          unequipBtn.style.display = 'none';
          const data = await Core.apiGet('/api/fichas/loja', []);
          const rawItens = Array.isArray(data) ? data : (data.recompensas || data.itens || []);
          const itens = rawItens.length ? rawItens : [
            { id: 'sorvete', nome: 'Sorvete', icone: '🍦', custo: 10 },
            { id: 'parque', nome: 'Parque', icone: '🏞️', custo: 15 },
          ];
          grid.innerHTML = itens.map((it) => `
            <button type="button" class="jk-tile-btn" data-redeem="${Core.esc(it.id)}">
              <span class="jk-tile-icon">${Core.esc(it.icone || '🎁')}</span>
              <span>${Core.esc(it.nome)}</span>
              <span class="jk-pill jk-pill-sun" style="min-height:32px; font-size:0.85rem;">🪙 ${it.custo || it.preco || 10}</span>
            </button>
          `).join('');
        }
      };

      tabArm.addEventListener('click', () => {
        Core.vibrate(20);
        aba = 'armario';
        tabArm.classList.add('active');
        tabReal.classList.remove('active');
        carregar();
      });

      tabReal.addEventListener('click', () => {
        Core.vibrate(20);
        aba = 'real';
        tabReal.classList.add('active');
        tabArm.classList.remove('active');
        carregar();
      });

      unequipBtn.addEventListener('click', async () => {
        Core.vibrate(25);
        await Core.apiPost('/api/pet/acessorios/desequipar', {});
        Core.toast('Acessórios removidos!');
        carregar();
      });

      grid.addEventListener('click', async (ev) => {
        const b = ev.target.closest('button');
        if (!b) return;
        Core.vibrate(30);
        if (b.dataset.buy) {
          const id = b.dataset.buy;
          if (b.dataset.owned === '1') {
            await Core.apiPost('/api/pet/acessorios/equipar', { id });
            Core.toast('Equipado no Jarvis!');
          } else {
            const r = await Core.apiPost('/api/pet/acessorios/comprar', { id });
            Core.toast(r.mensagem || 'Item comprado!');
          }
          carregar();
        } else if (b.dataset.redeem) {
          const r = await Core.apiPost('/api/fichas/resgatar', { item_id: b.dataset.redeem });
          Core.toast(r.mensagem || 'Pedido enviado aos pais!');
          carregar();
        }
      });

      carregar();
    },
    unmount() {},
  };
})(window);
