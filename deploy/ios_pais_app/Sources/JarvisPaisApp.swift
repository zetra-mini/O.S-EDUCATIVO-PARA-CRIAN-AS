import SwiftUI
import WebKit

/// Wrapper WKWebView para o Painel dos Pais com a mesma ponte de login usada no Android.
struct ParentWebView: UIViewRepresentable {
    let url: URL

    func makeCoordinator() -> Coordinator {
        Coordinator()
    }

    func makeUIView(context: Context) -> WKWebView {
        let cfg = WKWebViewConfiguration()
        cfg.allowsInlineMediaPlayback = true
        cfg.mediaTypesRequiringUserActionForPlayback = []
        cfg.userContentController.add(context.coordinator, name: "jarvisPais")

        let webView = WKWebView(frame: .zero, configuration: cfg)
        webView.isOpaque = false
        webView.backgroundColor = UIColor(red: 0.02, green: 0.05, blue: 0.12, alpha: 1.0)
        webView.load(URLRequest(url: url))
        return webView
    }

    func updateUIView(_ uiView: WKWebView, context: Context) {
        if uiView.url?.absoluteString != url.absoluteString {
            uiView.load(URLRequest(url: url))
        }
    }

    final class Coordinator: NSObject, WKScriptMessageHandler {
        func userContentController(_ userContentController: WKUserContentController, didReceive message: WKScriptMessage) {
            guard message.name == "jarvisPais",
                  let body = message.body as? [String: Any],
                  (body["type"] as? String) == "login",
                  let pin = body["pin"] as? String else { return }
            ParentMonitorIOS.shared.ativarComPin(pin)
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
    @State private var buscando: Bool = false
    @State private var encontrados: [DispositivoJarvis] = []

    var body: some Scene {
        WindowGroup {
            VStack(spacing: 0) {
                // Barra superior compacta dos pais
                HStack {
                    VStack(alignment: .leading, spacing: 2) {
                        Text("JARVIS Pais")
                            .font(.headline.bold())
                            .foregroundColor(Color(red: 0.22, green: 0.74, blue: 0.97))
                        Text(urlAtiva.isEmpty ? "Selecione o aparelho da crianca" : urlAtiva)
                            .font(.caption2)
                            .foregroundColor(.gray)
                            .lineLimit(1)
                    }
                    Spacer()
                    Button("Aparelhos") {
                        mostrandoSeletor = true
                        escanearWifi()
                    }
                    .buttonStyle(.borderedProminent)
                    .controlSize(.small)
                }
                .padding(.horizontal, 12)
                .padding(.vertical, 8)
                .background(Color(red: 0.04, green: 0.07, blue: 0.15))

                if mostrandoSeletor || urlAtiva.isEmpty {
                    telaSeletor
                } else if let target = montarUrlPainel() {
                    ParentWebView(url: target)
                        .ignoresSafeArea(edges: .bottom)
                }
            }
            .background(Color(red: 0.02, green: 0.05, blue: 0.12).ignoresSafeArea())
            .preferredColorScheme(.dark)
            .onAppear {
                monitor.iniciarPolling()
                if mostrandoSeletor { escanearWifi() }
            }
            .onChange(of: monitor.tabSolicitada) { novaTab in
                if novaTab != nil {
                    mostrandoSeletor = false
                }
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
            }
            .padding()
        }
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
        urlAtiva = norm
        urlRemota = normRem
        urlInput = norm
        remotaInput = normRem
        monitor.activeUrl = norm
        monitor.activeRemoteUrl = normRem
        mostrandoSeletor = false
        monitor.iniciarPolling()
    }
}
