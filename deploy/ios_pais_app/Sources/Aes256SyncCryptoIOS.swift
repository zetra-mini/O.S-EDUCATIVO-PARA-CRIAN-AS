import Foundation
import CommonCrypto
import CryptoKit

/// Criptografia autenticada AES-256-GCM + PBKDF2-HMAC-SHA256 nativa Apple (iOS 15+).
/// 100% interoperavel bit a bit com Python (seguranca_aes.py), Android Java e Web/PWA.
enum Aes256SyncCryptoIOS {
    static let aadPadrao = "jarvis-sync-v1"
    static let defaultIterations = 100_000

    static func derivarChave256(senha: String, saltB64: String, iteracoes: Int = defaultIterations) -> SymmetricKey? {
        guard let saltData = Data(base64Encoded: saltB64), !saltData.isEmpty else { return nil }
        let passData = Array(senha.utf8)
        var derived = [UInt8](repeating: 0, count: 32)
        let status = saltData.withUnsafeBytes { saltRaw -> Int32 in
            guard let saltPtr = saltRaw.bindMemory(to: UInt8.self).baseAddress else { return -1 }
            return CCKeyDerivationPBKDF(
                CCPBKDFAlgorithm(kCCPBKDF2),
                senha,
                passData.count,
                saltPtr,
                saltData.count,
                CCPseudoRandomAlgorithm(kCCPRFHmacAlgSHA256),
                UInt32(iteracoes),
                &derived,
                derived.count
            )
        }
        guard status == kCCSuccess else { return nil }
        return SymmetricKey(data: Data(derived))
    }

    static func criptografarEnvelope(payload: [String: Any], senha: String, saltB64: String, aad: String = aadPadrao, iteracoes: Int = defaultIterations) -> [String: Any]? {
        guard let key = derivarChave256(senha: senha, saltB64: saltB64, iteracoes: iteracoes),
              let plain = try? JSONSerialization.data(withJSONObject: payload),
              let aadData = aad.data(using: .utf8) else { return nil }
        do {
            let nonce = AES.GCM.Nonce()
            let sealed = try AES.GCM.seal(plain, using: key, nonce: nonce, authenticating: aadData)
            var ctTag = Data()
            ctTag.append(sealed.ciphertext)
            ctTag.append(sealed.tag)
            return [
                "enc": "AES-256-GCM",
                "v": 1,
                "kdf": "PBKDF2-SHA256",
                "iter": iteracoes,
                "salt": saltB64,
                "iv": Data(nonce).base64EncodedString(),
                "aad": aad,
                "ct": ctTag.base64EncodedString(),
            ]
        } catch {
            return nil
        }
    }

    static func descriptografarEnvelope(_ env: [String: Any], senha: String, aadEsperado: String = aadPadrao) -> [String: Any]? {
        guard (env["enc"] as? String) == "AES-256-GCM",
              (env["v"] as? Int) == 1,
              let saltB64 = env["salt"] as? String,
              let ivB64 = env["iv"] as? String,
              let ctB64 = env["ct"] as? String,
              let ivData = Data(base64Encoded: ivB64),
              let ctTag = Data(base64Encoded: ctB64),
              ivData.count == 12,
              ctTag.count >= 16 else { return nil }

        let aad = (env["aad"] as? String) ?? ""
        if !aadEsperado.isEmpty && aad != aadEsperado { return nil }
        let iter = (env["iter"] as? Int) ?? defaultIterations
        guard let key = derivarChave256(senha: senha, saltB64: saltB64, iteracoes: iter),
              let aadData = aad.data(using: .utf8) else { return nil }

        do {
            let nonce = try AES.GCM.Nonce(data: ivData)
            let ct = ctTag.prefix(ctTag.count - 16)
            let tag = ctTag.suffix(16)
            let box = try AES.GCM.SealedBox(nonce: nonce, ciphertext: ct, tag: tag)
            let plain = try AES.GCM.open(box, using: key, authenticating: aadData)
            return try JSONSerialization.jsonObject(with: plain) as? [String: Any]
        } catch {
            return nil
        }
    }
}
