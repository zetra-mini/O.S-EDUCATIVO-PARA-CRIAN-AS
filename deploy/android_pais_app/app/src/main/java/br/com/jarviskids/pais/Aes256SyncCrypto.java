package br.com.jarviskids.pais;

import android.util.Base64;

import org.json.JSONObject;

import java.nio.charset.StandardCharsets;
import java.security.SecureRandom;

import javax.crypto.Cipher;
import javax.crypto.SecretKeyFactory;
import javax.crypto.spec.GCMParameterSpec;
import javax.crypto.spec.PBEKeySpec;
import javax.crypto.spec.SecretKeySpec;

/**
 * Criptografia autenticada AES-256-GCM + PBKDF2-HMAC-SHA256 nativa do Android.
 * 100% interoperavel bit a bit com Python (seguranca_aes.py), iOS Swift e Web/PWA.
 */
public final class Aes256SyncCrypto {

    public static final String AAD_PADRAO = "jarvis-sync-v1";
    public static final int DEFAULT_ITERATIONS = 100000;

    private Aes256SyncCrypto() {}

    public static byte[] derivarChave256(String senha, String saltB64, int iteracoes) throws Exception {
        byte[] salt = Base64.decode(saltB64, Base64.DEFAULT);
        PBEKeySpec spec = new PBEKeySpec(senha.toCharArray(), salt, iteracoes, 256);
        SecretKeyFactory skf = SecretKeyFactory.getInstance("PBKDF2WithHmacSHA256");
        try {
            return skf.generateSecret(spec).getEncoded();
        } finally {
            spec.clearPassword();
        }
    }

    public static JSONObject criptografarEnvelope(JSONObject payload, String senha, String saltB64, String aad, int iteracoes) throws Exception {
        String aadStr = (aad != null && !aad.isEmpty()) ? aad : AAD_PADRAO;
        int it = iteracoes >= 10000 ? iteracoes : DEFAULT_ITERATIONS;
        byte[] keyBytes = derivarChave256(senha, saltB64, it);
        byte[] iv = new byte[12];
        new SecureRandom().nextBytes(iv);

        Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding");
        cipher.init(Cipher.ENCRYPT_MODE, new SecretKeySpec(keyBytes, "AES"), new GCMParameterSpec(128, iv));
        cipher.updateAAD(aadStr.getBytes(StandardCharsets.UTF_8));
        byte[] ctTag = cipher.doFinal(payload.toString().getBytes(StandardCharsets.UTF_8));

        JSONObject env = new JSONObject();
        env.put("enc", "AES-256-GCM");
        env.put("v", 1);
        env.put("kdf", "PBKDF2-SHA256");
        env.put("iter", it);
        env.put("salt", saltB64);
        env.put("iv", Base64.encodeToString(iv, Base64.NO_WRAP));
        env.put("aad", aadStr);
        env.put("ct", Base64.encodeToString(ctTag, Base64.NO_WRAP));
        return env;
    }

    public static JSONObject descriptografarEnvelope(JSONObject env, String senha, String aadEsperado) {
        if (env == null || senha == null || senha.isEmpty()) return null;
        try {
            if (!"AES-256-GCM".equals(env.optString("enc")) || env.optInt("v", 0) != 1) {
                return null;
            }
            String aad = env.optString("aad", "");
            if (aadEsperado != null && !aadEsperado.isEmpty() && !aadEsperado.equals(aad)) {
                return null;
            }
            String saltB64 = env.optString("salt", "");
            int iter = env.optInt("iter", DEFAULT_ITERATIONS);
            byte[] iv = Base64.decode(env.optString("iv", ""), Base64.DEFAULT);
            byte[] ctTag = Base64.decode(env.optString("ct", ""), Base64.DEFAULT);
            if (iv.length != 12 || ctTag.length < 16) return null;

            byte[] keyBytes = derivarChave256(senha, saltB64, iter);
            Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding");
            cipher.init(Cipher.DECRYPT_MODE, new SecretKeySpec(keyBytes, "AES"), new GCMParameterSpec(128, iv));
            if (!aad.isEmpty()) {
                cipher.updateAAD(aad.getBytes(StandardCharsets.UTF_8));
            }
            byte[] plain = cipher.doFinal(ctTag);
            return new JSONObject(new String(plain, StandardCharsets.UTF_8));
        } catch (Exception e) {
            return null;
        }
    }
}
