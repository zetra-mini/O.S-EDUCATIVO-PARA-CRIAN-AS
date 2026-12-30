import SwiftUI
import WebKit
import AVFoundation

/// Wrapper WKWebView para a tela infantil do Nobi Kids no iPhone/iPad com tratamento seguro de erros.
struct LumiKidsWebView: UIViewRepresentable {
    let url: URL
    @Binding var erroConexao: String?

    func makeCoordinator() -> Coordinator {
        Coordinator(erroConexao: $erroConexao)
    }

    func makeUIView(context: Context) -> WKWebView {
        let cfg = WKWebViewConfiguration()
        cfg.allowsInlineMediaPlayback = true
        cfg.mediaTypesRequiringUserActionForPlayback = []
        let webView = WKWebView(frame: .zero, configuration: cfg)
        webView.uiDelegate = context.coordinator
        webView.navigationDelegate = context.coordinator
        webView.isOpaque = false
        webView.backgroundColor = UIColor(red: 0.02, green: 0.05, blue: 0.12, alpha: 1.0)
        webView.scrollView.bounces = false
        webView.load(URLRequest(url: url))
        return webView
    }

    func updateUIView(_ uiView: WKWebView, context: Context) {
        if uiView.url?.absoluteString != url.absoluteString {
            uiView.load(URLRequest(url: url))
        }
    }

    final class Coordinator: NSObject, WKUIDelegate, WKNavigationDelegate {
        @Binding var erroConexao: String?

        init(erroConexao: Binding<String?>) {
            _erroConexao = erroConexao
        }

        @available(iOS 15.0, *)
        func webView(
            _ webView: WKWebView,
            requestMediaCapturePermissionFor origin: WKSecurityOrigin,
            initiatedByFrame frame: WKFrameInfo,
            type: WKMediaCaptureType,
            decisionHandler: @escaping (WKPermissionDecision) -> Void
        ) {
            decisionHandler(.grant)
        }

        func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
            DispatchQueue.main.async {
                self.erroConexao = nil
            }
        }

        func webView(_ webView: WKWebView, didFailProvisionalNavigation navigation: WKNavigation!, withError error: Error) {
            DispatchQueue.main.async {
                self.erroConexao = "Não foi possível conectar ao servidor Nobi (\(error.localizedDescription))."
            }
        }

        func webView(_ webView: WKWebView, didFail navigation: WKNavigation!, withError error: Error) {
            DispatchQueue.main.async {
                self.erroConexao = "Conexão interrompida (\(error.localizedDescription))."
            }
        }
    }
}

/// Sintetizador de voz nativo para atividades educativas offline (funciona sem servidor).
final class LumiVozNativa {
    static let shared = LumiVozNativa()
    private let synth = AVSpeechSynthesizer()

    func falar(_ texto: String) {
        if synth.isSpeaking { synth.stopSpeaking(at: .immediate) }
        let utterance = AVSpeechUtterance(string: texto)
        utterance.voice = AVSpeechSynthesisVoice(language: "pt-BR")
        utterance.rate = 0.48
        synth.speak(utterance)
    }
}

@main
struct LumiKidsApp: App {
    @AppStorage("lumi_kids_server_url") private var serverUrl: String = ""
    @State private var urlInput: String = ""
    @State private var mostrandoConfig: Bool = false
    @State private var modoDemoAtivo: Bool = false
    @State private var mostrandoPrivacidade: Bool = false
    @State private var confirmarReset: Bool = false
    @State private var erroConexao: String? = nil
    @State private var historiaPasso: Int = 0
    @State private var moedasDemo: Int = 15

    private let historiasDemo: [(titulo: String, texto: String)] = [
        ("🌟 A Estrela Curiosa", "Era uma vez uma estrelinha chamada Nobi que adorava fazer perguntas sobre o céu, as cores e os números."),
        ("📚 Missão de Leitura", "Cada página lida com calma dá moedas no pote e ensina palavras novas com diversão e segurança."),
        ("🎨 Hora de Criar", "Depois de completar as missões do dia, a criança ganha tempo saudável para desenhar, ouvir histórias ou descansar.")
    ]

    var body: some Scene {
        WindowGroup {
            Group {
                if modoDemoAtivo {
                    telaModoDemo
                } else if let url = URL(string: serverUrl), !serverUrl.isEmpty, !mostrandoConfig {
                    ZStack(alignment: .topTrailing) {
                        LumiKidsWebView(url: url, erroConexao: $erroConexao)
                            .ignoresSafeArea(.container, edges: .bottom)

                        if let erro = erroConexao {
                            VStack(spacing: 12) {
                                Text("📡 Servidor indisponível")
                                    .font(.headline)
                                    .foregroundColor(.white)
                                Text(erro)
                                    .font(.caption)
                                    .foregroundColor(.gray)
                                    .multilineTextAlignment(.center)
                                HStack(spacing: 12) {
                                    Button("Configurar") {
                                        urlInput = serverUrl
                                        mostrandoConfig = true
                                    }
                                    .buttonStyle(.borderedProminent)
                                    Button("Modo Offline") {
                                        modoDemoAtivo = true
                                    }
                                    .buttonStyle(.bordered)
                                }
                            }
                            .padding()
                            .frame(maxWidth: 420)
                            .background(Color(red: 0.05, green: 0.09, blue: 0.18).opacity(0.96))
                            .cornerRadius(16)
                            .padding()
                            .frame(maxWidth: .infinity, maxHeight: .infinity)
                        }

                        // Toque longo (2s) no canto superior direito para os pais trocarem o endereço
                        Color.clear
                            .frame(width: 48, height: 48)
                            .contentShape(Rectangle())
                            .onLongPressGesture(minimumDuration: 2.0) {
                                urlInput = serverUrl
                                mostrandoConfig = true
                            }
                    }
                } else {
                    telaConexao
                }
            }
            .preferredColorScheme(.dark)
            .onAppear {
                if urlInput.isEmpty {
                    urlInput = serverUrl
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
                Text("Isso remove o endereço salvo, cache e preferências deste aplicativo neste iPhone ou iPad.")
            }
        }
    }

    private var telaConexao: some View {
        ScrollView {
            VStack(spacing: 16) {
                Text("🤖 Nobi Kids (iOS)")
                    .font(.title2.bold())
                    .foregroundColor(Color(red: 0.22, green: 0.74, blue: 0.97))
                Text("Conecte ao servidor Nobi da família ou explore imediatamente o modo educativo offline:")
                    .font(.subheadline)
                    .foregroundColor(.gray)
                    .multilineTextAlignment(.center)
                TextField("http://192.168.0.15:8000", text: $urlInput)
                    .textInputAutocapitalization(.never)
                    .disableAutocorrection(true)
                    .keyboardType(.URL)
                    .padding(12)
                    .background(Color(red: 0.06, green: 0.1, blue: 0.2))
                    .cornerRadius(12)
                Button("🚀 Abrir Servidor Nobi") {
                    var limpa = urlInput.trimmingCharacters(in: .whitespacesAndNewlines)
                    if !limpa.isEmpty && !limpa.lowercased().hasPrefix("http") {
                        limpa = "http://" + limpa
                    }
                    if let validUrl = URL(string: limpa), validUrl.scheme != nil, validUrl.host != nil {
                        erroConexao = nil
                        serverUrl = limpa
                        mostrandoConfig = false
                    }
                }
                .buttonStyle(.borderedProminent)
                .frame(maxWidth: .infinity)

                Button("🧪 Modo Demonstração / Offline") {
                    modoDemoAtivo = true
                }
                .buttonStyle(.bordered)
                .tint(.cyan)
                .frame(maxWidth: .infinity)

                if !serverUrl.isEmpty {
                    Button("Voltar") { mostrandoConfig = false }
                        .foregroundColor(.gray)
                }

                Divider().padding(.vertical, 6)

                Button("🔒 Privacidade, Termos e Dados") {
                    mostrandoPrivacidade = true
                }
                .font(.footnote)
                .foregroundColor(.cyan)
            }
            .padding(24)
            .frame(maxWidth: 560)
            .frame(maxWidth: .infinity)
        }
        .background(Color(red: 0.02, green: 0.05, blue: 0.12).ignoresSafeArea())
    }

    private var telaModoDemo: some View {
        let atual = historiasDemo[historiaPasso % historiasDemo.count]
        return ScrollView {
            VStack(spacing: 18) {
                HStack {
                    Text("🤖 Nobi Kids • Offline")
                        .font(.headline.bold())
                        .foregroundColor(.cyan)
                    Spacer()
                    Text("🪙 \(moedasDemo)")
                        .font(.subheadline.bold())
                        .padding(.horizontal, 10)
                        .padding(.vertical, 4)
                        .background(Color.yellow.opacity(0.18))
                        .cornerRadius(10)
                }

                VStack(alignment: .leading, spacing: 12) {
                    Text(atual.titulo)
                        .font(.title3.bold())
                        .foregroundColor(.white)
                    Text(atual.texto)
                        .font(.body)
                        .foregroundColor(.white.opacity(0.9))
                        .fixedSize(horizontal: false, vertical: true)
                    HStack(spacing: 12) {
                        Button("🔊 Ouvir história") {
                            LumiVozNativa.shared.falar(atual.texto)
                        }
                        .buttonStyle(.borderedProminent)
                        Button("➡️ Próxima (+5 🪙)") {
                            historiaPasso = (historiaPasso + 1) % historiasDemo.count
                            moedasDemo += 5
                        }
                        .buttonStyle(.bordered)
                    }
                }
                .padding()
                .frame(maxWidth: .infinity, alignment: .leading)
                .background(Color.white.opacity(0.06))
                .cornerRadius(16)

                HStack(spacing: 12) {
                    Button("⚙️ Conectar Servidor") {
                        modoDemoAtivo = false
                        mostrandoConfig = true
                    }
                    .buttonStyle(.bordered)
                    Button("🔒 Privacidade e Termos") {
                        mostrandoPrivacidade = true
                    }
                    .buttonStyle(.bordered)
                }
            }
            .padding(24)
            .frame(maxWidth: 580)
            .frame(maxWidth: .infinity)
        }
        .background(Color(red: 0.02, green: 0.05, blue: 0.12).ignoresSafeArea())
    }

    private var telaPrivacidadeETermos: some View {
        NavigationView {
            List {
                Section("Privacidade e Segurança Infantil") {
                    Text("O Nobi Kids foi projetado para rodar localmente na rede da família, sem anúncios e sem venda de dados.")
                        .font(.footnote)
                    Text("Câmera e microfone só são usados quando a criança fala com o Nobi, conta com os dedos ou atende a chamada de um parente autorizado pelos pais.")
                        .font(.footnote)
                    Text("Provedores externos de IA só são usados se os pais ativarem e consentirem explicitamente no Painel dos Pais.")
                        .font(.footnote)
                }
                Section("Documentos Legais") {
                    if let privUrl = URL(string: "https://github.com/zetra-mini/O.S-EDUCATIVO-PARA-CRIAN-AS/blob/main/docs/privacidade-lumi-kids.md") {
                        Link("📄 Política de Privacidade (Nobi Kids)", destination: privUrl)
                    }
                    if let termosUrl = URL(string: "https://github.com/zetra-mini/O.S-EDUCATIVO-PARA-CRIAN-AS/blob/main/docs/termos-de-uso.md") {
                        Link("📜 Termos de Uso", destination: termosUrl)
                    }
                }
                Section("Seus Dados") {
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

    private func apagarDadosLocais() {
        serverUrl = ""
        urlInput = ""
        erroConexao = nil
        modoDemoAtivo = false
        mostrandoConfig = false
        let types = WKWebsiteDataStore.allWebsiteDataTypes()
        WKWebsiteDataStore.default().removeData(ofTypes: types, modifiedSince: .distantPast) {}
    }
}
