package br.com.jarviskids.pais;

import android.app.Activity;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.net.Uri;
import android.os.Handler;
import android.os.Looper;

import com.android.billingclient.api.AcknowledgePurchaseParams;
import com.android.billingclient.api.BillingClient;
import com.android.billingclient.api.BillingClientStateListener;
import com.android.billingclient.api.BillingFlowParams;
import com.android.billingclient.api.BillingResult;
import com.android.billingclient.api.PendingPurchasesParams;
import com.android.billingclient.api.ProductDetails;
import com.android.billingclient.api.Purchase;
import com.android.billingclient.api.PurchasesUpdatedListener;
import com.android.billingclient.api.QueryProductDetailsParams;
import com.android.billingclient.api.QueryPurchasesParams;

import org.json.JSONObject;

import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

/**
 * Gerenciador oficial de Assinaturas Google Play Billing v7 para o Lumi Pais.
 *
 * Produtos a criar no Google Play Console (Monetização -> Assinaturas):
 * - lumi_pais_pro_mensal (ex.: R$ 24,90/mês com oferta base de 7 dias grátis)
 * - lumi_pais_pro_anual  (ex.: R$ 179,00/ano com oferta base de 7 dias grátis)
 *
 * Produto de COMPRA ÚNICA (Monetização -> Produtos no app), sem assinatura:
 * - lumi_pais_pro_vitalicio (ex.: R$ 299,90 uma vez só; não consumível — vale para sempre)
 */
public final class PlayBillingManager implements PurchasesUpdatedListener {

    public static final String SKU_MENSAL = "lumi_pais_pro_mensal";
    public static final String SKU_ANUAL = "lumi_pais_pro_anual";
    public static final String SKU_VITALICIO = "lumi_pais_pro_vitalicio";

    private static final String PREFS = "LumiPlayBillingPrefs";
    private static final String KEY_PRO_ATIVO = "play_pro_ativo";
    private static final String KEY_PRODUTO = "play_produto";
    private static final String KEY_ORDER_ID = "play_order_id";
    private static final String KEY_TOKEN = "play_purchase_token";
    // Recibo assinado pela Google Play: o Lumi da criança confere a assinatura antes de liberar o PRO
    private static final String KEY_RECIBO = "play_recibo_json";
    private static final String KEY_ASSINATURA = "play_recibo_assinatura";

    public interface Listener {
        void onBillingAtualizado(String statusJson, String evento, String mensagem);
    }

    private final Context appCtx;
    private final Listener listener;
    private final Handler mainHandler = new Handler(Looper.getMainLooper());
    private BillingClient billingClient;
    private volatile boolean conectado = false;
    private final Map<String, ProductDetails> produtos = new HashMap<String, ProductDetails>();

    public PlayBillingManager(Context context, Listener listener) {
        this.appCtx = context.getApplicationContext();
        this.listener = listener;
        inicializar();
    }

    private void inicializar() {
        try {
            PendingPurchasesParams pending = PendingPurchasesParams.newBuilder()
                    .enableOneTimeProducts()
                    .enablePrepaidPlans()
                    .build();
            billingClient = BillingClient.newBuilder(appCtx)
                    .setListener(this)
                    .enablePendingPurchases(pending)
                    .build();
            conectar();
        } catch (Exception ignored) {
        }
    }

    public void conectar() {
        if (billingClient == null) return;
        if (billingClient.isReady()) {
            conectado = true;
            consultarProdutos();
            restaurarCompras(false);
            return;
        }
        try {
            billingClient.startConnection(new BillingClientStateListener() {
                @Override
                public void onBillingSetupFinished(BillingResult result) {
                    if (result != null && result.getResponseCode() == BillingClient.BillingResponseCode.OK) {
                        conectado = true;
                        consultarProdutos();
                        restaurarCompras(false);
                    } else {
                        conectado = false;
                        notificar("erro_conexao", "Google Play Billing indisponível neste momento.");
                    }
                }

                @Override
                public void onBillingServiceDisconnected() {
                    conectado = false;
                }
            });
        } catch (Exception ignored) {
        }
    }

    private void consultarProdutos() {
        if (billingClient == null || !billingClient.isReady()) return;
        List<QueryProductDetailsParams.Product> lista = new ArrayList<QueryProductDetailsParams.Product>();
        lista.add(QueryProductDetailsParams.Product.newBuilder()
                .setProductId(SKU_MENSAL)
                .setProductType(BillingClient.ProductType.SUBS)
                .build());
        lista.add(QueryProductDetailsParams.Product.newBuilder()
                .setProductId(SKU_ANUAL)
                .setProductType(BillingClient.ProductType.SUBS)
                .build());

        consultarLista(lista);

        // Vitalício é um produto de compra única (INAPP): consulta separada da assinatura
        List<QueryProductDetailsParams.Product> unico = new ArrayList<QueryProductDetailsParams.Product>();
        unico.add(QueryProductDetailsParams.Product.newBuilder()
                .setProductId(SKU_VITALICIO)
                .setProductType(BillingClient.ProductType.INAPP)
                .build());
        consultarLista(unico);
    }

    private void consultarLista(List<QueryProductDetailsParams.Product> lista) {
        QueryProductDetailsParams params = QueryProductDetailsParams.newBuilder()
                .setProductList(lista)
                .build();
        billingClient.queryProductDetailsAsync(params, (billingResult, productDetailsList) -> {
            if (billingResult.getResponseCode() == BillingClient.BillingResponseCode.OK && productDetailsList != null) {
                synchronized (produtos) {
                    for (ProductDetails pd : productDetailsList) {
                        produtos.put(pd.getProductId(), pd);
                    }
                }
                notificar("produtos_prontos", "");
            }
        });
    }

    public void restaurarCompras(final boolean avisarUsuario) {
        if (billingClient == null || !billingClient.isReady()) {
            conectar();
            if (avisarUsuario) {
                notificar("conectando", "Conectando à Google Play...");
            }
            return;
        }
        // Primeiro a compra única (vitalício); se não houver, as assinaturas.
        // Antes só consultava assinaturas e apagaria um vitalício já pago.
        consultarCompras(BillingClient.ProductType.INAPP, (okUnico, vitalicio) -> {
            if (vitalicio != null) {
                confirmarCompraSeNecessario(vitalicio);
                salvarEstadoCompra(true, SKU_VITALICIO, vitalicio);
                notificar("assinatura_ativa", "Pais PRO Vitalício confirmado pela Google Play!");
                return;
            }
            consultarCompras(BillingClient.ProductType.SUBS, (okSubs, ativa) -> {
                if (!okUnico || !okSubs) {
                    // Não dá para saber agora: mantém o que estava salvo (sem perder compra por falha de rede)
                    if (avisarUsuario) {
                        notificar("erro_restaurar", "Não foi possível consultar suas compras na Google Play.");
                    }
                    return;
                }
                if (ativa != null) {
                    confirmarCompraSeNecessario(ativa);
                    salvarEstadoCompra(true, extrairProduto(ativa), ativa);
                    notificar("assinatura_ativa", "Assinatura Pais PRO confirmada pela Google Play!");
                } else {
                    salvarEstadoCompra(false, "", null);
                    if (avisarUsuario) {
                        notificar("sem_assinatura", "Nenhuma compra ou assinatura ativa encontrada nesta conta Google.");
                    } else {
                        notificar("status_atualizado", "");
                    }
                }
            });
        });
    }

    private interface RespostaCompras {
        void pronto(boolean ok, Purchase comprada);
    }

    private void consultarCompras(String tipo, final RespostaCompras resposta) {
        QueryPurchasesParams params = QueryPurchasesParams.newBuilder()
                .setProductType(tipo)
                .build();
        billingClient.queryPurchasesAsync(params, (billingResult, purchasesList) -> {
            boolean ok = billingResult.getResponseCode() == BillingClient.BillingResponseCode.OK;
            Purchase achada = null;
            if (ok && purchasesList != null) {
                for (Purchase p : purchasesList) {
                    if (p.getPurchaseState() != Purchase.PurchaseState.PURCHASED) continue;
                    if (BillingClient.ProductType.INAPP.equals(tipo)
                            && (p.getProducts() == null || !p.getProducts().contains(SKU_VITALICIO))) continue;
                    achada = p;
                    break;
                }
            }
            resposta.pronto(ok, achada);
        });
    }

    public void iniciarAssinatura(Activity activity, String productId) {
        if (activity == null) return;
        final String sku = SKU_VITALICIO.equals(productId) ? SKU_VITALICIO
                : (SKU_ANUAL.equals(productId) ? SKU_ANUAL : SKU_MENSAL);
        if (billingClient == null || !billingClient.isReady()) {
            conectar();
            notificar("erro_compra", "Conectando à Google Play. Tente novamente em 2 segundos.");
            return;
        }
        ProductDetails pd;
        synchronized (produtos) {
            pd = produtos.get(sku);
        }
        if (pd == null) {
            consultarProdutos();
            notificar("produto_indisponivel", "Plano ainda não encontrado na Google Play (configure o ID '" + sku + "' no Play Console).");
            return;
        }
        List<BillingFlowParams.ProductDetailsParams> pdParams = new ArrayList<BillingFlowParams.ProductDetailsParams>();
        if (SKU_VITALICIO.equals(sku)) {
            // Compra única: não tem oferta de assinatura
            pdParams.add(BillingFlowParams.ProductDetailsParams.newBuilder()
                    .setProductDetails(pd)
                    .build());
        } else {
            List<ProductDetails.SubscriptionOfferDetails> offers = pd.getSubscriptionOfferDetails();
            if (offers == null || offers.isEmpty()) {
                notificar("oferta_indisponivel", "Nenhuma oferta ativa encontrada para este plano.");
                return;
            }
            pdParams.add(BillingFlowParams.ProductDetailsParams.newBuilder()
                    .setProductDetails(pd)
                    .setOfferToken(offers.get(0).getOfferToken())
                    .build());
        }

        BillingFlowParams flowParams = BillingFlowParams.newBuilder()
                .setProductDetailsParamsList(pdParams)
                .build();

        BillingResult res = billingClient.launchBillingFlow(activity, flowParams);
        if (res.getResponseCode() != BillingClient.BillingResponseCode.OK) {
            notificar("erro_compra", "Não foi possível abrir o checkout da Google Play (código " + res.getResponseCode() + ").");
        }
    }

    @Override
    public void onPurchasesUpdated(BillingResult billingResult, List<Purchase> purchases) {
        int code = billingResult.getResponseCode();
        if (code == BillingClient.BillingResponseCode.OK && purchases != null) {
            for (Purchase p : purchases) {
                if (p.getPurchaseState() == Purchase.PurchaseState.PURCHASED) {
                    confirmarCompraSeNecessario(p);
                    String prod = extrairProduto(p);
                    salvarEstadoCompra(true, prod, p);
                    notificar("compra_concluida", SKU_VITALICIO.equals(prod)
                            ? "Pais PRO Vitalício ativado! Pago uma vez, vale para sempre."
                            : "Assinatura Pais PRO ativada com sucesso!");
                } else if (p.getPurchaseState() == Purchase.PurchaseState.PENDING) {
                    notificar("compra_pendente", "Pagamento pendente de confirmação pela Google Play.");
                }
            }
        } else if (code == BillingClient.BillingResponseCode.USER_CANCELED) {
            notificar("compra_cancelada", "Compra cancelada.");
        } else if (code == BillingClient.BillingResponseCode.ITEM_ALREADY_OWNED) {
            // Já comprou o vitalício nesta conta Google: só restaura
            restaurarCompras(true);
        } else {
            notificar("erro_compra", "Falha na compra (código " + code + ").");
        }
    }

    private void confirmarCompraSeNecessario(Purchase p) {
        if (p == null || p.isAcknowledged() || billingClient == null || !billingClient.isReady()) return;
        AcknowledgePurchaseParams ack = AcknowledgePurchaseParams.newBuilder()
                .setPurchaseToken(p.getPurchaseToken())
                .build();
        billingClient.acknowledgePurchase(ack, billingResult -> {
            // Reconhecimento concluído (obrigatório em até 3 dias pela Google Play)
        });
    }

    private String extrairProduto(Purchase p) {
        if (p != null && p.getProducts() != null && !p.getProducts().isEmpty()) {
            return p.getProducts().get(0);
        }
        return SKU_MENSAL;
    }

    private void salvarEstadoCompra(boolean ativo, String produto, Purchase p) {
        SharedPreferences prefs = appCtx.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
        prefs.edit()
                .putBoolean(KEY_PRO_ATIVO, ativo)
                .putString(KEY_PRODUTO, produto != null ? produto : "")
                .putString(KEY_ORDER_ID, p != null && p.getOrderId() != null ? p.getOrderId() : "")
                .putString(KEY_TOKEN, p != null ? p.getPurchaseToken() : "")
                .putString(KEY_RECIBO, p != null ? p.getOriginalJson() : "")
                .putString(KEY_ASSINATURA, p != null ? p.getSignature() : "")
                .apply();
    }

    private String extrairPrecoFormatado(String sku, String fallback) {
        ProductDetails pd;
        synchronized (produtos) {
            pd = produtos.get(sku);
        }
        if (pd == null) return fallback;
        if (SKU_VITALICIO.equals(sku)) {
            ProductDetails.OneTimePurchaseOfferDetails unico = pd.getOneTimePurchaseOfferDetails();
            return (unico != null && unico.getFormattedPrice() != null) ? unico.getFormattedPrice() : fallback;
        }
        List<ProductDetails.SubscriptionOfferDetails> offers = pd.getSubscriptionOfferDetails();
        if (offers == null || offers.isEmpty()) return fallback;
        List<ProductDetails.PricingPhase> phases = offers.get(0).getPricingPhases().getPricingPhaseList();
        if (phases == null || phases.isEmpty()) return fallback;
        // Última fase representa o preço recorrente após o período de 7 dias grátis
        ProductDetails.PricingPhase ultima = phases.get(phases.size() - 1);
        if (ultima.getFormattedPrice() == null) return fallback;
        // Sempre com o período certo: o anual nunca aparece como se fosse por mês (regra da Google Play)
        String periodo = ultima.getBillingPeriod();
        String sufixo = "P1Y".equals(periodo) ? "/ano" : ("P1M".equals(periodo) ? "/mês" : "");
        return ultima.getFormattedPrice() + sufixo;
    }

    public String getStatusJson() {
        JSONObject obj = new JSONObject();
        try {
            SharedPreferences prefs = appCtx.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
            obj.put("disponivel", true);
            obj.put("conectado", conectado);
            obj.put("pro_ativo", prefs.getBoolean(KEY_PRO_ATIVO, false));
            obj.put("produto_ativo", prefs.getString(KEY_PRODUTO, ""));
            obj.put("order_id", prefs.getString(KEY_ORDER_ID, ""));
            obj.put("purchase_token", prefs.getString(KEY_TOKEN, ""));
            obj.put("recibo_json", prefs.getString(KEY_RECIBO, ""));
            obj.put("recibo_assinatura", prefs.getString(KEY_ASSINATURA, ""));
            obj.put("sku_mensal", SKU_MENSAL);
            obj.put("sku_anual", SKU_ANUAL);
            obj.put("preco_mensal", extrairPrecoFormatado(SKU_MENSAL, "R$ 24,90/mês"));
            obj.put("preco_anual", extrairPrecoFormatado(SKU_ANUAL, "R$ 179,00/ano"));
            obj.put("sku_vitalicio", SKU_VITALICIO);
            obj.put("preco_vitalicio", extrairPrecoFormatado(SKU_VITALICIO, "R$ 299,90"));
            obj.put("vitalicio", prefs.getBoolean(KEY_PRO_ATIVO, false)
                    && SKU_VITALICIO.equals(prefs.getString(KEY_PRODUTO, "")));
        } catch (Exception ignored) {
        }
        return obj.toString();
    }

    public void abrirGerenciamentoPlayStore(Activity activity) {
        if (activity == null) return;
        try {
            Uri uri = Uri.parse("https://play.google.com/store/account/subscriptions?package=" + activity.getPackageName());
            Intent i = new Intent(Intent.ACTION_VIEW, uri);
            activity.startActivity(i);
        } catch (Exception ignored) {
        }
    }

    public void encerrar() {
        try {
            if (billingClient != null) {
                billingClient.endConnection();
            }
        } catch (Exception ignored) {
        }
    }

    private void notificar(final String evento, final String mensagem) {
        if (listener == null) return;
        final String json = getStatusJson();
        mainHandler.post(() -> listener.onBillingAtualizado(json, evento, mensagem));
    }
}
