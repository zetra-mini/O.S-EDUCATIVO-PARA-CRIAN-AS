"""
Módulo de Presença Paterna e Mensagens Remotas da Família.
Transforma o computador em uma ponte afetiva segura entre o pai/mãe e a criança:
1. Tabela mensagens_familia no SQLite WAL.
2. Ciclo de status em tempo real: ENVIADA -> RECEBIDA -> ABERTA.
3. Rastreamento com hora exata para visualização no celular dos pais.
4. Notificação com envelope brilhante e modo foco na reprodução.
"""

import os
import base64
import time
import uuid
import shutil
import subprocess
from typing import Any, Dict, List, Optional
from banco_dados import db
from registro_falhas import falha_ignorada
from seguranca_aes import criptografar_texto_aes256, descriptografar_texto_aes256

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
UPLOADS_DIR = os.path.join(BASE_DIR, "static", "uploads_recados")
os.makedirs(UPLOADS_DIR, exist_ok=True)


def otimizar_video_480p(filepath: str) -> str:
    """
    Otimiza e redimensiona vídeos para no máximo 480px de largura/altura,
    com taxa de quadros (24 fps) e bitrate leve (~500k) para não sobrecarregar
    o hardware modesto do Netbook (Intel Atom N450 / GMA 3150 / 1GB RAM / tela 1024x600).
    Converte para MP4 H.264 Baseline com moov atom faststart.
    Se o ffmpeg falhar, não estiver presente ou der timeout, retorna o arquivo original com segurança.
    """
    ffmpeg_bin = shutil.which("ffmpeg")
    if not ffmpeg_bin or not os.path.exists(filepath):
        return filepath

    dir_name, base_name = os.path.split(filepath)
    name, _ = os.path.splitext(base_name)
    output_path = os.path.join(dir_name, f"{name}_480p.mp4")

    # Comando ultra leve e tolerante a streams sem áudio (-map 0:a?)
    cmd = [
        ffmpeg_bin,
        "-y",
        "-i", filepath,
        "-vf", "scale=min(480\\,iw):-2",
        "-r", "24",
        "-c:v", "libx264",
        "-profile:v", "baseline",
        "-level", "3.0",
        "-pix_fmt", "yuv420p",
        "-b:v", "450k",
        "-preset", "ultrafast",
        "-c:a", "aac",
        "-b:a", "64k",
        "-movflags", "+faststart",
        output_path,
    ]

    try:
        res = subprocess.run(cmd, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, timeout=20)
        if res.returncode == 0 and os.path.exists(output_path) and os.path.getsize(output_path) > 100:
            try:
                os.remove(filepath)
            except Exception:
                falha_ignorada()
            return output_path
    except Exception as e:
        print(f"Aviso: Otimização FFmpeg não aplicada (usando arquivo original): {e}")

    return filepath


class FamilyMessagesManager:
    """Gerencia o envio, entrega e confirmação de leitura das mensagens da família."""

    def __init__(self, database=db):
        self.db = database

    def salvar_midia_base64(self, midia_base64: str, tipo_padrao: str = "audio") -> tuple:
        """
        Decodifica string DataURL base64 e salva no disco com garantia de integridade.
        Retorna (tipo_detectado, url_relativa_arquivo).
        """
        if not midia_base64 or not isinstance(midia_base64, str):
            return (tipo_padrao, "")

        header = ""
        b64_data = midia_base64
        ext = "webm"
        tipo = tipo_padrao

        if ";base64," in midia_base64:
            header, b64_data = midia_base64.split(";base64,", 1)
        elif "," in midia_base64:
            header, b64_data = midia_base64.rsplit(",", 1)

        header_lower = header.lower()
        if "video" in header_lower:
            tipo = "video"
            if "mp4" in header_lower:
                ext = "mp4"
            elif "webm" in header_lower:
                ext = "webm"
            elif "quicktime" in header_lower or "mov" in header_lower:
                ext = "mov"
            else:
                ext = "webm"
        elif "audio" in header_lower:
            tipo = "audio"
            if "mp3" in header_lower or "mpeg" in header_lower:
                ext = "mp3"
            elif "wav" in header_lower:
                ext = "wav"
            elif "ogg" in header_lower:
                ext = "ogg"
            elif "m4a" in header_lower or "mp4" in header_lower:
                ext = "m4a"
            else:
                ext = "webm"

        # Limpeza de possíveis quebras de linha ou espaços
        b64_data = b64_data.strip().replace("\r", "").replace("\n", "").replace(" ", "+")
        # Garante padding correto para múltiplos de 4
        missing_padding = len(b64_data) % 4
        if missing_padding:
            b64_data += "=" * (4 - missing_padding)

        max_bytes = 20 * 1024 * 1024
        if len(b64_data) > int(max_bytes * 1.4):
            print("Aviso: Mídia excede o limite de segurança de 20MB.")
            return (tipo, "")

        filename = os.path.basename(f"recado_{int(time.time())}_{uuid.uuid4().hex[:6]}.{ext}")
        filepath = os.path.abspath(os.path.join(UPLOADS_DIR, filename))
        base_uploads = os.path.abspath(UPLOADS_DIR)
        if os.path.commonpath([base_uploads, filepath]) != base_uploads:
            return (tipo, "")

        try:
            file_bytes = base64.b64decode(b64_data, validate=False)
            if not file_bytes or len(file_bytes) < 12 or len(file_bytes) > max_bytes:
                print("Aviso: Dados de mídia Base64 vazios ou fora do limite permitido.")
                return (tipo, "")

            # Validação de assinatura binária real (Magic Bytes) para evitar scripts disfarçados
            header_bytes = file_bytes[:32]
            is_valid_media = (
                header_bytes.startswith(b"\x1a\x45\xdf\xa3")  # WebM / Matroska
                or (header_bytes[:4] == b"RIFF" and header_bytes[8:12] == b"WAVE")  # WAV
                or header_bytes.startswith(b"OggS")  # OGG
                or header_bytes.startswith(b"ID3")  # MP3 com ID3
                or (len(header_bytes) >= 2 and header_bytes[0] == 0xFF and (header_bytes[1] & 0xE0) == 0xE0)  # Frame MP3/AAC ADTS
                or (len(header_bytes) >= 12 and header_bytes[4:8] in (b"ftyp", b"moov", b"mdat", b"wide", b"free"))  # MP4/MOV/M4A
            )
            if not is_valid_media:
                print(f"Aviso: Assinatura binária (magic bytes) inválida para mídia '{ext}'.")
                return (tipo, "")

            with open(filepath, "wb") as f:
                f.write(file_bytes)

            filename_final = filename
            # Se for vídeo, tenta otimizar para MP4 480p Baseline, mas se falhar preserva original
            if tipo == "video":
                try:
                    caminho_otimizado = otimizar_video_480p(filepath)
                    filename_final = os.path.basename(caminho_otimizado)
                except Exception as e_opt:
                    print(f"Aviso ao otimizar vídeo ({e_opt}), mantendo original {filename}")
                    filename_final = filename

            url_relativa = f"/static/uploads_recados/{filename_final}"
            return (tipo, url_relativa)
        except Exception as e:
            print(f"Erro ao salvar midia de recado: {e}")
            return (tipo, "")

    def enviar_mensagem(
        self,
        remetente: str = "Papai",
        tipo: str = "texto",
        texto: str = "",
        caminho_midia: str = "",
        midia_base64: str = "",
    ) -> Dict[str, Any]:
        """Salva nova mensagem no SQLite via fila Single-Writer com status ENVIADA."""
        # Se for áudio ou vídeo, garante que a mídia é válida
        if tipo in ("audio", "video") or midia_base64:
            if midia_base64:
                tipo_detectado, midia_url = self.salvar_midia_base64(midia_base64, tipo_padrao=tipo)
                if midia_url:
                    caminho_midia = midia_url
                    tipo = tipo_detectado
                else:
                    return {
                        "sucesso": False,
                        "erro": f"Não foi possível processar o arquivo de {tipo}. Grave novamente ou tente anexar um arquivo menor.",
                    }
            elif not caminho_midia:
                return {
                    "sucesso": False,
                    "erro": f"Nenhum arquivo de {tipo} foi anexado ou gravado. Por favor, grave ou anexe a mídia primeiro.",
                }

        texto_limpo = (texto or "").strip()
        texto_protegido = criptografar_texto_aes256(texto_limpo, aad="msg:familia") if texto_limpo else ""
        msg_id = self.db.executar_escrita(
            """
            INSERT INTO mensagens_familia (remetente, tipo, conteudo_texto, caminho_midia, status, data_envio)
            VALUES (?, ?, ?, ?, 'ENVIADA', CURRENT_TIMESTAMP);
            """,
            (remetente, tipo, texto_protegido, caminho_midia or ""),
        )
        return {
            "sucesso": True,
            "id": msg_id,
            "tipo": tipo,
            "caminho_midia": caminho_midia,
            "mensagem": f"Recado de {tipo} enviado com carinho para o aparelho da criança!",
        }

    def verificar_novas_para_crianca(self, incluir_parentes: bool = True) -> Optional[Dict[str, Any]]:
        """
        Retorna a mensagem pendente mais recente para a criança.
        Transiciona automaticamente de 'ENVIADA' para 'RECEBIDA'.
        incluir_parentes=False: só os recados dos pais (a "Família de longe" está desligada no Painel).
        """
        so_pais = "" if incluir_parentes else " AND parente_id IS NULL"
        msg = self.db.consultar_um(
            f"""
            SELECT id, remetente, tipo, conteudo_texto, caminho_midia, status, data_envio
            FROM mensagens_familia
            WHERE status IN ('ENVIADA', 'RECEBIDA') AND COALESCE(direcao, 'para_crianca') = 'para_crianca'{so_pais}
            ORDER BY id DESC LIMIT 1;
            """
        )
        if msg:
            msg_dict = dict(msg)
            msg_dict["conteudo_texto"] = descriptografar_texto_aes256(msg_dict.get("conteudo_texto", ""), aad="msg:familia")
            if msg_dict["status"] == "ENVIADA":
                self.db.executar_escrita(
                    "UPDATE mensagens_familia SET status = 'RECEBIDA' WHERE id = ?;",
                    (msg_dict["id"],),
                )
                msg_dict["status"] = "RECEBIDA"
            return msg_dict
        return None

    def marcar_como_aberta(self, msg_id: int) -> Dict[str, Any]:
        """Marca mensagem como ABERTA com timestamp no exato momento da reprodução (só na primeira vez)."""
        atual = self.db.consultar_um("SELECT status FROM mensagens_familia WHERE id = ?;", (msg_id,))
        if not atual or atual.get("status") == "ABERTA":
            return {"sucesso": bool(atual), "status": "ABERTA" if atual else "", "primeira_vez": False}
        self.db.executar_escrita(
            """
            UPDATE mensagens_familia
            SET status = 'ABERTA', data_abertura = CURRENT_TIMESTAMP
            WHERE id = ?;
            """,
            (msg_id,),
        )
        return {"sucesso": True, "status": "ABERTA", "primeira_vez": True}

    def listar_status_pais(self, limite: int = 15) -> List[Dict[str, Any]]:
        """Retorna histórico de recados para visualização dos pais no smartphone (descriptografado em RAM)."""
        lim_seguro = max(1, min(int(limite or 15), 100))
        linhas = self.db.consultar_todos(
            """
            SELECT id, remetente, tipo, conteudo_texto, caminho_midia, status, data_envio, data_abertura,
                   parente_id, direcao
            FROM mensagens_familia
            ORDER BY id DESC LIMIT ?;
            """,
            (lim_seguro,),
        )
        for item in linhas:
            item["conteudo_texto"] = descriptografar_texto_aes256(item.get("conteudo_texto", ""), aad="msg:familia")
        return linhas


# Instância global
messages_mgr = FamilyMessagesManager()
