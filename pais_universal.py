"""
Suporte Universal iOS + Android para o aplicativo JARVIS Pais.

1. Gera Perfil Apple Web Clip oficial (.mobileconfig) para instalar o JARVIS Pais
   na Tela de Inicio de qualquer iPhone ou iPad (iOS 12 ao iOS 18+) sem App Store,
   com icone proprio, modo tela cheia (FullScreen) e sem expiracao.
2. Gera QR Code SVG 100% offline (ISO/IEC 18004, Byte Mode, ECC L, Versoes 1 a 6)
   usando apenas biblioteca padrao Python, para parear iPhone/Android apontando a camera.
"""

from __future__ import annotations

import plistlib
import uuid
from typing import List, Optional

# ------------------------------------------------------------------ Apple Web Clip (.mobileconfig)
def gerar_mobileconfig_ios(
    url_painel: str,
    nome_crianca: str = "JARVIS Kids",
    icone_png_bytes: Optional[bytes] = None,
) -> bytes:
    """Gera um arquivo XML .mobileconfig oficial da Apple para instalar o JARVIS Pais no iPhone/iPad."""
    url_limpa = (url_painel or "").strip()
    if not url_limpa.startswith(("http://", "https://")):
        url_limpa = "http://" + url_limpa
    if not url_limpa.rstrip("/").endswith(("/pais", "/admin")):
        url_limpa = url_limpa.rstrip("/") + "/pais"

    crianca = (nome_crianca or "JARVIS Kids").strip()[:40]
    ns = uuid.UUID("7f3b9a84-2b49-4f42-b1c2-500000000001")
    root_uuid = str(uuid.uuid5(ns, f"root:{url_limpa}")).upper()
    clip_uuid = str(uuid.uuid5(ns, f"webclip:{url_limpa}")).upper()

    webclip_payload = {
        "FullScreen": True,
        "IgnoreManifestScope": False,
        "IsRemovable": True,
        "Label": "JARVIS Pais",
        "PayloadDescription": f"Atalho em tela cheia para controlar o JARVIS de {crianca}",
        "PayloadDisplayName": "JARVIS Pais",
        "PayloadIdentifier": f"br.com.jarviskids.pais.webclip.{clip_uuid[:8].lower()}",
        "PayloadType": "com.apple.webClip.managed",
        "PayloadUUID": clip_uuid,
        "PayloadVersion": 1,
        "Precomposed": True,
        "URL": url_limpa,
    }
    if icone_png_bytes:
        webclip_payload["Icon"] = icone_png_bytes

    profile = {
        "PayloadContent": [webclip_payload],
        "PayloadDescription": f"Instala o aplicativo JARVIS Pais na Tela de Inicio do iPhone/iPad conectado a {crianca}.",
        "PayloadDisplayName": f"JARVIS Pais ({crianca})",
        "PayloadIdentifier": f"br.com.jarviskids.pais.profile.{root_uuid[:8].lower()}",
        "PayloadOrganization": "JARVIS Kids OS",
        "PayloadRemovalDisallowed": False,
        "PayloadType": "Configuration",
        "PayloadUUID": root_uuid,
        "PayloadVersion": 1,
    }
    return plistlib.dumps(profile, fmt=plistlib.FMT_XML, sort_keys=True)


# ------------------------------------------------------------------ QR Code SVG puro (ISO/IEC 18004, ECC L, V1..V6)
# Capacidades (Versao -> (tamanho, data_codewords, ec_codewords_por_bloco, blocos, align_centers))
_QR_SPECS = {
    1: (21, 19, 7, 1, []),
    2: (25, 34, 10, 1, [6, 18]),
    3: (29, 55, 15, 1, [6, 22]),
    4: (33, 80, 20, 1, [6, 26]),
    5: (37, 108, 26, 1, [6, 30]),
    6: (41, 136, 18, 2, [6, 34]),
}

_GF_EXP = [0] * 512
_GF_LOG = [0] * 256
_x = 1
for _i in range(255):
    _GF_EXP[_i] = _x
    _GF_LOG[_x] = _i
    _x <<= 1
    if _x & 0x100:
        _x ^= 0x11D
for _i in range(255, 512):
    _GF_EXP[_i] = _GF_EXP[_i - 255]


def _gf_mul(a: int, b: int) -> int:
    if a == 0 or b == 0:
        return 0
    return _GF_EXP[_GF_LOG[a] + _GF_LOG[b]]


def _rs_generator(degree: int) -> List[int]:
    poly = [1]
    for i in range(degree):
        nxt = [0] * (len(poly) + 1)
        factor = _GF_EXP[i]
        for j, coef in enumerate(poly):
            nxt[j] ^= coef
            nxt[j + 1] ^= _gf_mul(coef, factor)
        poly = nxt
    return poly


def _rs_encode(data: List[int], ec_len: int) -> List[int]:
    gen = _rs_generator(ec_len)
    res = list(data) + [0] * ec_len
    for i in range(len(data)):
        coef = res[i]
        if coef != 0:
            for j in range(1, len(gen)):
                res[i + j] ^= _gf_mul(gen[j], coef)
    return res[len(data):]


def _format_bits(mask: int) -> int:
    # ECC L = 01 (bits 4..3), mask = bits 2..0
    data = (0b01 << 3) | (mask & 0b111)
    rem = data << 10
    for i in range(4, -1, -1):
        if rem & (1 << (i + 10)):
            rem ^= 0x537 << i
    return ((data << 10) | rem) ^ 0x5412


def gerar_matriz_qr(texto: str) -> List[List[int]]:
    """Codifica texto UTF-8 em uma matriz QR valida (1=preto, 0=branco) sem dependencias externas."""
    raw = (texto or "").encode("utf-8")
    versao = None
    for v, (_, data_cw, _, _, _) in _QR_SPECS.items():
        # Byte mode: 4 bits modo + 8 bits comprimento + 8*len(raw) bits dados
        if len(raw) <= data_cw - 2:
            versao = v
            break
    if versao is None:
        raw = raw[:134]
        versao = 6

    size, total_data_cw, ec_cw, num_blocks, align_centers = _QR_SPECS[versao]

    # Monta bitstream (modo byte 0100 + tamanho 8 bits + payload + terminador + padding)
    bits: List[int] = []
    def _push(val: int, length: int) -> None:
        for shift in range(length - 1, -1, -1):
            bits.append((val >> shift) & 1)

    _push(0b0100, 4)
    _push(len(raw), 8)
    for b in raw:
        _push(b, 8)
    cap_bits = total_data_cw * 8
    _push(0, min(4, cap_bits - len(bits)))
    while len(bits) % 8 != 0:
        bits.append(0)
    codewords = [0] * (len(bits) // 8)
    for idx in range(len(codewords)):
        byte_val = 0
        for k in range(8):
            byte_val = (byte_val << 1) | bits[idx * 8 + k]
        codewords[idx] = byte_val
    pad_bytes = (0xEC, 0x11)
    p_idx = 0
    while len(codewords) < total_data_cw:
        codewords.append(pad_bytes[p_idx & 1])
        p_idx += 1

    # Blocos + Reed-Solomon + intercalacao
    block_size = total_data_cw // num_blocks
    data_blocks = [codewords[i * block_size:(i + 1) * block_size] for i in range(num_blocks)]
    ec_blocks = [_rs_encode(blk, ec_cw) for blk in data_blocks]

    final_cw: List[int] = []
    for i in range(block_size):
        for blk in data_blocks:
            final_cw.append(blk[i])
    for i in range(ec_cw):
        for blk in ec_blocks:
            final_cw.append(blk[i])

    # Matriz e mascara de funcoes
    mat = [[0] * size for _ in range(size)]
    func = [[False] * size for _ in range(size)]

    def _set_func(r: int, c: int, val: int) -> None:
        if 0 <= r < size and 0 <= c < size:
            mat[r][c] = val
            func[r][c] = True

    def _draw_finder(r0: int, c0: int) -> None:
        for dr in range(-1, 8):
            for dc in range(-1, 8):
                r, c = r0 + dr, c0 + dc
                if 0 <= r < size and 0 <= c < size:
                    in_outer = 0 <= dr <= 6 and 0 <= dc <= 6
                    on_border = dr in (0, 6) or dc in (0, 6)
                    in_center = 2 <= dr <= 4 and 2 <= dc <= 4
                    _set_func(r, c, 1 if (in_outer and (on_border or in_center)) else 0)

    _draw_finder(0, 0)
    _draw_finder(0, size - 7)
    _draw_finder(size - 7, 0)

    # Timing patterns
    for i in range(8, size - 8):
        _set_func(6, i, 1 if i % 2 == 0 else 0)
        _set_func(i, 6, 1 if i % 2 == 0 else 0)

    # Alignment patterns
    for r0 in align_centers:
        for c0 in align_centers:
            if func[r0][c0]:
                continue
            for dr in range(-2, 3):
                for dc in range(-2, 3):
                    val = 1 if (max(abs(dr), abs(dc)) in (0, 2)) else 0
                    _set_func(r0 + dr, c0 + dc, val)

    # Dark module + reserva de format info
    _set_func(size - 8, 8, 1)
    for i in range(9):
        if not func[8][i]:
            _set_func(8, i, 0)
        if not func[i][8]:
            _set_func(i, 8, 0)
    for i in range(8):
        _set_func(8, size - 1 - i, 0)
        _set_func(size - 1 - i, 8, 0)

    # Preenche bits dos dados em zigue-zague
    stream_bits: List[int] = []
    for cw in final_cw:
        for shift in range(7, -1, -1):
            stream_bits.append((cw >> shift) & 1)

    bit_i = 0
    upward = True
    col = size - 1
    while col > 0:
        if col == 6:
            col -= 1
        rows_iter = range(size - 1, -1, -1) if upward else range(size)
        for row in rows_iter:
            for dc in (0, -1):
                c = col + dc
                if not func[row][c]:
                    b = stream_bits[bit_i] if bit_i < len(stream_bits) else 0
                    bit_i += 1
                    # Aplica mascara 0: (row + col) % 2 == 0
                    if (row + c) % 2 == 0:
                        b ^= 1
                    mat[row][c] = b
        upward = not upward
        col -= 2

    # Escreve format info (ECC L + Mask 0)
    fmt = _format_bits(0)
    coords_a = [
        (8, 0), (8, 1), (8, 2), (8, 3), (8, 4), (8, 5), (8, 7), (8, 8),
        (7, 8), (5, 8), (4, 8), (3, 8), (2, 8), (1, 8), (0, 8),
    ]
    coords_b = [
        (size - 1, 8), (size - 2, 8), (size - 3, 8), (size - 4, 8),
        (size - 5, 8), (size - 6, 8), (size - 7, 8), (8, size - 8),
        (8, size - 7), (8, size - 6), (8, size - 5), (8, size - 4),
        (8, size - 3), (8, size - 2), (8, size - 1),
    ]
    for i in range(15):
        bit = (fmt >> (14 - i)) & 1
        r1, c1 = coords_a[i]
        r2, c2 = coords_b[i]
        mat[r1][c1] = bit
        mat[r2][c2] = bit

    return mat


def gerar_qr_svg(texto: str, quiet: int = 3) -> str:
    """Renderiza o QR Code como SVG nitido e compacto (100% offline)."""
    mat = gerar_matriz_qr(texto)
    n = len(mat)
    total = n + quiet * 2
    rects = []
    for r in range(n):
        row = mat[r]
        for c in range(n):
            if row[c]:
                rects.append(f"M{c + quiet},{r + quiet}h1v1h-1z")
    path_d = "".join(rects)
    return (
        f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {total} {total}" '
        f'shape-rendering="crispEdges" role="img" aria-label="QR Code JARVIS Pais">'
        f'<rect width="{total}" height="{total}" fill="#ffffff"/>'
        f'<path d="{path_d}" fill="#030712"/>'
        f"</svg>"
    )
