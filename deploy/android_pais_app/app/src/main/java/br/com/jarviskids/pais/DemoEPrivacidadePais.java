package br.com.jarviskids.pais;

import android.content.Context;
import android.text.TextUtils;

import java.io.BufferedReader;
import java.io.InputStream;
import java.io.InputStreamReader;
import java.nio.charset.StandardCharsets;

/**
 * Modo Demonstração Interativo + Política de Privacidade 100% Offline para o Lumi Pais.
 *
 * Permite que os pais explorem o painel antes de parear o celular da criança e garante que
 * a revisão da Google Play consiga testar todas as funcionalidades e ler a política de
 * privacidade sem precisar de um segundo aparelho na mesma rede Wi-Fi.
 */
public final class DemoEPrivacidadePais {

    private static final String LINK_PUBLICO_PAIS =
            "https://github.com/zetra-mini/O.S-EDUCATIVO-PARA-CRIAN-AS/blob/main/docs/privacidade-lumi-pais.md";
    private static final String LINK_PUBLICO_TERMOS =
            "https://github.com/zetra-mini/O.S-EDUCATIVO-PARA-CRIAN-AS/blob/main/docs/termos-de-uso.md";

    private DemoEPrivacidadePais() {}

    public static String construirHtmlPrivacidade(Context ctx) {
        StringBuilder corpo = new StringBuilder();
        try {
            InputStream is = ctx.getAssets().open("privacidade-lumi-pais.md");
            BufferedReader br = new BufferedReader(new InputStreamReader(is, StandardCharsets.UTF_8));
            String linha;
            boolean emLista = false;
            while ((linha = br.readLine()) != null) {
                String s = linha.trim();
                if (s.startsWith("# ")) {
                    if (emLista) { corpo.append("</ul>"); emLista = false; }
                    corpo.append("<h1>").append(esc(s.substring(2))).append("</h1>");
                } else if (s.startsWith("## ")) {
                    if (emLista) { corpo.append("</ul>"); emLista = false; }
                    corpo.append("<h2>").append(esc(s.substring(3))).append("</h2>");
                } else if (s.startsWith("### ")) {
                    if (emLista) { corpo.append("</ul>"); emLista = false; }
                    corpo.append("<h3>").append(esc(s.substring(4))).append("</h3>");
                } else if (s.startsWith("- ") || s.startsWith("* ")) {
                    if (!emLista) { corpo.append("<ul>"); emLista = true; }
                    corpo.append("<li>").append(formatarNegrito(esc(s.substring(2)))).append("</li>");
                } else if (s.isEmpty()) {
                    if (emLista) { corpo.append("</ul>"); emLista = false; }
                } else {
                    if (emLista) { corpo.append("</ul>"); emLista = false; }
                    corpo.append("<p>").append(formatarNegrito(esc(s))).append("</p>");
                }
            }
            if (emLista) corpo.append("</ul>");
            br.close();
        } catch (Exception e) {
            corpo.append("<h1>Política de Privacidade — Nobi Pais</h1>")
                    .append("<p>O Nobi Pais não exige cadastro nem coleta dados pessoais em servidores externos. ")
                    .append("Toda a comunicação com o aparelho da criança acontece na rede local com criptografia.</p>");
        }

        return "<!DOCTYPE html><html lang='pt-BR'><head><meta charset='utf-8'>"
                + "<meta name='viewport' content='width=device-width,initial-scale=1'>"
                + "<style>" + CorDoSistema.css(ctx)
                + "*{box-sizing:border-box;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;}"
                + "body{margin:0;background:var(--t-poco, #0f172a);color:#e2e8f0;padding:16px;line-height:1.55;}"
                + "h1{color:var(--t-claro, #7dd3fc);font-size:20px;}h2{color:#fde68a;font-size:16px;margin-top:20px;}"
                + "h3{color:var(--t-clarinho, #bae6fd);font-size:14px;}a{color:var(--t-claro, #7dd3fc);}"
                + ".btn{display:inline-block;padding:10px 16px;border-radius:10px;background:var(--t-cor, #1d4ed8);color:#fff;font-weight:800;border:none;font-size:14px;margin-bottom:12px;cursor:pointer;}"
                + "</style></head><body>"
                + "<button class='btn' onclick='JarvisPaisBridge.abrirSeletorDispositivos()'>← Voltar ao Nobi Pais</button>"
                + corpo.toString()
                + "<hr style='border-color:var(--t-cartao2, #1e293b);margin:20px 0;'>"
                + "<p style='font-size:12px;color:var(--t-apoio, #94a3b8);'>Versão pública: <a href='" + LINK_PUBLICO_PAIS + "'>Política de Privacidade</a> · <a href='" + LINK_PUBLICO_TERMOS + "'>Termos de Uso</a></p>"
                + "</body></html>";
    }

    public static String construirHtmlDemonstracao(Context ctx) {
        return "<!DOCTYPE html><html lang='pt-BR'><head><meta charset='utf-8'>"
                + "<meta name='viewport' content='width=device-width,initial-scale=1'>"
                + "<style>" + CorDoSistema.css(ctx)
                + "*{box-sizing:border-box;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;}"
                + "body{margin:0;background:var(--t-breu, #060d1f);color:#e2e8f0;padding:14px;}"
                + ".banner{background:var(--t-cartao2, #1e3a8a);border:1.5px solid var(--t-destaque, #38bdf8);border-radius:14px;padding:12px;margin-bottom:14px;font-size:13px;line-height:1.4;}"
                + ".card{background:var(--t-poco, #0c172e);border:1.5px solid var(--t-linha, #1e3a5f);border-radius:16px;padding:15px;margin-bottom:14px;}"
                + ".title{font-size:16px;font-weight:800;color:var(--t-destaque, #38bdf8);margin:0 0 8px 0;}"
                + ".muted{font-size:13px;color:var(--t-apoio, #94a3b8);line-height:1.45;margin:0 0 10px 0;}"
                + ".btn{padding:11px 14px;border:none;border-radius:11px;font-size:14px;font-weight:800;color:#fff;cursor:pointer;}"
                + ".btn-pri{background:var(--t-cor, #0284c7);}.btn-ok{background:#15803d;}.btn-sec{background:var(--t-toque, #334155);}"
                + ".row{display:flex;gap:8px;flex-wrap:wrap;}"
                + ".item{background:var(--t-noite, #071120);border:1px solid var(--t-linha, #1e3a5f);border-radius:12px;padding:10px 12px;margin-bottom:8px;display:flex;justify-content:space-between;align-items:center;gap:8px;}"
                + "input,select{width:100%;padding:10px;border-radius:10px;border:1.5px solid var(--t-linha, #334155);background:var(--t-noite, #071120);color:#fff;font-size:14px;margin-bottom:8px;}"
                + ".toast{position:fixed;bottom:16px;left:16px;right:16px;background:#0f766e;color:#fff;padding:12px;border-radius:12px;font-weight:800;text-align:center;display:none;}"
                + "</style></head><body>"
                + "<div class='banner'><b>🧪 Modo Demonstração Interativo</b><br>"
                + "Explore os controles parentais abaixo sem precisar de outro aparelho. Para controlar ao vivo, instale o <b>Nobi Kids</b> no celular da criança no mesmo Wi-Fi.<br>"
                + "<div class='row' style='margin-top:8px;'>"
                + "<button class='btn btn-sec' onclick='JarvisPaisBridge.abrirSeletorDispositivos()'>← Conectar Aparelho Real</button>"
                + "<button class='btn btn-sec' onclick='JarvisPaisBridge.abrirPoliticaPrivacidade()'>📄 Política de Privacidade</button>"
                + "</div></div>"
                + "<div class='card'><div class='title'>👧 Resumo da Criança (Exemplo: Léo · 5 anos)</div>"
                + "<div class='row'><div class='item' style='flex:1;'>⭐ <b id='dm-stars'>42</b> estrelas</div>"
                + "<div class='item' style='flex:1;'>📚 <b id='dm-books'>2</b> livros hoje</div>"
                + "<div class='item' style='flex:1;'>📺 <b id='dm-mins'>20</b> min desenho</div></div>"
                + "<div class='row'><button class='btn btn-ok' style='flex:1;' onclick='addTempo(15)'>+15 min Desenho</button>"
                + "<button class='btn btn-pri' style='flex:1;' onclick='aviso(\"🍽️ Pausa para refeição enviada na demonstração!\")'>🍽️ Hora da Refeição</button></div></div>"
                + "<div class='card'><div class='title'>🎯 Missões & Rotina da Família</div>"
                + "<p class='muted'>Crie tarefas educativas e aprove quando a criança concluir:</p>"
                + "<div id='dm-missoes'></div>"
                + "<input id='dm-nova' placeholder='Nova missão (ex.: Guardar os brinquedos)' />"
                + "<button class='btn btn-pri' style='width:100%;' onclick='criarMissao()'>➕ Adicionar Missão</button></div>"
                + "<div class='card'><div class='title'>🎬 Divisão Saudável (YouTube Kids & Netflix)</div>"
                + "<select onchange='aviso(\"Modo de divisão atualizado: \"+this.options[this.selectedIndex].text)'>"
                + "<option>Livre: a criança escolhe entre os apps liberados</option>"
                + "<option selected>Dividir: metade no YouTube Kids, metade na Netflix</option>"
                + "<option>Alternar: uma sessão YouTube Kids, próxima Netflix</option></select>"
                + "<div class='muted' style='margin:0;'>✅ Exigir ouvir a historinha até o fim antes de liberar desenho: <b>Ativo</b></div></div>"
                + "<div class='card'><div class='title'>⭐ Plano Pais PRO · Google Play</div>"
                + "<p class='muted'>IA 100% local sempre grátis. No Pais PRO: missões ilimitadas, trava de tela até aprovação, múltiplos filhos e resumo no WhatsApp (7 dias grátis).</p>"
                + "<div class='row'>"
                + "<button id='dm-play-m' class='btn btn-pri' style='flex:1;' onclick='JarvisPaisBridge.assinarPlanoPlay(\"lumi_pais_pro_mensal\")'>⭐ Mensal · R$ 24,90/mês</button>"
                + "<button id='dm-play-a' class='btn btn-ok' style='flex:1;' onclick='JarvisPaisBridge.assinarPlanoPlay(\"lumi_pais_pro_anual\")'>🏆 Anual · R$ 179,00/ano</button>"
                + "</div>"
                + "<div class='row' style='margin-top:8px;'>"
                + "<button class='btn btn-sec' style='flex:1;' onclick='JarvisPaisBridge.restaurarAssinaturaPlay()'>🔄 Restaurar compra</button>"
                + "<button class='btn btn-sec' style='flex:1;' onclick='JarvisPaisBridge.gerenciarAssinaturaPlay()'>⚙️ Gerenciar na Play Store</button>"
                + "</div></div>"
                + "<div id='dm-toast' class='toast'></div>"
                + "<script>"
                + "var missoes=[{t:'📚 Ler 1 historinha com o Nobi',ok:true},{t:'🧸 Guardar os brinquedos no baú',ok:false},{t:'🦷 Escovar os dentinhos',ok:false}];"
                + "function aviso(m){var el=document.getElementById('dm-toast');el.textContent=m;el.style.display='block';setTimeout(function(){el.style.display='none';},2400);}"
                + "function addTempo(n){var e=document.getElementById('dm-mins');e.textContent=(parseInt(e.textContent,10)+n);aviso('🎬 +'+n+' min liberados na demonstração!');}"
                + "function render(){var b=document.getElementById('dm-missoes');b.innerHTML=missoes.map(function(m,i){"
                + "return '<div class=\"item\"><span>'+(m.ok?'✅ ':'⏳ ')+m.t+'</span>'+"
                + "(m.ok?'<span style=\"color:#4ade80;font-size:12px;font-weight:800;\">Concluída</span>':'<button class=\"btn btn-ok\" style=\"padding:6px 10px;font-size:12px;\" onclick=\"aprovar('+i+')\">Aprovar</button>')+'</div>';}).join('');}"
                + "function aprovar(i){missoes[i].ok=true;var s=document.getElementById('dm-stars');s.textContent=parseInt(s.textContent,10)+5;render();aviso('🎉 Missão aprovada! +5 estrelas');}"
                + "function criarMissao(){var i=document.getElementById('dm-nova');var v=i.value.trim();if(!v)return;missoes.push({t:'⭐ '+v,ok:false});i.value='';render();aviso('✅ Missão adicionada!');}"
                + "function syncPlay(){try{var st=JSON.parse(JarvisPaisBridge.getStatusAssinaturaPlay()||'{}');"
                + "if(st.preco_mensal)document.getElementById('dm-play-m').textContent='⭐ Mensal · '+st.preco_mensal;"
                + "if(st.preco_anual)document.getElementById('dm-play-a').textContent='🏆 Anual · '+st.preco_anual;}catch(e){}}"
                + "window.onLumiPlayBillingUpdate=function(j,ev,msg){syncPlay();if(msg)aviso(msg);};"
                + "render();syncPlay();"
                + "</script></body></html>";
    }

    private static String esc(String s) {
        return TextUtils.htmlEncode(s != null ? s : "");
    }

    private static String formatarNegrito(String htmlEscapado) {
        return htmlEscapado.replaceAll("\\*\\*(.+?)\\*\\*", "<b>$1</b>")
                .replaceAll("`(.+?)`", "<code>$1</code>");
    }
}
