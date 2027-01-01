import SwiftUI
import WebKit

/// A cor escolhida no Painel é uma só para o sistema inteiro: a barra e o fundo deste app mudam junto.
/// Quem avisa é a página (static/mobile/cor_do_sistema.js); os valores são os de static/mobile/kid_temas.css
/// (tests/test_cor_do_sistema.py confere). No azul vale a cor de sempre.
enum CorDoSistema {
    static let chave = "corDoSistema"
    private static let tabela: [String: [String: UInt32]] = [
        "rosa": ["breu": 0x13040D, "noite": 0x1F0B1A, "cartao": 0x331528, "cor": 0xDB2777, "destaque": 0xF472B6],
        "roxo": ["breu": 0x0C0616, "noite": 0x140B24, "cartao": 0x261A38, "cor": 0x7C3AED, "destaque": 0xA78BFA],
        "verde": ["breu": 0x010D07, "noite": 0x071A14, "cartao": 0x09281D, "cor": 0x059669, "destaque": 0x34D399],
    ]

    /// nil no azul: vale a cor de sempre
    static func doTema(_ nome: String, _ tema: String) -> Color? {
        guard let v = tabela[tema]?[nome] else { return nil }
        let r = Double((v >> 16) & 0xFF) / 255.0
        let g = Double((v >> 8) & 0xFF) / 255.0
        let b = Double(v & 0xFF) / 255.0
        return Color(red: r, green: g, blue: b)
    }

    static func cor(_ nome: String, _ tema: String, azul: Color) -> Color {
        return doTema(nome, tema) ?? azul
    }
}

/// Wrapper WKWebView para o Painel dos Pais com a mesma ponte de login usada no Android e tratamento de erros.
struct ParentWebView: UIViewRepresentable {
    let url: URL
    let pedido: Int
    @Binding var erroConexao: String?
    /// O Painel pediu algo ao app: "tela_cheia" (esconder a faixa) ou "aparelhos" (trocar de aparelho)
    let aoPedir: (String) -> Void

    func makeCoordinator() -> Coordinator {
        Coordinator(erroConexao: $erroConexao, aoPedir: aoPedir)
    }

    func makeUIView(context: Context) -> WKWebView {
        let cfg = WKWebViewConfiguration()
        cfg.allowsInlineMediaPlayback = true
        cfg.mediaTypesRequiringUserActionForPlayback = []
        cfg.userContentController.add(context.coordinator, name: "jarvisPais")
        // Diz ao Painel que este app sabe ficar em tela cheia e trocar de aparelho a pedido dele
        cfg.userContentController.addUserScript(WKUserScript(source: "window.NobiPaisTelaCheia = true;",
                                                             injectionTime: .atDocumentStart, forMainFrameOnly: true))

        let webView = WKWebView(frame: .zero, configuration: cfg)
        webView.navigationDelegate = context.coordinator
        webView.uiDelegate = context.coordinator
        webView.isOpaque = false
        let tema = UserDefaults.standard.string(forKey: CorDoSistema.chave) ?? "azul"
        webView.backgroundColor = UIColor(CorDoSistema.cor("breu", tema, azul: Color(red: 0.02, green: 0.05, blue: 0.12)))
        context.coordinator.carregada = "\(url.absoluteString) \(pedido)"
        webView.load(URLRequest(url: url))
        return webView
    }

    func updateUIView(_ uiView: WKWebView, context: Context) {
        // Só recarrega quando o destino muda (outro aparelho ou outro aviso tocado) ou quando a página não abriu;
        // mostrar ou esconder a faixa de cima não recarrega o Painel
        let destino = "\(url.absoluteString) \(pedido)"
        let semPagina = uiView.url == nil && !uiView.isLoading
        if context.coordinator.carregada != destino || semPagina {
            context.coordinator.carregada = destino
            uiView.load(URLRequest(url: url))
        }
    }

    final class Coordinator: NSObject, WKScriptMessageHandler, WKNavigationDelegate, WKUIDelegate {
        @Binding var erroConexao: String?
        let aoPedir: (String) -> Void
        var carregada = ""

        init(erroConexao: Binding<String?>, aoPedir: @escaping (String) -> Void) {
            _erroConexao = erroConexao
            self.aoPedir = aoPedir
        }

        func userContentController(_ userContentController: WKUserContentController, didReceive message: WKScriptMessage) {
            guard message.name == "jarvisPais",
                  let body = message.body as? [String: Any] else { return }
            if (body["type"] as? String) == "cor" {
                UserDefaults.standard.set((body["cor"] as? String) ?? "azul", forKey: CorDoSistema.chave)
                return
            }
            if let tipo = body["type"] as? String, tipo == "tela_cheia" || tipo == "aparelhos" {
                aoPedir(tipo)
                return
            }
            guard (body["type"] as? String) == "login",
                  let pin = body["pin"] as? String else { return }
            ParentMonitorIOS.shared.ativarComPin(pin)
        }

        /// Links que saem do Painel (WhatsApp, sites) pedem uma janela nova: sem isto, tocar neles não faz nada.
        func webView(_ webView: WKWebView, createWebViewWith configuration: WKWebViewConfiguration, for navigationAction: WKNavigationAction, windowFeatures: WKWindowFeatures) -> WKWebView? {
            if let destino = navigationAction.request.url,
               let sch = destino.scheme?.lowercased(),
               ["http", "https", "mailto", "tel"].contains(sch) {
                UIApplication.shared.open(destino)
            }
            return nil
        }

        func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
            DispatchQueue.main.async {
                self.erroConexao = nil
            }
        }

        func webView(_ webView: WKWebView, didFailProvisionalNavigation navigation: WKNavigation!, withError error: Error) {
            DispatchQueue.main.async {
                self.erroConexao = "Não foi possível alcançar o aparelho da criança (\(error.localizedDescription))."
            }
        }

        func webView(_ webView: WKWebView, didFail navigation: WKNavigation!, withError error: Error) {
            DispatchQueue.main.async {
                self.erroConexao = "Conexão interrompida (\(error.localizedDescription))."
            }
        }
    }
}

@main
struct JarvisPaisApp: App {
    @StateObject private var monitor = ParentMonitorIOS.shared
    @State private var urlAtiva: String = ParentMonitorIOS.shared.activeUrl
    @State private var urlRemota: String = ParentMonitorIOS.shared.activeRemoteUrl
    @State private var urlInput: String = ParentMonitorIOS.shared.activeUrl
    @State private var remotaInput: String = ParentMonitorIOS.shared.activeRemoteUrl
    @State private var mostrandoSeletor: Bool = ParentMonitorIOS.shared.activeUrl.isEmpty
    @State private var modoDemoAtivo: Bool = false
    @State private var mostrandoPrivacidade: Bool = false
    @State private var confirmarReset: Bool = false
    @State private var erroConexao: String? = nil
    @State private var buscando: Bool = false
    @State private var encontrados: [DispositivoJarvis] = []
    @State private var demoTelaPausada: Bool = false
    @State private var demoMinutos: Int = 15
    /// O Painel avisou que tem o próprio "Trocar de aparelho": a faixa de cima sai
    @State private var telaCheia: Bool = false
    @AppStorage(CorDoSistema.chave) private var tema: String = "azul"

    private var corTela: Color { CorDoSistema.cor("breu", tema, azul: Color(red: 0.02, green: 0.05, blue: 0.12)) }
    private var corBarra: Color { CorDoSistema.cor("noite", tema, azul: Color(red: 0.04, green: 0.07, blue: 0.15)) }
    private var corAviso: Color { CorDoSistema.cor("cartao", tema, azul: Color(red: 0.05, green: 0.09, blue: 0.18)) }
    private var corTitulo: Color { CorDoSistema.cor("destaque", tema, azul: Color(red: 0.22, green: 0.74, blue: 0.97)) }
    private var corDosBotoes: Color? { CorDoSistema.doTema("cor", tema) }

    var body: some Scene {
        WindowGroup {
            VStack(spacing: 0) {
                // Barra superior compacta dos pais (some com o Painel aberto)
                if !telaCheia || mostrandoSeletor || modoDemoAtivo || urlAtiva.isEmpty || erroConexao != nil {
                HStack(spacing: 8) {
                    VStack(alignment: .leading, spacing: 2) {
                        Text("Nobi Pais")
                            .font(.headline.bold())
                            .foregroundColor(corTitulo)
                        Text(modoDemoAtivo ? "Modo Demonstração (App Review)" : (urlAtiva.isEmpty ? "Selecione o aparelho da crianca" : urlAtiva))
                            .font(.caption2)
                            .foregroundColor(.gray)
                            .lineLimit(1)
                    }
                    Spacer()
                    Button("🔒") {
                        mostrandoPrivacidade = true
                    }
                    .buttonStyle(.bordered)
                    .controlSize(.small)
                    .accessibilityLabel("Privacidade, Termos e Dados")

                    Button("Aparelhos") {
                        modoDemoAtivo = false
                        mostrandoSeletor = true
                        escanearWifi()
                    }
                    .buttonStyle(.borderedProminent)
                    .controlSize(.small)
                }
                .padding(.horizontal, 12)
                .padding(.vertical, 8)
                .background(corBarra)
                }

                if modoDemoAtivo {
                    telaModoDemo
                } else if mostrandoSeletor || urlAtiva.isEmpty {
                    telaSeletor
                } else if let target = montarUrlPainel() {
                    ZStack {
                        ParentWebView(url: target, pedido: monitor.pedidosDeAba, erroConexao: $erroConexao) { pedido in
                            if pedido == "tela_cheia" {
                                telaCheia = true
                            } else {
                                telaCheia = false
                                mostrandoSeletor = true
                                escanearWifi()
                            }
                        }
                            .ignoresSafeArea(edges: .bottom)
                        if let erro = erroConexao {
                            VStack(spacing: 12) {
                                Text("📡 Aparelho offline no momento")
                                    .font(.headline)
                                    .foregroundColor(.white)
                                Text(erro)
                                    .font(.caption)
                                    .foregroundColor(.gray)
                                    .multilineTextAlignment(.center)
                                HStack(spacing: 12) {
                                    Button("Escolher Aparelho") {
                                        mostrandoSeletor = true
                                    }
                                    .buttonStyle(.borderedProminent)
                                    Button("Modo Demonstração") {
                                        modoDemoAtivo = true
                                    }
                                    .buttonStyle(.bordered)
                                }
                            }
                            .padding()
                            .frame(maxWidth: 420)
                            .background(corAviso.opacity(0.96))
                            .cornerRadius(16)
                            .padding()
                        }
                    }
                }
            }
            .background(corTela.ignoresSafeArea())
            .tint(corDosBotoes)
            .preferredColorScheme(.dark)
            .onAppear {
                monitor.iniciarPolling()
                if mostrandoSeletor { escanearWifi() }
            }
            .onChange(of: monitor.tabSolicitada) { novaTab in
                if novaTab != nil {
                    modoDemoAtivo = false
                    mostrandoSeletor = false
                }
            }
            .sheet(isPresented: $mostrandoPrivacidade) {
                telaPrivacidadeETermos
            }
            .alert("Apagar todos os dados?", isPresented: $confirmarReset) {
                Button("Cancelar", role: .cancel) {}
                Button("Apagar", role: .destructive) {
                    apagarDadosLocais()
                }
            } message: {
                Text("Isso remove o endereço do aparelho, PIN salvo, histórico de notificações e cache deste app.")
            }
        }
    }

    private func montarUrlPainel() -> URL? {
        var destino = urlAtiva + "/pais"
        if let tab = monitor.tabSolicitada, !tab.isEmpty {
            destino += "#tab=\(tab)"
        }
        return URL(string: destino)
    }

    private var telaSeletor: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 14) {
                VStack(alignment: .leading, spacing: 10) {
                    Text("📡 Descoberta Automatica no Wi-Fi")
                        .font(.headline)
                        .foregroundColor(.cyan)
                    Button(buscando ? "Procurando no Wi-Fi..." : "🔍 Buscar Aparelhos no Wi-Fi") {
                        escanearWifi()
                    }
                    .buttonStyle(.borderedProminent)
                    .disabled(buscando)

                    ForEach(encontrados) { dev in
                        HStack {
                            VStack(alignment: .leading, spacing: 2) {
                                Text("📱 \(dev.nomeCrianca)")
                                    .font(.subheadline.bold())
                                Text("\(dev.dispositivo) • v\(dev.versao) • \(dev.urlLan)")
                                    .font(.caption)
                                    .foregroundColor(.cyan)
                            }
                            Spacer()
                            Button("Abrir") {
                                conectar(url: dev.urlLan, remota: dev.urlRemota)
                            }
                            .buttonStyle(.borderedProminent)
                        }
                        .padding(10)
                        .background(Color.white.opacity(0.06))
                        .cornerRadius(12)
                    }
                }
                .padding()
                .background(Color.white.opacity(0.05))
                .cornerRadius(16)

                VStack(alignment: .leading, spacing: 10) {
                    Text("🌐 Conexao Manual (Wi-Fi ou 4G Cloudflare)")
                        .font(.headline)
                        .foregroundColor(.cyan)
                    TextField("IP no Wi-Fi (ex: 192.168.1.193:8000) ou link https://...", text: $urlInput)
                        .textFieldStyle(.roundedBorder)
                        .autocapitalization(.none)
                        .disableAutocorrection(true)
                    TextField("(Opcional) Link Cloudflare 4G de backup", text: $remotaInput)
                        .textFieldStyle(.roundedBorder)
                        .autocapitalization(.none)
                        .disableAutocorrection(true)
                    Button("🚀 Conectar ao Painel dos Pais") {
                        conectar(url: urlInput, remota: remotaInput)
                    }
                    .buttonStyle(.borderedProminent)
                    .tint(.green)
                }
                .padding()
                .background(Color.white.opacity(0.05))
                .cornerRadius(16)

                VStack(alignment: .leading, spacing: 10) {
                    Text("🧪 Avaliação sem Aparelho Conectado")
                        .font(.headline)
                        .foregroundColor(.cyan)
                    Text("Não tem um dispositivo infantil na mesma rede agora? Teste os controles nativos e o fluxo do painel no modo demonstração.")
                        .font(.caption)
                        .foregroundColor(.gray)
                    Button("Abrir Modo Demonstração") {
                        modoDemoAtivo = true
                    }
                    .buttonStyle(.bordered)
                    .tint(.cyan)
                }
                .padding()
                .background(Color.white.opacity(0.05))
                .cornerRadius(16)
            }
            .padding()
            .frame(maxWidth: 600)
            .frame(maxWidth: .infinity)
        }
    }

    private var telaModoDemo: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 14) {
                VStack(alignment: .leading, spacing: 8) {
                    Text("📊 Resumo de Hoje (Modo Demonstração)")
                        .font(.headline)
                        .foregroundColor(.cyan)
                    HStack(spacing: 12) {
                        statCard(titulo: "Livros Lidos", valor: "3")
                        statCard(titulo: "Desenho Livre", valor: "\(demoMinutos) min")
                        statCard(titulo: "Status Tela", valor: demoTelaPausada ? "Pausada" : "Ativa")
                    }
                }
                .padding()
                .background(Color.white.opacity(0.05))
                .cornerRadius(16)

                VStack(alignment: .leading, spacing: 10) {
                    Text("⚡ Ações Rápidas dos Pais")
                        .font(.headline)
                        .foregroundColor(.cyan)
                    Button("+15 min de desenho") {
                        demoMinutos += 15
                    }
                    .buttonStyle(.borderedProminent)
                    .tint(.green)
                    Button(demoTelaPausada ? "▶️ Liberar tela da criança" : "⏸️ Pausar tela agora") {
                        demoTelaPausada.toggle()
                    }
                    .buttonStyle(.borderedProminent)
                    .tint(demoTelaPausada ? .blue : .orange)
                }
                .padding()
                .background(Color.white.opacity(0.05))
                .cornerRadius(16)

                Button("🔒 Privacidade, Termos e Apagar Dados") {
                    mostrandoPrivacidade = true
                }
                .font(.footnote)
                .foregroundColor(.cyan)
            }
            .padding()
            .frame(maxWidth: 600)
            .frame(maxWidth: .infinity)
        }
    }

    private func statCard(titulo: String, valor: String) -> some View {
        VStack(alignment: .leading, spacing: 4) {
            Text(valor)
                .font(.headline.bold())
                .foregroundColor(.white)
            Text(titulo)
                .font(.caption2)
                .foregroundColor(.gray)
        }
        .padding(10)
        .frame(maxWidth: .infinity, alignment: .leading)
        .background(Color.white.opacity(0.06))
        .cornerRadius(10)
    }

    private var telaPrivacidadeETermos: some View {
        NavigationView {
            List {
                Section("Privacidade e Controle Parental") {
                    Text("Sem anúncios, sem login social obrigatório e com criptografia AES-256-GCM na rede local.")
                        .font(.footnote)
                    Text("O envio de perguntas para IA em nuvem permanece desligado por padrão e só ocorre se os pais consentirem explicitamente.")
                        .font(.footnote)
                    Text("Versão gratuita e aberta — sem cobranças ou assinaturas dentro do app.")
                        .font(.footnote)
                }
                Section("Documentos Legais") {
                    if let privUrl = URL(string: "https://github.com/zetra-mini/O.S-EDUCATIVO-PARA-CRIAN-AS/blob/main/docs/privacidade-lumi-pais.md") {
                        Link("📄 Política de Privacidade (Nobi Pais)", destination: privUrl)
                    }
                    if let termosUrl = URL(string: "https://github.com/zetra-mini/O.S-EDUCATIVO-PARA-CRIAN-AS/blob/main/docs/termos-de-uso.md") {
                        Link("📜 Termos de Uso", destination: termosUrl)
                    }
                }
                Section("Seus Dados neste Aparelho") {
                    Button("🗑️ Apagar Dados e Redefinir App", role: .destructive) {
                        confirmarReset = true
                    }
                }
            }
            .navigationTitle("Privacidade e Termos")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .confirmationAction) {
                    Button("Fechar") { mostrandoPrivacidade = false }
                }
            }
        }
        .navigationViewStyle(.stack)
    }

    private func escanearWifi() {
        buscando = true
        Task {
            let lista = await LanDiscoveryIOS.descobrir(timeoutSec: 1.6)
            await MainActor.run {
                self.encontrados = lista
                self.buscando = false
            }
        }
    }

    private func conectar(url: String, remota: String) {
        let norm = LanDiscoveryIOS.normalizarBaseUrl(url)
        let normRem = LanDiscoveryIOS.normalizarBaseUrl(remota)
        guard !norm.isEmpty else { return }
        erroConexao = nil
        telaCheia = false
        urlAtiva = norm
        urlRemota = normRem
        urlInput = norm
        remotaInput = normRem
        monitor.activeUrl = norm
        monitor.activeRemoteUrl = normRem
        modoDemoAtivo = false
        mostrandoSeletor = false
        monitor.iniciarPolling()
    }

    private func apagarDadosLocais() {
        monitor.parar()
        monitor.activeUrl = ""
        monitor.activeRemoteUrl = ""
        monitor.savedPin = ""
        urlAtiva = ""
        urlRemota = ""
        urlInput = ""
        remotaInput = ""
        erroConexao = nil
        modoDemoAtivo = false
        mostrandoSeletor = true
        let types = WKWebsiteDataStore.allWebsiteDataTypes()
        WKWebsiteDataStore.default().removeData(ofTypes: types, modifiedSince: .distantPast) {}
    }
}
