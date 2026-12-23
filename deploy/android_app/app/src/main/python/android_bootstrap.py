"""Bootstrap Python embutido via Chaquopy para o JARVIS Kids OS Android."""

import os
import sys
import threading
import traceback

_BOOT_LOCK = threading.Lock()
_SERVER_STARTED = False


def iniciar_servidor_embutido(data_dir: str, porta: int = 8000) -> str:
    """Inicia o servidor ASGI/WSGI Microdot dentro do processo Android."""
    global _SERVER_STARTED

    os.makedirs(data_dir, exist_ok=True)
    log_erro = os.path.join(data_dir, "android_boot_error.log")

    with _BOOT_LOCK:
        if _SERVER_STARTED:
            return "ALREADY_RUNNING"
        _SERVER_STARTED = True

    try:
        if os.path.exists(log_erro):
            try:
                os.remove(log_erro)
            except OSError:
                pass

        os.environ["JARVIS_DATA_DIR"] = data_dir
        os.environ["JARVIS_PORT"] = str(porta)
        os.environ["JARVIS_ANDROID_EMBEDDED"] = "1"

        try:
            import certifi

            os.environ.setdefault("SSL_CERT_FILE", certifi.where())
            os.environ.setdefault("REQUESTS_CA_BUNDLE", certifi.where())
        except Exception:
            pass

        base_app_dir = os.path.join(os.path.dirname(os.path.abspath(__file__)), "jarvis_app")
        if base_app_dir not in sys.path:
            sys.path.insert(0, base_app_dir)
        os.chdir(base_app_dir)

        import run_server

        try:
            run_server.tunnel_mgr.religar_se_estava_ligado()  # domínio próprio que os pais deixaram ligado
        except Exception:
            pass
        run_server.app.run(host="0.0.0.0", port=int(porta), debug=False)
        return "STOPPED"
    except Exception:
        with _BOOT_LOCK:
            _SERVER_STARTED = False
        err = traceback.format_exc()
        try:
            with open(log_erro, "w", encoding="utf-8") as f:
                f.write(err)
        except Exception:
            pass
        return err
