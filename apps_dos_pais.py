"""Como os pais abrem o Painel no celular deles: os dois códigos QR. Fonte única (primeiro uso e Painel dos Pais).

O Android baixa o aplicativo Nobi Pais; o iPhone abre o Painel no navegador. Quando os aplicativos estiverem
nas lojas, basta preencher os dois endereços abaixo: os códigos e as instruções das telas mudam sozinhos.
"""
import versao_nova

LOJA_ANDROID = ""  # ex.: https://play.google.com/store/apps/details?id=br.com.nobikids.pais
LOJA_IPHONE = ""  # ex.: https://apps.apple.com/br/app/nobi-pais/id0000000000


def apk_android(versao_em_uso: str) -> str:
    """O Nobi Pais da última versão publicada. Sem internet para perguntar, o da versão que está em uso."""
    ultima = versao_nova.ultima_publicada()
    versao = ultima["versao"] if ultima else versao_em_uso
    return f"https://github.com/{versao_nova.REPOSITORIO}/releases/download/v{versao}/nobi-pais-{versao}-android.apk"


def convite(url_painel: str, versao_em_uso: str) -> dict:
    """O que cada celular abre ao ler o código. Sem url_painel (aparelho sem Wi-Fi), o iPhone fica sem código."""
    return {
        "android": {"tipo": "loja", "url": LOJA_ANDROID} if LOJA_ANDROID
        else {"tipo": "baixar", "url": apk_android(versao_em_uso)},
        "iphone": {"tipo": "loja", "url": LOJA_IPHONE} if LOJA_IPHONE
        else {"tipo": "painel", "url": url_painel},
    }
