package br.com.jarviskids.os;

import java.io.File;
import java.io.FileInputStream;
import java.nio.charset.Charset;
import java.security.MessageDigest;

/**
 * Confere o PIN quando o servidor local está fora do ar (ao ligar o celular, ou se ele cair), com o
 * resumo que o servidor grava em jarvis_data/pin_local.dat (jarvis_brain.py, mesma conta dos dois lados).
 * Sem o arquivo, os pais ainda não criaram um PIN: vale o de fábrica.
 */
final class PinLocal {
    private static final int VOLTAS = 20000;
    private static final Charset UTF8 = Charset.forName("UTF-8");

    private PinLocal() {
    }

    static boolean confere(File arquivo, String pin) {
        if (pin == null) return false;
        if (arquivo == null || !arquivo.isFile()) return "1234".equals(pin);
        try (FileInputStream in = new FileInputStream(arquivo)) {
            byte[] buf = new byte[256];
            int n = in.read(buf);
            String[] partes = new String(buf, 0, Math.max(n, 0), UTF8).trim().split(":");
            if (partes.length != 2) return false;
            byte[] sal = partes[0].getBytes(UTF8);
            MessageDigest md = MessageDigest.getInstance("SHA-256");
            md.update(sal);
            byte[] resumo = md.digest(pin.getBytes(UTF8));
            for (int i = 0; i < VOLTAS; i++) {
                md.update(resumo);
                resumo = md.digest(sal);
            }
            StringBuilder hex = new StringBuilder();
            for (byte b : resumo) hex.append(String.format("%02x", b & 0xff));
            return MessageDigest.isEqual(hex.toString().getBytes(UTF8), partes[1].getBytes(UTF8));
        } catch (Exception e) {
            return false;
        }
    }
}
