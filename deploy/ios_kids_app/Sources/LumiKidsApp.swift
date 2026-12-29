import SwiftUI
import WebKit

/// Wrapper WKWebView para a tela infantil do Lumi Kids no iPhone/iPad.
struct LumiKidsWebView: UIViewRepresentable {
    let url: URL

    func makeCoordinator() -> Coordinator {
        Coordinator()
    }

    func makeUIView(context: Context) -> WKWebView {
        let cfg = WKWebViewConfiguration()
        cfg.allowsInlineMediaPlayback = true
        cfg.mediaTypesRequiringUserActionForPlayback = []
        let webView = WKWebView(frame: .zero, configuration: cfg)
        webView.uiDelegate = context.coordinator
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

    final class Coordinator: NSObject, WKUIDelegate {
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
    }
}

@main
struct LumiKidsApp: App {
    @AppStorage("lumi_kids_server_url") private var serverUrl: String = ""
    @State private var urlInput: String = ""
    @State private var mostrandoConfig: Bool = false

    var body: some Scene {
        WindowGroup {
            Group {
                if let url = URL(string: serverUrl), !serverUrl.isEmpty, !mostrandoConfig {
                    ZStack(alignment: .topTrailing) {
                        LumiKidsWebView(url: url)
                            .ignoresSafeArea(.container, edges: .bottom)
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
        }
    }

    private var telaConexao: some View {
        VStack(spacing: 16) {
            Text("🤖 Lumi Kids (iOS)")
                .font(.title2.bold())
                .foregroundColor(Color(red: 0.22, green: 0.74, blue: 0.97))
            Text("Digite o endereço do servidor Lumi na sua rede Wi-Fi (ex.: http://192.168.0.15:8000) ou link HTTPS:")
                .font(.subheadline)
                .foregroundColor(.gray)
                .multilineTextAlignment(.center)
                .padding(.horizontal)
            TextField("http://192.168.0.15:8000", text: $urlInput)
                .textInputAutocapitalization(.never)
                .disableAutocorrection(true)
                .keyboardType(.URL)
                .padding(12)
                .background(Color(red: 0.06, green: 0.1, blue: 0.2))
                .cornerRadius(12)
                .padding(.horizontal)
            Button("🚀 Abrir Lumi Kids") {
                var limpa = urlInput.trimmingCharacters(in: .whitespacesAndNewlines)
                if !limpa.isEmpty && !limpa.lowercased().hasPrefix("http") {
                    limpa = "http://" + limpa
                }
                if !limpa.isEmpty {
                    serverUrl = limpa
                    mostrandoConfig = false
                }
            }
            .buttonStyle(.borderedProminent)
            if !serverUrl.isEmpty {
                Button("Voltar") { mostrandoConfig = false }
                    .foregroundColor(.gray)
            }
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity)
        .background(Color(red: 0.02, green: 0.05, blue: 0.12))
    }
}
