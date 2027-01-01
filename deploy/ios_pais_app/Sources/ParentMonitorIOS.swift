import Foundation
import Combine
import UserNotifications

/// Monitor nativo iOS que consulta /api/admin/eventos e dispara notificacoes locais
/// com som, abrindo direto a aba correta (#tab=tesouros, #tab=midia, etc.).
final class ParentMonitorIOS: NSObject, ObservableObject, UNUserNotificationCenterDelegate {
    static let shared = ParentMonitorIOS()

    @Published var ativo: Bool = false
    @Published var tabSolicitada: String? = nil
    /// Sobe a cada aviso tocado: o Painel vai para a aba pedida mesmo que ela seja a mesma de antes
    @Published var pedidosDeAba: Int = 0

    private var timer: Timer?
    private let defaults = UserDefaults.standard

    private let keyUrl = "jarvis_pais_url"
    private let keyRemoteUrl = "jarvis_pais_remote_url"
    private let keyPin = "jarvis_pais_pin"
    private let keyLastId = "jarvis_pais_last_id"

    var activeUrl: String {
        get { defaults.string(forKey: keyUrl) ?? "" }
        set { defaults.set(newValue, forKey: keyUrl) }
    }

    var activeRemoteUrl: String {
        get { defaults.string(forKey: keyRemoteUrl) ?? "" }
        set { defaults.set(newValue, forKey: keyRemoteUrl) }
    }

    var savedPin: String {
        get { defaults.string(forKey: keyPin) ?? "" }
        set { defaults.set(newValue, forKey: keyPin) }
    }

    override init() {
        super.init()
        UNUserNotificationCenter.current().delegate = self
    }

    func ativarComPin(_ pin: String) {
        let limpo = pin.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !limpo.isEmpty else { return }
        savedPin = limpo
        UNUserNotificationCenter.current().requestAuthorization(options: [.alert, .sound, .badge]) { _, _ in }
        iniciarPolling()
    }

    func iniciarPolling() {
        guard !activeUrl.isEmpty, !savedPin.isEmpty else { return }
        DispatchQueue.main.async {
            self.timer?.invalidate()
            self.ativo = true
            self.consultarAgora()
            self.timer = Timer.scheduledTimer(withTimeInterval: 10.0, repeats: true) { [weak self] _ in
                self?.consultarAgora()
            }
        }
    }

    func parar() {
        DispatchQueue.main.async {
            self.timer?.invalidate()
            self.timer = nil
            self.ativo = false
        }
    }

    private func consultarAgora() {
        let base = activeUrl
        let remoto = activeRemoteUrl
        let pin = savedPin
        guard !base.isEmpty, !pin.isEmpty else { return }
        let lastId = defaults.integer(forKey: keyLastId)

        Task {
            // O Swift não aceita "await" depois de "??": a segunda tentativa (fora de casa) vai num if
            var resp = await buscar(baseUrl: base, pin: pin, desdeId: lastId)
            if resp == nil && !remoto.isEmpty && remoto != base {
                resp = await buscar(baseUrl: remoto, pin: pin, desdeId: lastId)
            }
            guard let json = resp, (json["ok"] as? Bool) == true else { return }

            let ultimoId = (json["ultimo_id"] as? Int) ?? lastId
            let pendentes = (json["pendentes_loja"] as? Int) ?? (json["resgates_pendentes"] as? Int) ?? 0
            let eventos = (json["eventos"] as? [[String: Any]]) ?? []

            if lastId == 0 {
                if ultimoId > 0 { defaults.set(ultimoId, forKey: keyLastId) }
                if pendentes > 0 {
                    dispararNotificacao(
                        id: "pendentes-\(ultimoId)",
                        titulo: "🎁 Pedido pendente na Loja!",
                        mensagem: "Ha \(pendentes) recompensa(s) aguardando entrega na aba Tesouros.",
                        aba: "tesouros"
                    )
                }
                return
            }

            var maxId = lastId
            for ev in eventos {
                let evId = (ev["id"] as? Int) ?? 0
                if evId > maxId { maxId = evId }
                let tit = (ev["titulo"] as? String) ?? "Alerta Nobi Kids"
                let msg = (ev["mensagem"] as? String) ?? ""
                let aba = (ev["aba_destino"] as? String) ?? "status"
                dispararNotificacao(id: "ev-\(evId)", titulo: tit, mensagem: msg, aba: aba)
            }
            if maxId > lastId {
                defaults.set(maxId, forKey: keyLastId)
            }
        }
    }

    private func buscar(baseUrl: String, pin: String, desdeId: Int) async -> [String: Any]? {
        guard let url = URL(string: "\(baseUrl)/api/admin/eventos?desde_id=\(desdeId)&cripto=1") else { return nil }
        var req = URLRequest(url: url, timeoutInterval: 6.0)
        req.setValue(pin, forHTTPHeaderField: "X-Sync-Password")
        req.setValue(pin, forHTTPHeaderField: "X-Admin-Pin")
        req.setValue("aes-256-gcm", forHTTPHeaderField: "X-Jarvis-Crypto")
        req.setValue("application/json", forHTTPHeaderField: "Accept")
        do {
            let (data, response) = try await URLSession.shared.data(for: req)
            guard let http = response as? HTTPURLResponse, http.statusCode == 200 else { return nil }
            guard let raw = try JSONSerialization.jsonObject(with: data) as? [String: Any] else { return nil }
            if (raw["criptografado"] as? Bool) == true, let env = raw["envelope"] as? [String: Any] {
                return Aes256SyncCryptoIOS.descriptografarEnvelope(env, senha: pin)
            }
            return raw
        } catch {
            return nil
        }
    }

    private func dispararNotificacao(id: String, titulo: String, mensagem: String, aba: String) {
        let content = UNMutableNotificationContent()
        content.title = titulo
        content.body = mensagem
        content.sound = .default
        content.userInfo = ["aba_destino": aba]
        let req = UNNotificationRequest(identifier: id, content: content, trigger: nil)
        UNUserNotificationCenter.current().add(req)
    }

    func userNotificationCenter(_ center: UNUserNotificationCenter, willPresent notification: UNNotification) async -> UNNotificationPresentationOptions {
        return [.banner, .sound, .badge]
    }

    func userNotificationCenter(_ center: UNUserNotificationCenter, didReceive response: UNNotificationResponse) async {
        let aba = (response.notification.request.content.userInfo["aba_destino"] as? String) ?? "status"
        await MainActor.run {
            self.tabSolicitada = aba
            self.pedidosDeAba += 1
        }
    }
}
