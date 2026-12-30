import os
import sys
import json
import asyncio
import unittest

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from run_server import app, brain
from microdot.test_client import TestClient

class TestApiServer(unittest.TestCase):
    def setUp(self):
        self.client = TestClient(app)

    def test_api_state_returns_config(self):
        async def run():
            res = await self.client.get('/api/state')
            self.assertEqual(res.status_code, 200)
            data = res.json
            self.assertIn('config', data)
            self.assertIn('active_provider', data['config'])
            self.assertIn('child_name', data['config'])
        asyncio.run(run())

    def test_api_config_persists_provider(self):
        async def run():
            # Salva provedor opencode
            payload = json.dumps({"active_provider": "opencode", "mode": "opencode"})
            res = await self.client.post('/api/config', body=payload, headers={'Content-Type': 'application/json'})
            self.assertEqual(res.status_code, 200)
            data = res.json
            self.assertTrue(data.get("ok"))
            self.assertEqual(data.get("config", {}).get("active_provider"), "opencode")

            # Verifica se /api/state reflete o novo provedor
            res_state = await self.client.get('/api/state')
            self.assertEqual(res_state.json.get("config", {}).get("active_provider"), "opencode")

            # Restaura para o padrão
            await self.client.post('/api/config', body=json.dumps({"active_provider": "ollama", "mode": "ollama"}), headers={'Content-Type': 'application/json'})
        asyncio.run(run())

    def test_api_config_saves_gemini_key_cleanly(self):
        async def run():
            chave_anterior = brain.config.get("gemini_api_key", "")
            prov_anterior = brain.config.get("active_provider", "ollama")
            try:
                payload = json.dumps({
                    "active_provider": "gemini",
                    "mode": "gemini",
                    "gemini_api_key": "  AIzaSyTestKey12345  ",
                })
                res = await self.client.post('/api/config', body=payload, headers={'Content-Type': 'application/json'})
                self.assertEqual(res.status_code, 200)
                data = res.json
                self.assertTrue(data.get("ok"))
                self.assertEqual(data.get("config", {}).get("active_provider"), "gemini")
                self.assertTrue(data.get("config", {}).get("has_gemini_key"))
                self.assertEqual(brain.get_effective_gemini_key(), "AIzaSyTestKey12345")
            finally:
                brain.config["gemini_api_key"] = chave_anterior
                brain.config["active_provider"] = prov_anterior
                brain.config["mode"] = prov_anterior
                brain.save_config()
        asyncio.run(run())

    def test_parental_pin_verification(self):
        async def run():
            pin_anterior = brain.config.get("parental_pin", "1234")
            brain.config["parental_pin"] = "1234"
            try:
                # Teste de verificação com PIN de contingência padrão "1234" ou "56"
                res = await self.client.post('/api/parental/verify-pin', body=json.dumps({"pin": "1234"}), headers={'Content-Type': 'application/json'})
                self.assertEqual(res.status_code, 200)
                self.assertTrue(res.json.get("ok"))

                res_math = await self.client.post('/api/parental/verify-pin', body=json.dumps({"pin": "56"}), headers={'Content-Type': 'application/json'})
                self.assertEqual(res_math.status_code, 200)
                self.assertTrue(res_math.json.get("ok"))

                # Teste com PIN inválido
                res_err = await self.client.post('/api/parental/verify-pin', body=json.dumps({"pin": "999999"}), headers={'Content-Type': 'application/json'})
                self.assertEqual(res_err.status_code, 401)
                self.assertFalse(res_err.json.get("ok"))
            finally:
                brain.config["parental_pin"] = pin_anterior
        asyncio.run(run())

    def test_parental_pin_change(self):
        async def run():
            pin_anterior = brain.config.get("parental_pin", "1234")
            try:
                # Define novo PIN válido (4 dígitos)
                res = await self.client.post('/api/parental/change-pin', body=json.dumps({"pin": "4321"}), headers={'Content-Type': 'application/json'})
                self.assertEqual(res.status_code, 200)
                self.assertTrue(res.json.get("ok"))

                # Testa novo PIN
                res_val = await self.client.post('/api/parental/verify-pin', body=json.dumps({"pin": "4321"}), headers={'Content-Type': 'application/json'})
                self.assertEqual(res_val.status_code, 200)
                self.assertTrue(res_val.json.get("ok"))

                # Garante que os códigos padrão ("1234" e "56") NÃO burlam um PIN exclusivo definido pelos pais
                res_bypass_1 = await self.client.post('/api/parental/verify-pin', body=json.dumps({"pin": "1234"}), headers={'Content-Type': 'application/json'})
                self.assertEqual(res_bypass_1.status_code, 401)
                self.assertFalse(res_bypass_1.json.get("ok"))

                res_bypass_2 = await self.client.post('/api/parental/verify-pin', body=json.dumps({"pin": "56"}), headers={'Content-Type': 'application/json'})
                self.assertEqual(res_bypass_2.status_code, 401)
                self.assertFalse(res_bypass_2.json.get("ok"))
            finally:
                brain.config["parental_pin"] = pin_anterior or "1234"
                brain.save_config()
        asyncio.run(run())

    def test_static_mediapipe_wasm_and_icons(self):
        async def run():
            res_wasm = await self.client.get('/static/vendor/mediapipe/hands_solution_simd_wasm_bin.wasm')
            self.assertEqual(res_wasm.status_code, 200)
            self.assertIn('application/wasm', res_wasm.headers.get('Content-Type', ''))

            res_pb = await self.client.get('/static/vendor/mediapipe/hands.binarypb')
            self.assertEqual(res_pb.status_code, 200)

            res_icon = await self.client.get('/static/icons/icon-192.png')
            self.assertEqual(res_icon.status_code, 200)
            self.assertIn('image/png', res_icon.headers.get('Content-Type', ''))
        asyncio.run(run())

    def test_estatisticas_fala_endpoint(self):
        async def run():
            res = await self.client.get('/api/estatisticas/fala')
            self.assertEqual(res.status_code, 200)
            self.assertTrue(res.json.get("ok"))
            self.assertIn("total_palavras_treinadas", res.json)
        asyncio.run(run())

    def test_api_livros(self):
        async def run():
            res = await self.client.get('/api/livros')
            self.assertEqual(res.status_code, 200)
            data = res.json
            books = data.get("livros", data.get("books", data)) if isinstance(data, dict) else data
            self.assertIsInstance(books, list)
            self.assertGreater(len(books), 0)
        asyncio.run(run())

if __name__ == '__main__':
    unittest.main()
