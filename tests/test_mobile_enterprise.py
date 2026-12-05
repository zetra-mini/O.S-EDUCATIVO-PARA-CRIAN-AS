import asyncio
import json
import os
import sys
import unittest
import xml.etree.ElementTree as ET

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

import run_server as rs
from microdot.test_client import TestClient

ROOT_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ANDROID_DIR = os.path.join(ROOT_DIR, "deploy", "android_app")
JAVA_DIR = os.path.join(ANDROID_DIR, "app", "src", "main", "java", "br", "com", "jarviskids", "os")


class TestMobileEnterprise(unittest.TestCase):
    def test_android_manifest_and_device_admin_xml_valid(self):
        manifest_path = os.path.join(ANDROID_DIR, "app", "src", "main", "AndroidManifest.xml")
        admin_xml_path = os.path.join(ANDROID_DIR, "app", "src", "main", "res", "xml", "device_admin_receiver.xml")

        tree = ET.parse(manifest_path)
        root = tree.getroot()
        ns = {"android": "http://schemas.android.com/apk/res/android"}

        perms = {
            el.attrib.get(f"{{{ns['android']}}}name")
            for el in root.findall("uses-permission")
        }
        self.assertIn("android.permission.CAMERA", perms)
        self.assertIn("android.permission.RECORD_AUDIO", perms)
        self.assertIn("android.permission.RECEIVE_BOOT_COMPLETED", perms)

        manifest_txt = open(manifest_path, "r", encoding="utf-8").read()
        self.assertIn("JarvisDeviceAdminReceiver", manifest_txt)
        self.assertIn("BootReceiver", manifest_txt)
        self.assertIn("android.intent.category.HOME", manifest_txt)
        self.assertIn('android:lockTaskMode="if_whitelisted"', manifest_txt)

        admin_tree = ET.parse(admin_xml_path)
        self.assertEqual(admin_tree.getroot().tag, "device-admin")

    def test_android_java_sources_have_no_androidx_and_include_enterprise_controls(self):
        expected_files = ("MainActivity.java", "JarvisDeviceAdminReceiver.java", "BootReceiver.java")
        for fname in expected_files:
            fpath = os.path.join(JAVA_DIR, fname)
            self.assertTrue(os.path.isfile(fpath), f"Arquivo Java ausente: {fname}")
            src = open(fpath, "r", encoding="utf-8").read()
            self.assertNotIn("androidx.", src, f"{fname} não deve depender de AndroidX no build nativo")

        main_src = open(os.path.join(JAVA_DIR, "MainActivity.java"), "r", encoding="utf-8").read()
        self.assertIn("RESOURCE_VIDEO_CAPTURE", main_src)
        self.assertIn("startLockTask", main_src)
        self.assertIn("JarvisAndroidBridge", main_src)
        self.assertIn("/api/admin/pin/verificar", main_src)
        self.assertIn("CookieManager", main_src)

    def test_build_apk_script_compiles_resources_and_all_java_sources(self):
        build_sh = open(os.path.join(ANDROID_DIR, "build_apk.sh"), "r", encoding="utf-8").read()
        styles_xml = open(os.path.join(ANDROID_DIR, "app", "src", "main", "res", "values", "styles.xml"), "r", encoding="utf-8").read()
        app_gradle = open(os.path.join(ANDROID_DIR, "app", "build.gradle"), "r", encoding="utf-8").read()
        root_gradle = open(os.path.join(ANDROID_DIR, "build.gradle"), "r", encoding="utf-8").read()
        bootstrap_py = os.path.join(ANDROID_DIR, "app", "src", "main", "python", "android_bootstrap.py")
        embedded_java = os.path.join(JAVA_DIR, "EmbeddedPythonServer.java")

        self.assertIn('aapt2" compile', build_sh)
        self.assertIn("--auto-add-overlay", build_sh)
        self.assertNotIn("-R build/res.zip", build_sh)
        self.assertNotIn("Theme.AppCompat", styles_xml)
        self.assertIn('find app/src/main/java -name "*.java"', build_sh)
        self.assertIn("assembleDebug", build_sh)
        self.assertIn("com.chaquo.python", root_gradle)
        self.assertIn("com.chaquo.python", app_gradle)
        self.assertTrue(os.path.isfile(bootstrap_py))
        self.assertTrue(os.path.isfile(embedded_java))

    def test_hud_mobile_responsiveness_and_front_camera(self):
        hud = open(os.path.join(ROOT_DIR, "templates", "hud_jarvis.html"), "r", encoding="utf-8").read()
        self.assertIn("viewport-fit=cover", hud)
        self.assertIn("safe-area-inset", hud)
        self.assertIn("facingMode: 'user'", hud)
        self.assertIn("JarvisAndroidBridge", hud)
        self.assertIn("max-width: 820px", hud)
        self.assertIn("minmax(360px", hud)
        self.assertIn("touch-action:none", hud)
        self.assertIn("star.onpointerdown = pegarEstrela", hud)
        self.assertIn("arena.addEventListener('touchstart'", hud)
        self.assertIn("snakeCanvas.addEventListener('touchstart'", hud)

    def test_manifest_kiosk_endpoint(self):
        client = TestClient(rs.app)

        async def run():
            res = await client.get("/manifest-kiosk.json")
            self.assertEqual(res.status_code, 200)
            self.assertIn("application/manifest+json", res.headers.get("Content-Type", ""))
            data = json.loads(res.body.decode("utf-8"))
            self.assertEqual(data.get("start_url"), "/")
            self.assertEqual(data.get("display"), "fullscreen")

        asyncio.run(run())

    def test_headless_backend_without_tkinter_and_dialog_without_setmessage(self):
        import importlib
        saved_tk = sys.modules.get("tkinter")
        saved_gtm = sys.modules.get("gestao_tempo_midia")
        try:
            sys.modules["tkinter"] = None
            sys.modules.pop("gestao_tempo_midia", None)
            mod = importlib.import_module("gestao_tempo_midia")
            self.assertIsNone(mod.tk)
        finally:
            if saved_tk is not None:
                sys.modules["tkinter"] = saved_tk
            else:
                sys.modules.pop("tkinter", None)
            if saved_gtm is not None:
                sys.modules["gestao_tempo_midia"] = saved_gtm

        main_src = open(os.path.join(JAVA_DIR, "MainActivity.java"), "r", encoding="utf-8").read()
        inicio_idx = main_src.index("private void exibirDialogoPrimeiroAcesso()")
        fim_idx = main_src.index("private void exibirMenuModo()", inicio_idx)
        dialogo_bloco = main_src[inicio_idx:fim_idx]
        self.assertIn("setItems(", dialogo_bloco)
        self.assertNotIn("setMessage(", dialogo_bloco)

    def test_jarvis_data_dir_support_and_android_bootstrap_syntax(self):
        import py_compile
        bootstrap_py = os.path.join(ANDROID_DIR, "app", "src", "main", "python", "android_bootstrap.py")
        py_compile.compile(bootstrap_py, doraise=True)

        for fname in ("banco_dados.py", "seguranca_aes.py", "jarvis_brain.py", "gestao_tempo_midia.py", "voz_jarvis.py", "escuta_jarvis.py"):
            src = open(os.path.join(ROOT_DIR, fname), "r", encoding="utf-8").read()
            self.assertIn("JARVIS_DATA_DIR", src, f"{fname} deve suportar JARVIS_DATA_DIR para Android")

        brain_src = open(os.path.join(ROOT_DIR, "jarvis_brain.py"), "r", encoding="utf-8").read()
        self.assertIn("JARVIS_ANDROID_EMBEDDED", brain_src)

        main_src = open(os.path.join(JAVA_DIR, "MainActivity.java"), "r", encoding="utf-8").read()
        self.assertIn("speakNative", main_src)
        self.assertIn("startNativeSpeechRecognition", main_src)
        self.assertIn("voltarTelaModal", main_src)

        hud_src = open(os.path.join(ROOT_DIR, "templates", "hud_jarvis.html"), "r", encoding="utf-8").read()
        self.assertIn("__onAndroidSpeechResult", hud_src)
