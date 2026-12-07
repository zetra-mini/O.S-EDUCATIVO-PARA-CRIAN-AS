import Foundation
import Darwin

/// Dispositivo JARVIS Kids OS descoberto automaticamente na rede Wi-Fi.
struct DispositivoJarvis: Identifiable, Codable, Equatable {
    var id: String { urlLan }
    let nomeCrianca: String
    let dispositivo: String
    let versao: String
    let ip: String
    let porta: Int
    let urlLan: String
    let urlRemota: String
}

/// Cliente nativo iOS de descoberta automatica UDP (porta 41234), espelhado com o Android.
enum LanDiscoveryIOS {
    static let discoveryPort: UInt16 = 41234
    static let discoveryToken = "JARVIS_KIDS_DISCOVER_V1"

    static func normalizarBaseUrl(_ raw: String) -> String {
        var url = raw.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !url.isEmpty else { return "" }
        if !url.hasPrefix("http://") && !url.hasPrefix("https://") {
            if url.contains(".trycloudflare.com") || url.contains(".ngrok") {
                url = "https://" + url
            } else {
                url = "http://" + url
            }
        }
        if let comps = URLComponents(string: url), let scheme = comps.scheme, let host = comps.host {
            var base = "\(scheme)://\(host)"
            if let port = comps.port {
                base += ":\(port)"
            } else if scheme == "http" && host.allSatisfy({ $0.isNumber || $0 == "." }) {
                base += ":8000"
            }
            return base
        }
        return url.trimmingCharacters(in: CharacterSet(charactersIn: "/"))
    }

    static func descobrir(timeoutSec: Double = 1.6) async -> [DispositivoJarvis] {
        await withCheckedContinuation { cont in
            DispatchQueue.global(qos: .userInitiated).async {
                cont.resume(returning: descobrirSync(timeoutSec: timeoutSec))
            }
        }
    }

    private static func coletarBroadcasts() -> [String] {
        var alvos: Set<String> = ["255.255.255.255"]
        var ifaddr: UnsafeMutablePointer<ifaddrs>?
        if getifaddrs(&ifaddr) == 0, let first = ifaddr {
            defer { freeifaddrs(ifaddr) }
            var ptr: UnsafeMutablePointer<ifaddrs>? = first
            while let cur = ptr {
                let flags = Int32(cur.pointee.ifa_flags)
                if (flags & IFF_UP) != 0, (flags & IFF_BROADCAST) != 0,
                   let dst = cur.pointee.ifa_dstaddr,
                   dst.pointee.sa_family == UInt8(AF_INET) {
                    var host = [CChar](repeating: 0, count: Int(NI_MAXHOST))
                    if getnameinfo(dst, socklen_t(dst.pointee.sa_len), &host, socklen_t(host.count), nil, 0, NI_NUMERICHOST) == 0 {
                        let ip = String(cString: host)
                        if !ip.isEmpty { alvos.insert(ip) }
                    }
                }
                ptr = cur.pointee.ifa_next
            }
        }
        return Array(alvos)
    }

    private static func descobrirSync(timeoutSec: Double) -> [DispositivoJarvis] {
        let fd = socket(AF_INET, SOCK_DGRAM, IPPROTO_UDP)
        guard fd >= 0 else { return [] }
        defer { close(fd) }

        var yes: Int32 = 1
        setsockopt(fd, SOL_SOCKET, SO_BROADCAST, &yes, socklen_t(MemoryLayout<Int32>.size))

        var tv = timeval(tv_sec: 0, tv_usec: 300_000)
        setsockopt(fd, SOL_SOCKET, SO_RCVTIMEO, &tv, socklen_t(MemoryLayout<timeval>.size))

        let payload = Array(discoveryToken.utf8)
        let alvos = coletarBroadcasts()

        for tentativa in 0..<2 {
            for ipStr in alvos {
                var addr = sockaddr_in()
                addr.sin_len = UInt8(MemoryLayout<sockaddr_in>.size)
                addr.sin_family = sa_family_t(AF_INET)
                addr.sin_port = discoveryPort.bigEndian
                inet_pton(AF_INET, ipStr, &addr.sin_addr)
                _ = withUnsafePointer(to: &addr) {
                    $0.withMemoryRebound(to: sockaddr.self, capacity: 1) { sa in
                        sendto(fd, payload, payload.count, 0, sa, socklen_t(MemoryLayout<sockaddr_in>.size))
                    }
                }
            }
            if tentativa == 0 { usleep(140_000) }
        }

        var encontrados: [String: DispositivoJarvis] = [:]
        let fim = Date().addingTimeInterval(max(0.5, timeoutSec))
        var buf = [UInt8](repeating: 0, count: 4096)

        while Date() < fim {
            var src = sockaddr_in()
            var srcLen = socklen_t(MemoryLayout<sockaddr_in>.size)
            let n = withUnsafeMutablePointer(to: &src) {
                $0.withMemoryRebound(to: sockaddr.self, capacity: 1) { sa in
                    recvfrom(fd, &buf, buf.count, 0, sa, &srcLen)
                }
            }
            guard n > 0 else { continue }
            let data = Data(buf[0..<n])
            guard let json = try? JSONSerialization.jsonObject(with: data) as? [String: Any] else { continue }
            let ident = (json["app"] as? String) ?? (json["service"] as? String) ?? ""
            guard ident == "jarvis-kids-os" else { continue }

            var ipBuf = [CChar](repeating: 0, count: Int(INET_ADDRSTRLEN))
            inet_ntop(AF_INET, &src.sin_addr, &ipBuf, socklen_t(INET_ADDRSTRLEN))
            let ipOrigem = String(cString: ipBuf)
            let ipFinal = (!ipOrigem.isEmpty && ipOrigem != "127.0.0.1") ? ipOrigem : ((json["ip"] as? String) ?? "")
            guard !ipFinal.isEmpty else { continue }

            let porta = (json["porta"] as? Int) ?? 8000
            let urlLan = "http://\(ipFinal):\(porta)"
            encontrados[urlLan] = DispositivoJarvis(
                nomeCrianca: (json["nome_crianca"] as? String) ?? "JARVIS Kids",
                dispositivo: (json["dispositivo"] as? String) ?? "aparelho",
                versao: (json["versao"] as? String) ?? "",
                ip: ipFinal,
                porta: porta,
                urlLan: urlLan,
                urlRemota: (json["url_remota"] as? String) ?? ""
            )
        }
        return Array(encontrados.values)
    }
}
