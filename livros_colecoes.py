"""
Coleções de livros ilustrados para crianças pequenas.

- Contos clássicos (domínio público, recontados em linguagem de 4 anos).
- Histórias da escola.
- Histórias bíblicas (recontadas com carinho e fidelidade ao essencial).
- Ilustração de cada página dos livros de lições que já existiam.

Cada página traz uma "cena": um fundo desenhado (campo, floresta, noite, escola...)
e personagens posicionados por cima. No celular, a criança toca nos personagens
e eles se mexem, fazem som e às vezes falam.

Formato de cada personagem: [emoji, x%, y% (base), tamanho, animação, fala]
- tamanho 1.0 = cerca de 1/4 da altura da cena
- animação: "", pula, balanca, flutua, gira, pisca, treme, anda (+ "vira" para olhar para o outro lado)
Só usamos emojis até a versão 11 (2018), que aparecem até em celulares Android antigos.
"""

from typing import Any, Dict, List

COLECOES: List[Dict[str, str]] = [
    {"id": "licoes", "nome": "Lições", "emoji": "⭐"},
    {"id": "contos", "nome": "Contos", "emoji": "🏰"},
    {"id": "escola", "nome": "Escola", "emoji": "🎒"},
    {"id": "biblia", "nome": "Bíblia", "emoji": "🙏"},
]
IDS_COLECOES = [c["id"] for c in COLECOES]

FUNDOS = {
    "campo", "floresta", "noite", "ceu", "espaco", "mar", "praia", "fundo_mar", "rio", "casa", "quarto",
    "cozinha", "banheiro", "escola", "patio", "cidade", "deserto", "chuva", "tempestade", "neve",
    "montanha", "jardim", "cova", "estabulo", "lab",
}
ANIMACOES = {"pula", "balanca", "flutua", "gira", "pisca", "treme", "anda", "vira"}


def _i(emoji: str, x: float, y: float, tam: float = 1.0, anim: str = "", fala: str = "") -> List[Any]:
    item: List[Any] = [emoji, x, y, tam, anim]
    if fala:
        item.append(fala)
    return item


def C(fundo: str, *itens) -> Dict[str, Any]:
    """Monta uma cena: fundo + personagens."""
    return {"fundo": fundo, "itens": [_i(*it) for it in itens]}


def P(texto: str, palavra: str, cena: Dict[str, Any], dica: str = "Toque nos personagens!") -> Dict[str, Any]:
    return {"text": texto, "word": palavra, "cena": cena, "tap_hint": dica}


def L(id_: str, titulo: str, emoji: str, cor: str, colecao: str, categoria: str, moral: str, paginas) -> Dict[str, Any]:
    pags = []
    for n, p in enumerate(paginas, 1):
        pag = dict(p)
        pag["scene"] = f"{id_}_{n}"
        pag["emoji"] = pag["cena"]["itens"][0][0] if pag["cena"]["itens"] else emoji
        pag.setdefault("tap_sound", "")
        pags.append(pag)
    return {
        "id": id_, "title": titulo, "cover_emoji": emoji, "theme_color": cor, "colecao": colecao,
        "category": categoria, "moral": moral, "pages": pags, "origem": "nativo",
    }


# ==============================================================================
# 🏰 CONTOS CLÁSSICOS
# ==============================================================================
CONTOS = [
    L("tres_porquinhos", "Os Três Porquinhos", "🐷", "#ec4899", "contos", "Conto clássico",
      "Fazer as coisas com capricho dá trabalho, mas deixa tudo mais forte!", [
          P("Era uma vez três PORQUINHOS que resolveram construir suas casinhas.", "PORQUINHOS",
            C("campo", ("🐷", 25, 88, 1.0, "pula", "Oinc! Eu sou o caçula!"), ("🐷", 50, 88, 1.15, "pula", "Oinc, oinc!"),
              ("🐷", 75, 88, 1.3, "pula", "Vamos construir!"))),
          P("O primeiro fez uma casa de PALHA, bem rapidinho, e foi brincar.", "PALHA",
            C("campo", ("🌾", 35, 86, 1.7, "balanca"), ("🌾", 50, 86, 1.5, "balanca"), ("🐷", 76, 90, 1.0, "pula", "Pronto! Agora vou brincar!"))),
          P("O segundo fez uma casa de MADEIRA. Toc, toc, toc com o martelo!", "MADEIRA",
            C("floresta", ("🌲", 30, 86, 1.8), ("🔨", 55, 58, 0.8, "balanca", "Toc, toc, toc!"), ("🐷", 72, 90, 1.1, "pula"))),
          P("O terceiro trabalhou bastante e fez uma casa de TIJOLOS, bem forte.", "TIJOLOS",
            C("campo", ("🧱", 22, 90, 0.9), ("🧱", 22, 68, 0.9), ("🏠", 52, 88, 1.9), ("🐷", 82, 90, 1.1, "pula", "Ufa! Deu trabalho, mas ficou forte!"))),
          P("Chegou o LOBO e soprou: fuuu! As casas de palha e de madeira voaram longe!", "LOBO",
            C("floresta", ("🐺", 24, 90, 1.5, "treme", "Vou soprar e derrubar!"), ("💨", 48, 62, 1.1, "anda"),
              ("🌾", 70, 48, 0.8, "gira"), ("🐷", 86, 90, 0.9, "pula vira", "Socorro!"))),
          P("Os porquinhos correram para a casa de tijolos. O lobo soprou, soprou... e a casa nem MEXEU!", "MEXEU",
            C("campo", ("🏠", 40, 88, 2.0), ("🐺", 82, 90, 1.3, "treme vira", "Fuuuu! Ufa, cansei!"), ("💨", 64, 64, 0.8, "anda vira"))),
          P("O lobo desistiu e foi embora. Os três porquinhos fizeram uma grande FESTA!", "FESTA",
            C("campo", ("🏠", 22, 84, 1.6), ("🐷", 48, 90, 1.0, "pula", "Oba!"), ("🐷", 64, 90, 1.0, "pula", "Viva!"),
              ("🐷", 80, 90, 1.0, "pula", "Que festa!"), ("🎉", 64, 46, 0.8, "flutua"))),
      ]),
    L("chapeuzinho_vermelho", "Chapeuzinho Vermelho", "👧", "#ef4444", "contos", "Conto clássico",
      "Obedecer ao papai e à mamãe nos protege. Não converse com estranhos!", [
          P("Chapeuzinho Vermelho ia levar uma CESTA de doces para a vovó.", "CESTA",
            C("casa", ("👧", 34, 90, 1.3, "pula", "Vou visitar a vovó!"), ("🧺", 54, 90, 0.7, "balanca"),
              ("👩", 76, 90, 1.4, "", "Vá pelo caminho certinho, filha!"))),
          P("A mamãe avisou: siga pelo CAMINHO e não converse com estranhos.", "CAMINHO",
            C("floresta", ("👧", 30, 90, 1.2, "anda"), ("🌸", 58, 92, 0.5, "balanca"), ("🍄", 74, 92, 0.6), ("🦋", 66, 50, 0.5, "flutua"))),
          P("No meio da floresta apareceu o LOBO, muito espertinho.", "LOBO",
            C("floresta", ("🐺", 70, 90, 1.4, "balanca vira", "Aonde você vai, menina?"), ("👧", 30, 90, 1.2, "treme"))),
          P("O lobo correu na frente até a casa da vovó. Mas a vovó se escondeu no ARMÁRIO!", "ARMÁRIO",
            C("floresta", ("🏡", 40, 86, 1.8), ("🐺", 74, 90, 1.1, "anda vira"), ("👵", 40, 56, 0.6, "pisca", "Shhh! Estou escondida!"))),
          P("Que OLHOS grandes você tem, vovó! — É para te ver melhor!", "OLHOS",
            C("quarto", ("🛏️", 58, 92, 1.8), ("🐺", 58, 64, 1.0, "balanca", "É para te ver melhor!"), ("👧", 20, 90, 1.2, "treme", "Que olhos grandes!"))),
          P("O LENHADOR ouviu tudo, chegou correndo, e o lobo fugiu para bem longe!", "LENHADOR",
            C("floresta", ("👨", 30, 90, 1.4, "pula", "Xô, lobo!"), ("🐺", 86, 90, 0.9, "anda"), ("💨", 72, 86, 0.6))),
          P("A vovó saiu do armário e todos comeram os doces juntos. Que ALEGRIA!", "ALEGRIA",
            C("casa", ("👵", 26, 90, 1.3, "pula", "Obrigada, querida!"), ("👧", 50, 90, 1.2, "pula"), ("👨", 74, 90, 1.4),
              ("🍰", 50, 52, 0.7, "flutua"))),
      ]),
    L("cachinhos_dourados", "Cachinhos Dourados e os Três Ursos", "🐻", "#f59e0b", "contos", "Conto clássico",
      "Na casa dos outros, a gente pede licença antes de entrar e de mexer nas coisas.", [
          P("Na floresta morava a família URSO: o papai, a mamãe e o filhinho.", "URSO",
            C("floresta", ("🐻", 24, 90, 1.6, "", "Eu sou o papai urso!"), ("🐻", 50, 90, 1.3, "", "Eu sou a mamãe!"),
              ("🐻", 72, 90, 0.9, "pula", "E eu sou o ursinho!"))),
          P("Eles foram passear enquanto o MINGAU esfriava na mesa.", "MINGAU",
            C("cozinha", ("🥣", 28, 76, 0.9), ("🥣", 50, 76, 0.75), ("🥣", 70, 76, 0.6), ("♨️", 50, 50, 0.6, "flutua"))),
          P("Uma menina de cabelos dourados entrou e PROVOU os mingaus. Este está no ponto!", "PROVOU",
            C("cozinha", ("👱‍♀️", 36, 92, 1.4, "balanca", "Hum! Este está gostoso!"), ("🥣", 66, 76, 0.6, "pula"))),
          P("Ela sentou na CADEIRA pequenininha... e crac! A cadeira quebrou!", "CADEIRA",
            C("casa", ("💺", 50, 90, 1.1, "treme"), ("👱‍♀️", 50, 62, 0.9, "treme", "Ops!"), ("💥", 68, 82, 0.6, "pisca"))),
          P("Cansada, ela DORMIU na caminha do ursinho.", "DORMIU",
            C("quarto", ("🛏️", 50, 92, 2.0), ("👱‍♀️", 50, 64, 0.8, "pisca"), ("💤", 66, 40, 0.7, "flutua"))),
          P("Os ursos chegaram: alguém dormiu na minha cama! A menina ACORDOU assustada.", "ACORDOU",
            C("quarto", ("🐻", 22, 90, 1.5, "treme"), ("🐻", 42, 90, 1.2), ("🐻", 60, 90, 0.9, "pula", "Alguém dormiu na minha cama!"),
              ("👱‍♀️", 84, 90, 1.0, "treme vira", "Ai!"))),
          P("Ela pediu DESCULPAS e prometeu: nunca mais entro sem pedir licença!", "DESCULPAS",
            C("floresta", ("👱‍♀️", 34, 90, 1.2, "balanca", "Desculpe!"), ("🐻", 64, 90, 1.0, "pula", "Tudo bem! Volte para brincar!"),
              ("💛", 50, 44, 0.6, "flutua"))),
      ]),
    L("lebre_tartaruga", "A Lebre e a Tartaruga", "🐢", "#22c55e", "contos", "Fábula",
      "Quem não desiste e continua firme chega lá, mesmo devagarinho!", [
          P("A LEBRE vivia dizendo: eu sou a mais rápida da floresta!", "LEBRE",
            C("campo", ("🐇", 40, 90, 1.3, "pula", "Ninguém me alcança!"), ("🐢", 72, 92, 0.9))),
          P("A tartaruga respondeu: vamos apostar uma CORRIDA?", "CORRIDA",
            C("campo", ("🐢", 34, 92, 1.0, "balanca", "Vamos apostar?"), ("🐇", 66, 90, 1.2, "pula vira", "Ha, ha! Vamos!"),
              ("🏁", 50, 56, 0.6, "balanca"))),
          P("Valendo! A lebre saiu correndo e logo ficou bem LONGE.", "LONGE",
            C("campo", ("🐇", 84, 88, 0.9, "anda"), ("💨", 70, 88, 0.6), ("🐢", 18, 92, 0.9, "anda"))),
          P("Tão longe que pensou: vou tirar um COCHILO debaixo da árvore.", "COCHILO",
            C("floresta", ("🌳", 55, 88, 2.2), ("🐇", 55, 92, 0.8, "pisca"), ("💤", 68, 54, 0.6, "flutua"))),
          P("A tartaruga continuou: devagar e sempre, um passinho de cada VEZ.", "VEZ",
            C("campo", ("🐢", 45, 92, 1.1, "anda", "Devagar e sempre!"))),
          P("Quando a lebre acordou, a tartaruga já cruzava a CHEGADA! Viva!", "CHEGADA",
            C("campo", ("🏁", 76, 84, 1.3, "balanca"), ("🐢", 62, 92, 1.0, "pula", "Cheguei!"), ("🐇", 15, 90, 0.9, "treme", "Ué?!"),
              ("🎉", 70, 40, 0.7, "flutua"))),
      ]),
    L("leao_ratinho", "O Leão e o Ratinho", "🐭", "#d97706", "contos", "Fábula",
      "Não importa o tamanho: todo mundo pode ajudar!", [
          P("Um LEÃO enorme dormia na sombra de uma árvore.", "LEÃO",
            C("floresta", ("🦁", 50, 92, 1.8, "pisca"), ("💤", 70, 48, 0.7, "flutua"))),
          P("Um ratinho passou correndo e PISOU no nariz dele, sem querer!", "PISOU",
            C("floresta", ("🦁", 40, 92, 1.6, "treme", "Quem me acordou?"), ("🐭", 64, 82, 0.6, "pula", "Ops!"))),
          P("O ratinho pediu: me SOLTE, leão! Um dia eu posso te ajudar!", "SOLTE",
            C("floresta", ("🦁", 34, 92, 1.6, "", "Ha, ha! Pode ir, pequenino."), ("🐭", 62, 84, 0.6, "balanca", "Por favor, me solte!"))),
          P("Dias depois, o leão ficou preso numa REDE de caçadores.", "REDE",
            C("floresta", ("🦁", 50, 92, 1.6, "treme", "Socorro!"), ("🕸️", 50, 74, 1.8))),
          P("O ratinho ouviu o rugido e ROEU a rede com seus dentinhos. Nhac, nhac!", "ROEU",
            C("floresta", ("🦁", 38, 92, 1.5), ("🕸️", 56, 68, 1.0, "gira"), ("🐭", 60, 88, 0.7, "treme", "Nhac, nhac!"))),
          P("O leão ficou livre e agradeceu: pequenos AMIGOS fazem grandes coisas!", "AMIGOS",
            C("floresta", ("🦁", 38, 92, 1.5, "pula", "Obrigado, amigo!"), ("🐭", 64, 92, 0.7, "pula", "De nada!"), ("💛", 50, 44, 0.6, "flutua"))),
      ]),
    L("cigarra_formiga", "A Cigarra e a Formiga", "🐜", "#84cc16", "contos", "Fábula",
      "Brincar é bom, e se preparar também! E quem tem, divide com carinho.", [
          P("No verão, a FORMIGA trabalhava carregando comida para o formigueiro.", "FORMIGA",
            C("campo", ("🐜", 30, 92, 0.8, "anda"), ("🐜", 50, 92, 0.8, "anda"), ("🌽", 72, 88, 0.8, "balanca"))),
          P("A CIGARRA só cantava e tocava violão: lá, lá, lá!", "CIGARRA",
            C("campo", ("🦗", 46, 88, 1.1, "balanca", "Lá, lá, lá!"), ("🎸", 66, 84, 0.8, "balanca"), ("🎵", 60, 44, 0.6, "flutua"))),
          P("A formiga avisou: cigarra, guarde comida para o INVERNO!", "INVERNO",
            C("campo", ("🐜", 32, 92, 0.9, "", "O inverno vai chegar!"), ("🦗", 66, 88, 1.0, "balanca vira", "Depois eu guardo!"))),
          P("Chegou o inverno, com muito FRIO. A cigarra não tinha comida nem casa.", "FRIO",
            C("neve", ("🦗", 50, 90, 1.0, "treme", "Brrr! Que frio!"), ("❄️", 30, 40, 0.5, "flutua"), ("❄️", 72, 30, 0.5, "flutua"))),
          P("A formiga abriu a porta: entre, cigarra! Vamos DIVIDIR a comida.", "DIVIDIR",
            C("casa", ("🐜", 34, 92, 0.9, "pula", "Entre, amiga!"), ("🦗", 62, 90, 1.0, "pula", "Obrigada!"), ("🍞", 50, 60, 0.6, "flutua"))),
          P("A cigarra aprendeu a guardar comida. E à noite cantava para as formigas DANÇAREM!", "DANÇAREM",
            C("casa", ("🦗", 26, 88, 1.0, "balanca", "Lá, lá, lá!"), ("🐜", 52, 92, 0.7, "pula"), ("🐜", 68, 92, 0.7, "pula"),
              ("🐜", 84, 92, 0.7, "pula"), ("🎶", 40, 44, 0.6, "flutua"))),
      ]),
    L("patinho_feio", "O Patinho Feio", "🦢", "#38bdf8", "contos", "Conto clássico",
      "Cada um é especial do seu jeito. Ser diferente é lindo!", [
          P("Num ninho na beira do lago, os OVOS começaram a quebrar: crec, crec!", "OVOS",
            C("rio", ("🦆", 20, 90, 1.2, "", "Meus filhotinhos!"), ("🥚", 42, 90, 0.6, "treme"), ("🥚", 54, 90, 0.6, "treme"),
              ("🥚", 68, 90, 0.8, "treme"))),
          P("Nasceram patinhos amarelos... e um patinho cinza, DIFERENTE de todos.", "DIFERENTE",
            C("rio", ("🐥", 28, 90, 0.7, "pula", "Piu!"), ("🐥", 44, 90, 0.7, "pula", "Piu, piu!"),
              ("🐦", 70, 90, 0.9, "balanca", "Por que eu sou diferente?"))),
          P("Os outros riam dele. O patinho ficou TRISTE e foi embora.", "TRISTE",
            C("chuva", ("🐦", 66, 90, 0.9, "anda"), ("💧", 60, 66, 0.3, "flutua"))),
          P("Ele passou o inverno sozinho, mas não DESISTIU.", "DESISTIU",
            C("neve", ("🐦", 50, 90, 0.9, "treme", "Eu vou conseguir!"), ("❄️", 28, 38, 0.5, "flutua"), ("❄️", 74, 30, 0.5, "flutua"))),
          P("Na primavera, ele viu seu reflexo na água: tinha virado um lindo CISNE!", "CISNE",
            C("rio", ("🦢", 50, 90, 1.5, "balanca", "Eu sou um cisne!"), ("🌸", 20, 92, 0.5, "balanca"), ("🌸", 82, 92, 0.5, "balanca"))),
          P("Os outros cisnes o chamaram: venha com a gente! Ele encontrou sua FAMÍLIA.", "FAMÍLIA",
            C("rio", ("🦢", 32, 90, 1.2, "flutua"), ("🦢", 54, 90, 1.2, "flutua"), ("🦢", 76, 90, 1.0, "pula", "Encontrei minha família!"),
              ("💛", 54, 40, 0.6, "flutua"))),
      ]),
    L("galinha_ruiva", "A Galinha Ruiva", "🐔", "#f97316", "contos", "Conto clássico",
      "Quando todo mundo ajuda, todo mundo aproveita!", [
          P("A Galinha Ruiva achou uns GRÃOS de milho e perguntou: quem me ajuda a plantar?", "GRÃOS",
            C("campo", ("🐔", 34, 90, 1.2, "balanca", "Quem me ajuda?"), ("🌽", 62, 88, 0.7))),
          P("O gato, o cachorro e o porco responderam: eu NÃO!", "NÃO",
            C("campo", ("🐱", 28, 90, 0.9, "balanca", "Eu não!"), ("🐶", 50, 90, 0.9, "balanca", "Eu não!"),
              ("🐷", 72, 90, 1.0, "balanca", "Eu não!"))),
          P("Então ela PLANTOU sozinha, regou e cuidou todos os dias.", "PLANTOU",
            C("jardim", ("🐔", 38, 90, 1.0, "pula"), ("🌱", 66, 92, 0.6, "balanca"), ("💧", 66, 62, 0.4, "flutua"))),
          P("O milho cresceu! Ela COLHEU tudo e fez farinha, sozinha.", "COLHEU",
            C("campo", ("🌽", 28, 88, 1.0, "balanca"), ("🌽", 48, 88, 1.1, "balanca"), ("🐔", 74, 90, 1.0, "pula"))),
          P("Ela fez um BOLO cheiroso. Quem quer comer? — Eu quero! Eu quero!", "BOLO",
            C("cozinha", ("🎂", 50, 76, 1.0, "pula"), ("🐱", 18, 92, 0.8, "pula", "Eu quero!"), ("🐶", 82, 92, 0.8, "pula vira", "Eu quero!"))),
          P("A galinha ensinou: quem ajuda, também come! Na próxima vez, todos quiseram AJUDAR.", "AJUDAR",
            C("campo", ("🐔", 50, 90, 1.2, "balanca", "Da próxima vez, vamos juntos!"), ("🐱", 22, 90, 0.8),
              ("🐶", 76, 90, 0.8), ("🐷", 90, 90, 0.8))),
      ]),
]

# ==============================================================================
# 🎒 HISTÓRIAS DA ESCOLA
# ==============================================================================
ESCOLA = [
    L("primeiro_dia_escola", "Meu Primeiro Dia na Escola", "🎒", "#6366f1", "escola", "Escola",
      "O que é novo pode dar medinho, mas logo vira alegria!", [
          P("Hoje é um dia especial: o primeiro dia na ESCOLA! A mochila está pronta.", "ESCOLA",
            C("quarto", ("🧒", 34, 90, 1.3, "balanca", "Estou um pouquinho nervoso..."), ("🎒", 60, 90, 1.0, "pula"))),
          P("No portão, deu um friozinho na barriga. A mamãe deu um ABRAÇO: eu volto para te buscar!", "ABRAÇO",
            C("patio", ("🏫", 80, 82, 1.6), ("👩", 32, 92, 1.4, "", "Eu volto para te buscar!"), ("🧒", 52, 92, 1.0, "treme"))),
          P("A PROFESSORA sorriu: bem-vindo! Aqui tem tinta, blocos e muitos livros.", "PROFESSORA",
            C("escola", ("👩‍🏫", 32, 92, 1.4, "balanca", "Bem-vindo!"), ("🧒", 66, 92, 1.0), ("🖍️", 50, 66, 0.5, "pula"))),
          P("Na hora da roda, cada um disse o seu NOME. Um menino sentou do lado e disse: oi!", "NOME",
            C("escola", ("👦", 34, 92, 1.0, "pula", "Oi! Quer ser meu amigo?"), ("🧒", 62, 92, 1.0, "pula", "Quero!"))),
          P("No recreio, eles brincaram de pega-pega e dividiram o LANCHE.", "LANCHE",
            C("patio", ("👦", 26, 92, 1.0, "anda"), ("🧒", 50, 92, 1.0, "anda"), ("🍎", 72, 88, 0.5, "pula"), ("🥪", 84, 88, 0.5))),
          P("Quando a mamãe chegou, ele correu: a escola é LEGAL! Amanhã eu volto!", "LEGAL",
            C("patio", ("🧒", 38, 92, 1.1, "pula", "Amanhã eu volto!"), ("👩", 64, 92, 1.4, "pula"), ("💛", 50, 44, 0.6, "flutua"))),
      ]),
    L("levantar_a_mao", "Levantar a Mão para Falar", "🙋", "#0ea5e9", "escola", "Escola",
      "Esperar a vez e escutar os amigos é ser gentil!", [
          P("Na escola, todo mundo queria falar ao mesmo TEMPO. Que barulho!", "TEMPO",
            C("escola", ("👦", 24, 92, 1.0, "treme", "Eu! Eu!"), ("👧", 46, 92, 1.0, "treme", "Eu primeiro!"),
              ("🧒", 68, 92, 1.0, "treme", "Não, eu!"), ("📢", 84, 60, 0.6, "pisca"))),
          P("A professora ensinou: quem quer falar levanta a MÃO e espera a vez.", "MÃO",
            C("escola", ("👩‍🏫", 46, 92, 1.4, "", "Levante a mão!"), ("✋", 72, 56, 0.8, "balanca"))),
          P("O Davi levantou a mão bem alto e ESPEROU.", "ESPEROU",
            C("escola", ("🙋", 50, 92, 1.4, "balanca", "Posso falar?"))),
          P("Na vez dele, todos ESCUTARAM com atenção.", "ESCUTARAM",
            C("escola", ("👦", 50, 92, 1.1, "", "Eu gosto de dinossauros!"), ("👧", 24, 92, 0.9), ("🧒", 76, 92, 0.9),
              ("🦖", 50, 48, 0.7, "flutua"))),
          P("Quando um fala e o outro escuta, todo mundo APRENDE mais!", "APRENDE",
            C("escola", ("🙋", 30, 92, 1.0, "pula"), ("🙋", 70, 92, 1.0, "pula"), ("⭐", 50, 44, 0.9, "gira"))),
      ]),
    L("lanche_saudavel", "O Lanche da Mochila", "🍎", "#16a34a", "escola", "Escola",
      "Comer bem e cuidar da escola deixa todo mundo feliz!", [
          P("Na hora do LANCHE, a Bia abriu sua mochila.", "LANCHE",
            C("escola", ("👧", 34, 92, 1.2, "pula", "Hora do lanche!"), ("🎒", 62, 90, 0.9))),
          P("Tinha MAÇÃ crocante, banana e um sanduíche.", "MAÇÃ",
            C("escola", ("🍎", 28, 78, 0.7, "pula", "Croc!"), ("🍌", 50, 78, 0.7, "balanca"), ("🥪", 72, 78, 0.7))),
          P("Antes de comer, ela LAVOU as mãos com sabonete.", "LAVOU",
            C("banheiro", ("🧼", 38, 72, 0.8, "balanca"), ("🙌", 62, 82, 0.9, "treme", "Mãos limpinhas!"), ("💧", 62, 50, 0.4, "flutua"))),
          P("A comida saudável dá ENERGIA para correr e aprender!", "ENERGIA",
            C("patio", ("👧", 50, 92, 1.2, "pula", "Estou forte!"), ("⚡", 70, 46, 0.6, "pisca"))),
          P("Depois, ela jogou o papel no LIXO. A escola ficou limpinha!", "LIXO",
            C("patio", ("👧", 34, 92, 1.1, "balanca"), ("🗑️", 62, 92, 0.9), ("✨", 62, 56, 0.5, "pisca"))),
      ]),
    L("musica_de_guardar", "A Música de Guardar", "🧸", "#a855f7", "escola", "Escola",
      "Quando cada um ajuda um pouquinho, arrumar fica rápido e divertido!", [
          P("Acabou a brincadeira e a sala estava cheia de BRINQUEDOS no chão.", "BRINQUEDOS",
            C("escola", ("🧸", 22, 92, 0.8), ("🚗", 42, 92, 0.6), ("🧩", 62, 92, 0.5), ("⚽", 80, 92, 0.6, "pula"))),
          P("A professora cantou a música de GUARDAR: guarda, guarda, cada coisa em seu lugar!", "GUARDAR",
            C("escola", ("👩‍🏫", 34, 92, 1.3, "balanca", "Guarda, guarda!"), ("🎵", 60, 50, 0.6, "flutua"), ("🎶", 76, 40, 0.6, "flutua"))),
          P("Cada criança pegou um brinquedo e colocou na CAIXA.", "CAIXA",
            C("escola", ("👦", 26, 92, 1.0, "pula"), ("📦", 54, 92, 1.2), ("🧸", 54, 58, 0.5, "pula"), ("👧", 82, 92, 1.0, "pula"))),
          P("Em um minutinho, a sala ficou ARRUMADA! Todos bateram palmas.", "ARRUMADA",
            C("escola", ("📦", 50, 92, 1.0), ("👏", 30, 60, 0.7, "treme"), ("👏", 70, 60, 0.7, "treme"), ("✨", 50, 40, 0.6, "pisca"))),
      ]),
]

# ==============================================================================
# 🙏 HISTÓRIAS BÍBLICAS
# ==============================================================================
BIBLIA = [
    L("criacao_do_mundo", "Deus Criou o Mundo", "🌍", "#0284c7", "biblia", "História bíblica",
      "Deus fez tudo com amor, e nós podemos cuidar do mundo que Ele criou.", [
          P("No começo, tudo era escuro. Deus disse: haja LUZ! E a luz apareceu.", "LUZ",
            C("espaco", ("✨", 50, 62, 1.6, "pisca"), ("🌟", 28, 36, 0.5, "pisca"), ("🌟", 74, 30, 0.5, "pisca"))),
          P("Deus fez o CÉU azul, as águas do mar e a terra firme.", "CÉU",
            C("mar", ("☁️", 28, 34, 0.9, "flutua"), ("☁️", 70, 26, 0.8, "flutua"), ("⛰️", 80, 66, 1.0))),
          P("Na terra, Deus fez as PLANTAS: árvores, flores e frutas gostosas.", "PLANTAS",
            C("jardim", ("🌳", 28, 88, 1.8, "balanca"), ("🌻", 56, 92, 0.9, "balanca"), ("🍎", 76, 78, 0.6, "pula"))),
          P("No céu, colocou o SOL para o dia, e a lua e as estrelas para a noite.", "SOL",
            C("ceu", ("☀️", 30, 52, 1.3, "gira"), ("🌙", 70, 46, 1.0, "pisca"), ("⭐", 84, 26, 0.5, "pisca"))),
          P("Depois Deus criou os ANIMAIS: peixes, passarinhos, leões e elefantes!", "ANIMAIS",
            C("rio", ("🐦", 50, 34, 0.6, "flutua", "Piu, piu!"), ("🦁", 26, 88, 1.0, "pula", "Rooar!"),
              ("🐘", 72, 88, 1.2, "balanca", "Fuuu!"), ("🐟", 50, 96, 0.5, "flutua"))),
          P("Por fim, Deus fez as PESSOAS, com muito amor. E viu que tudo era muito bom!", "PESSOAS",
            C("jardim", ("👫", 50, 92, 1.4, "balanca"), ("❤️", 50, 44, 0.7, "pisca"))),
          P("No sétimo dia, Deus DESCANSOU e abençoou o mundo que tinha feito.", "DESCANSOU",
            C("ceu", ("🌍", 50, 78, 1.5, "gira"), ("✨", 26, 40, 0.6, "pisca"), ("✨", 76, 36, 0.6, "pisca"))),
      ]),
    L("arca_de_noe", "A Arca de Noé", "🌈", "#0ea5e9", "biblia", "História bíblica",
      "Deus cuida de nós e sempre cumpre suas promessas.", [
          P("Noé amava a Deus. E Deus pediu: Noé, construa um barco bem grande, a ARCA!", "ARCA",
            C("campo", ("👴", 34, 92, 1.3, "balanca", "Vou obedecer a Deus!"), ("🔨", 60, 60, 0.7, "balanca", "Toc, toc!"))),
          P("Noé trabalhou muitos dias, toc, toc, toc, até a arca ficar PRONTA.", "PRONTA",
            C("campo", ("🚢", 58, 86, 2.0), ("👴", 18, 92, 1.0, "pula"))),
          P("Os ANIMAIS entraram de dois em dois: leões, girafas, elefantes, coelhos...", "ANIMAIS",
            C("campo", ("🦁", 16, 92, 0.7, "anda"), ("🦁", 28, 92, 0.7, "anda"), ("🦒", 46, 92, 1.1, "anda"),
              ("🐘", 66, 92, 1.0, "anda"), ("🐇", 84, 94, 0.5, "pula"))),
          P("Então começou a CHUVA. Choveu muitos e muitos dias!", "CHUVA",
            C("chuva", ("🚢", 50, 84, 1.8, "balanca"), ("🌧️", 26, 30, 0.8, "flutua"), ("🌧️", 74, 24, 0.8, "flutua"))),
          P("Dentro da arca, todos estavam SEGUROS e secos, cuidados por Deus.", "SEGUROS",
            C("mar", ("🚢", 50, 82, 2.0, "balanca"), ("🦒", 40, 46, 0.5, "pisca"), ("🐘", 60, 50, 0.5, "pisca"))),
          P("A chuva parou. Noé soltou uma POMBA, e ela voltou com um raminho verde!", "POMBA",
            C("mar", ("🚢", 28, 84, 1.5, "balanca"), ("🕊️", 60, 38, 1.0, "flutua", "Achei terra!"), ("🌿", 70, 40, 0.5, "balanca"))),
          P("Todos desceram da arca. No céu, Deus colocou o ARCO-ÍRIS: uma promessa de amor!", "ARCO-ÍRIS",
            C("campo", ("🌈", 50, 46, 2.0), ("👴", 26, 92, 1.1, "pula", "Obrigado, Deus!"), ("🦁", 54, 92, 0.7, "pula"),
              ("🐇", 76, 94, 0.5, "pula"))),
      ]),
    L("davi_e_golias", "Davi e o Gigante", "🐑", "#65a30d", "biblia", "História bíblica",
      "Com fé e coragem, não precisamos ter medo dos gigantes da vida.", [
          P("Davi era um menino PASTOR. Ele cuidava das ovelhas e cantava para Deus.", "PASTOR",
            C("campo", ("👦", 32, 92, 1.2, "balanca", "O Senhor é o meu pastor!"), ("🐑", 60, 92, 0.8, "pula", "Mééé!"),
              ("🐑", 78, 92, 0.7, "pula"), ("🎶", 44, 46, 0.6, "flutua"))),
          P("Um GIGANTE chamado Golias assustava todo o exército do rei.", "GIGANTE",
            C("campo", ("🧔", 68, 94, 2.4, "treme", "Quem tem coragem?"), ("💂", 18, 92, 0.9, "treme"), ("💂", 32, 92, 0.9, "treme"))),
          P("Davi disse: eu não tenho MEDO, porque Deus está comigo!", "MEDO",
            C("campo", ("👦", 46, 92, 1.2, "pula", "Deus está comigo!"), ("✨", 60, 44, 0.6, "pisca"))),
          P("Ele escolheu cinco PEDRINHAS lisas no riacho.", "PEDRINHAS",
            C("rio", ("👦", 28, 92, 1.1), ("⚪", 54, 95, 0.3), ("⚪", 62, 95, 0.3), ("⚪", 70, 95, 0.3), ("⚪", 78, 95, 0.3), ("⚪", 86, 95, 0.3))),
          P("Davi girou a funda e... zum! A pedrinha acertou o gigante, que CAIU no chão!", "CAIU",
            C("campo", ("👦", 24, 92, 1.0, "gira"), ("💫", 62, 50, 0.8, "gira"), ("🧔", 72, 96, 1.6, "treme"))),
          P("Todos comemoraram! Davi mostrou que, com FÉ em Deus, até um pequeno vence grandes desafios.", "FÉ",
            C("campo", ("👦", 50, 92, 1.2, "pula", "Obrigado, Deus!"), ("💂", 24, 92, 0.9, "pula"), ("💂", 76, 92, 0.9, "pula"),
              ("🎉", 50, 40, 0.7, "flutua"))),
      ]),
    L("jonas_e_o_peixe", "Jonas e o Grande Peixe", "🐋", "#0369a1", "biblia", "História bíblica",
      "Obedecer é importante, e Deus sempre nos dá uma nova chance.", [
          P("Deus pediu a Jonas: vá à cidade de Nínive e fale do meu AMOR.", "AMOR",
            C("cidade", ("🧔", 40, 92, 1.3, "treme", "Ah, eu não quero ir..."), ("❤️", 64, 50, 0.6, "pisca"))),
          P("Mas Jonas não OBEDECEU e fugiu num barco para bem longe.", "OBEDECEU",
            C("mar", ("⛵", 56, 82, 1.4, "balanca"))),
          P("Veio uma TEMPESTADE enorme! As ondas balançavam o barco.", "TEMPESTADE",
            C("tempestade", ("⛵", 50, 82, 1.4, "treme"), ("⚡", 26, 30, 0.8, "pisca"), ("⚡", 76, 24, 0.6, "pisca"))),
          P("Jonas caiu no mar, e um PEIXE enorme o engoliu: glup!", "PEIXE",
            C("fundo_mar", ("🐋", 50, 76, 2.2, "flutua", "Glup!"), ("🐠", 20, 40, 0.5, "anda"))),
          P("Dentro do peixe, Jonas ORAVA: me perdoe, Deus! Agora eu vou obedecer.", "ORAVA",
            C("fundo_mar", ("🙏", 50, 72, 1.2, "pisca", "Me perdoe, Deus!"), ("✨", 66, 40, 0.5, "pisca"))),
          P("Depois de três dias, o peixe soltou Jonas na PRAIA. Blup!", "PRAIA",
            C("praia", ("🐋", 26, 80, 1.5, "balanca"), ("🧔", 72, 92, 1.1, "pula", "Obrigado, Deus!"))),
          P("Jonas foi a Nínive e falou do amor de Deus. Todos aprenderam a fazer o BEM!", "BEM",
            C("cidade", ("🧔", 28, 92, 1.2, "balanca"), ("👨", 52, 92, 1.0, "pula"), ("👩", 68, 92, 1.0, "pula"),
              ("👦", 84, 92, 0.8, "pula"), ("❤️", 50, 44, 0.6, "pisca"))),
      ]),
    L("daniel_e_os_leoes", "Daniel e os Leões", "🦁", "#b45309", "biblia", "História bíblica",
      "Quem confia em Deus nunca está sozinho.", [
          P("Daniel amava a Deus e ORAVA três vezes por dia, perto da janela.", "ORAVA",
            C("casa", ("🧔", 44, 92, 1.3, "", "Obrigado, Deus!"), ("🙏", 66, 62, 0.6, "pisca"))),
          P("Uns homens invejosos fizeram uma LEI: ninguém pode orar a Deus!", "LEI",
            C("cidade", ("📜", 50, 62, 1.0, "balanca"), ("👨", 24, 92, 1.0), ("👨", 76, 92, 1.0))),
          P("Mas Daniel continuou orando com FÉ, como sempre fazia.", "FÉ",
            C("casa", ("🧔", 44, 92, 1.3, "pisca"), ("✨", 64, 44, 0.6, "pisca"))),
          P("Então o colocaram numa COVA cheia de leões. Grrr!", "COVA",
            C("cova", ("🦁", 22, 92, 1.2, "treme", "Grrr!"), ("🦁", 78, 92, 1.2, "treme vira", "Grrr!"), ("🧔", 50, 92, 1.1))),
          P("Deus mandou um ANJO, que fechou a boca dos leões. Eles ficaram mansinhos!", "ANJO",
            C("cova", ("👼", 50, 42, 1.1, "flutua"), ("🦁", 22, 92, 1.1, "pisca"), ("🦁", 78, 92, 1.1, "pisca vira"), ("🧔", 50, 92, 1.0))),
          P("De manhã, o rei viu Daniel sem nenhum arranhão e ficou FELIZ: o Deus de Daniel é poderoso!", "FELIZ",
            C("campo", ("🤴", 30, 92, 1.2, "pula", "Daniel está bem!"), ("🧔", 62, 92, 1.2, "pula", "Deus me protegeu!"))),
      ]),
    L("nascimento_de_jesus", "O Nascimento de Jesus", "⭐", "#eab308", "biblia", "História bíblica",
      "Jesus é o maior presente de amor de Deus para o mundo.", [
          P("Maria e José viajaram muito até a cidade de BELÉM.", "BELÉM",
            C("deserto", ("🐴", 24, 92, 1.0, "anda"), ("👩", 44, 92, 1.1, "anda"), ("🧔", 60, 92, 1.2, "anda"))),
          P("Não tinha lugar para eles. Ficaram num ESTÁBULO, com os animais.", "ESTÁBULO",
            C("estabulo", ("🐄", 28, 92, 1.0, "", "Muuu!"), ("🐑", 54, 92, 0.8, "", "Mééé!"), ("🐴", 76, 92, 1.0))),
          P("Ali nasceu o menino JESUS! Maria o deitou na manjedoura, com palha macia.", "JESUS",
            C("estabulo", ("🌾", 50, 92, 1.2), ("👶", 50, 76, 0.9, "pisca"), ("👩", 26, 92, 1.2), ("🧔", 74, 92, 1.3))),
          P("Um ANJO contou aos pastores: nasceu o Salvador! E os anjos cantaram de alegria.", "ANJO",
            C("noite", ("👼", 50, 40, 1.1, "flutua", "Glória a Deus!"), ("🐑", 26, 92, 0.7), ("👨", 64, 92, 1.0, "treme"))),
          P("Uma ESTRELA brilhante guiou três reis magos, que vieram de longe.", "ESTRELA",
            C("deserto", ("⭐", 72, 28, 1.1, "pisca"), ("🐪", 26, 92, 1.2, "anda"), ("🤴", 50, 92, 1.0, "anda"), ("🤴", 64, 92, 1.0, "anda"))),
          P("Todos vieram adorar o menino Jesus e trouxeram PRESENTES. Era o primeiro Natal!", "PRESENTES",
            C("estabulo", ("👶", 50, 80, 0.9, "pisca"), ("🎁", 28, 92, 0.7, "pula"), ("🤴", 76, 92, 1.0), ("⭐", 50, 30, 0.8, "pisca"))),
      ]),
    L("jesus_acalma_tempestade", "Jesus Acalma a Tempestade", "⛵", "#2563eb", "biblia", "História bíblica",
      "Quando sentimos medo, podemos confiar em Jesus.", [
          P("Jesus e seus amigos entraram num BARCO para atravessar o lago.", "BARCO",
            C("mar", ("⛵", 50, 82, 1.6, "balanca"), ("🐟", 24, 96, 0.4, "flutua"))),
          P("Jesus estava cansado e DORMIU na parte de trás do barco.", "DORMIU",
            C("mar", ("⛵", 50, 82, 1.6, "balanca"), ("💤", 62, 44, 0.6, "flutua"))),
          P("De repente veio um VENTO forte e ondas enormes! Os amigos ficaram com medo.", "VENTO",
            C("tempestade", ("⛵", 50, 82, 1.6, "treme"), ("⚡", 22, 26, 0.8, "pisca"), ("💨", 76, 42, 0.9, "anda"))),
          P("Eles acordaram Jesus: Mestre, SOCORRO! Vamos afundar!", "SOCORRO",
            C("tempestade", ("⛵", 50, 82, 1.6, "treme"), ("😨", 50, 40, 0.7, "treme", "Socorro!"))),
          P("Jesus se levantou e disse: SILÊNCIO! Fique calmo! E o vento parou na hora.", "SILÊNCIO",
            C("mar", ("⛵", 50, 82, 1.6), ("✨", 50, 40, 1.0, "pisca"))),
          P("O lago ficou tranquilo. Os amigos disseram: até o vento e o mar OBEDECEM a Jesus!", "OBEDECEM",
            C("mar", ("⛵", 50, 82, 1.6, "flutua"), ("☀️", 78, 30, 0.8, "gira"), ("🐟", 26, 96, 0.4, "flutua"))),
      ]),
    L("ovelhinha_perdida", "A Ovelhinha Perdida", "🐑", "#10b981", "biblia", "História bíblica",
      "Para Deus, cada pessoa é muito especial e amada.", [
          P("Um bom PASTOR cuidava de cem ovelhinhas. Ele conhecia cada uma pelo nome.", "PASTOR",
            C("campo", ("🧔", 22, 92, 1.3, "balanca"), ("🐑", 46, 92, 0.6, "", "Mééé!"), ("🐑", 60, 92, 0.6, "pula"),
              ("🐑", 74, 92, 0.6), ("🐑", 88, 92, 0.6, "pula"))),
          P("À noite, ele CONTOU: noventa e oito, noventa e nove... faltava uma!", "CONTOU",
            C("noite", ("🧔", 40, 92, 1.3, "treme", "Cadê a minha ovelhinha?"), ("🐑", 64, 92, 0.6), ("🐑", 78, 92, 0.6))),
          P("O pastor saiu PROCURANDO pelas montanhas e pelos campos.", "PROCURANDO",
            C("montanha", ("🧔", 36, 92, 1.2, "anda", "Ovelhinha, cadê você?"))),
          P("Lá no alto, presa num arbusto, estava a ovelhinha: béééé! Ela estava com MEDO.", "MEDO",
            C("montanha", ("🌿", 58, 82, 1.0, "balanca"), ("🐑", 58, 72, 0.8, "treme", "Bééé!"))),
          P("O pastor a pegou no COLO, bem pertinho do coração, e voltou cantando.", "COLO",
            C("montanha", ("🧔", 50, 92, 1.4, "balanca"), ("🐑", 56, 62, 0.6, "pula"), ("❤️", 68, 44, 0.5, "pisca"))),
          P("Ele fez uma FESTA! Jesus ensinou: Deus ama cada um de nós assim.", "FESTA",
            C("campo", ("🧔", 24, 92, 1.2, "pula"), ("🐑", 50, 92, 0.6, "pula"), ("🐑", 66, 92, 0.6, "pula"),
              ("🐑", 82, 92, 0.6, "pula"), ("🎉", 54, 42, 0.7, "flutua"))),
      ]),
]

# ==============================================================================
# ⭐ ILUSTRAÇÕES DOS LIVROS DE LIÇÕES QUE JÁ EXISTIAM (uma cena por página)
# ==============================================================================
CENAS_LICOES: Dict[str, List[Dict[str, Any]]] = {
    "estrelinha_resiliente": [
        C("noite", ("⭐", 50, 58, 0.8, "pisca", "Eu quero brilhar!"), ("🌙", 80, 34, 0.9)),
        C("noite", ("☁️", 46, 74, 1.3, "flutua"), ("⭐", 38, 56, 0.7, "treme"), ("🌙", 80, 34, 0.9, "balanca", "Não desista!")),
        C("noite", ("⭐", 50, 58, 1.0, "pula", "Eu consigo!"), ("💖", 64, 42, 0.5, "pisca")),
        C("espaco", ("🌟", 50, 66, 1.6, "gira", "Eu brilhei!"), ("✨", 24, 36, 0.7, "pisca"), ("✨", 78, 30, 0.7, "pisca")),
    ],
    "leaozinho_corajoso": [
        C("rio", ("🦁", 24, 92, 1.1, "treme", "Tenho medo..."), ("🌉", 62, 86, 1.6)),
        C("floresta", ("🦁", 44, 92, 1.3), ("🐦", 60, 42, 0.6, "flutua", "Um passinho de cada vez!")),
        C("rio", ("🌉", 50, 86, 1.6), ("🦁", 46, 70, 0.8, "anda")),
        C("floresta", ("🦁", 50, 92, 1.4, "pula", "Eu consegui!"), ("👑", 50, 44, 0.6, "pisca"), ("🐦", 76, 34, 0.5, "flutua")),
    ],
    "tartaruga_calma": [
        C("floresta", ("🐇", 62, 92, 1.0, "anda", "Pressa, pressa!"), ("💨", 46, 88, 0.7), ("🌸", 20, 94, 0.6, "balanca")),
        C("jardim", ("🐢", 38, 92, 1.1, "", "Respire com calma..."), ("🌸", 62, 88, 0.7, "balanca"), ("🐇", 80, 92, 0.8)),
        C("montanha", ("🐢", 56, 62, 0.9, "anda", "Passo a passo!")),
        C("floresta", ("🐇", 40, 92, 0.9, "pisca"), ("🐢", 62, 92, 0.9), ("💚", 50, 44, 0.6, "pisca")),
    ],
    "bau_gratidao": [
        C("quarto", ("🎁", 56, 90, 1.2, "treme"), ("🧒", 26, 92, 1.2, "", "Um baú mágico!")),
        C("cozinha", ("🍲", 50, 78, 0.9, "pula"), ("🧒", 24, 92, 1.1, "balanca", "Obrigado!"), ("👨", 76, 92, 1.3)),
        C("quarto", ("🛏️", 38, 92, 1.6), ("🎁", 76, 90, 0.9, "pisca"), ("✨", 76, 58, 0.6, "pisca")),
        C("casa", ("🎁", 50, 90, 1.1, "pula"), ("👨‍👩‍👦", 50, 56, 0.9, "flutua"), ("✨", 24, 40, 0.6, "pisca")),
    ],
    "ponte_amizade": [
        C("rio", ("🐿️", 18, 82, 0.7, "pula", "Quero brincar do outro lado!"), ("🐹", 84, 82, 0.7, "pula vira", "Eu também!")),
        C("floresta", ("🐹", 34, 92, 0.9, "balanca", "Vamos trabalhar juntos?"), ("🐿️", 64, 92, 0.8, "pula"), ("💡", 50, 42, 0.6, "pisca")),
        C("rio", ("🌲", 18, 86, 1.2), ("🐹", 40, 84, 0.7, "anda"), ("🍃", 60, 58, 0.5, "flutua"), ("🐿️", 78, 84, 0.6, "anda")),
        C("rio", ("🌉", 50, 84, 1.8), ("🐿️", 36, 62, 0.5, "pula"), ("🐹", 62, 62, 0.5, "pula"), ("🎈", 82, 36, 0.6, "flutua")),
    ],
    "pequeno_samurai": [
        C("quarto", ("🥋", 34, 92, 1.2, "balanca", "Bom dia!"), ("🧸", 66, 92, 0.6)),
        C("casa", ("🥋", 40, 92, 1.2, "pula", "Hora de treinar!"), ("📚", 70, 88, 0.7)),
        C("quarto", ("🥋", 28, 92, 1.1), ("📦", 58, 92, 1.0), ("🚗", 58, 64, 0.5, "pula")),
        C("casa", ("👴", 30, 92, 1.3, "", "Você se tornou um mestre!"), ("🥋", 62, 92, 1.1, "pula"), ("🏆", 62, 46, 0.6, "pisca")),
    ],
    "cientista_ideias": [
        C("lab", ("🧒", 34, 92, 1.1), ("🤖", 66, 92, 1.2, "balanca", "Vamos inventar!"), ("⚙️", 50, 40, 0.6, "gira")),
        C("ceu", ("🧒", 50, 92, 1.1, "", "Por que o céu é azul?"), ("❓", 28, 40, 0.7, "balanca"), ("❓", 74, 34, 0.6, "balanca")),
        C("jardim", ("💡", 50, 38, 0.9, "pisca", "Plim!"), ("🌱", 38, 92, 0.7, "balanca"), ("💧", 62, 70, 0.5, "flutua")),
        C("lab", ("🤖", 50, 92, 1.3, "pula", "Você é genial!"), ("🎉", 28, 46, 0.6, "flutua"), ("✨", 72, 40, 0.6, "pisca")),
    ],
    "escudo_gentileza": [
        C("patio", ("🐻", 44, 92, 1.1, "treme", "Meu castelinho caiu..."), ("🏖️", 72, 92, 0.8)),
        C("patio", ("🧒", 34, 92, 1.1, "balanca", "Vamos fazer outro juntos?"), ("🐻", 64, 92, 1.0)),
        C("patio", ("🏰", 50, 90, 1.2, "pula"), ("🐻", 24, 92, 0.9, "pula"), ("🧒", 78, 92, 0.9, "pula")),
        C("campo", ("🛡️", 50, 66, 1.2, "pisca"), ("💖", 50, 38, 0.6, "pisca")),
    ],
    "dentinho_brilhante": [
        C("banheiro", ("🦷", 48, 78, 1.3, "treme", "Estou sujinho!"), ("🍫", 72, 88, 0.6)),
        C("banheiro", ("🧒", 34, 92, 1.2, "balanca", "Esfrega, esfrega!"), ("🦷", 64, 72, 0.8, "treme"), ("🧴", 80, 88, 0.6)),
        C("banheiro", ("🥤", 50, 82, 0.9, "balanca", "Bluuub!"), ("💧", 64, 56, 0.4, "flutua")),
        C("banheiro", ("😁", 50, 74, 1.4, "pula", "Olha meu sorriso!"), ("✨", 30, 40, 0.6, "pisca"), ("✨", 70, 36, 0.6, "pisca")),
    ],
    "ursinho_dorminhoco": [
        C("noite", ("🌙", 70, 34, 1.0, "pisca"), ("🌲", 20, 88, 1.4), ("🌲", 86, 88, 1.2)),
        C("noite", ("🐻", 50, 92, 1.3, "balanca", "Aaaah, que sono!")),
        C("quarto", ("🛏️", 54, 92, 1.8), ("🐻", 22, 92, 1.3, "", "Boa noite, filhinho!"), ("🐻", 54, 64, 0.7, "pisca")),
        C("quarto", ("🛏️", 50, 92, 1.8), ("🐻", 50, 64, 0.7, "pisca"), ("💤", 66, 40, 0.6, "flutua"), ("⭐", 30, 30, 0.5, "pisca")),
    ],
    "dividir_brinquedo": [
        C("campo", ("👧", 34, 92, 1.2, "pula", "Ganhei uma bola!"), ("⚽", 58, 92, 0.9, "pula")),
        C("campo", ("👧", 28, 92, 1.1), ("⚽", 44, 94, 0.6), ("👦", 72, 92, 1.2, "treme")),
        C("campo", ("👧", 34, 92, 1.1, "balanca", "Vamos brincar juntos?"), ("👦", 66, 92, 1.1, "pula", "Vamos!"), ("🤝", 50, 50, 0.6, "pisca")),
        C("campo", ("👧", 24, 92, 1.0, "anda"), ("⚽", 50, 80, 0.6, "pula"), ("👦", 76, 92, 1.0, "anda vira"), ("🎉", 50, 38, 0.6, "flutua")),
    ],
    "ajudante_casa": [
        C("quarto", ("🧸", 22, 92, 0.7), ("🚗", 42, 94, 0.6), ("🧩", 60, 92, 0.5), ("👧", 84, 92, 1.0, "treme", "Que bagunça!")),
        C("quarto", ("👧", 26, 92, 1.1, "pula"), ("📦", 54, 92, 1.1), ("🧸", 54, 62, 0.5, "pula")),
        C("cozinha", ("🍽️", 50, 78, 0.8, "balanca"), ("👧", 28, 92, 1.1), ("👨", 74, 92, 1.4)),
        C("casa", ("👨", 38, 92, 1.4, "", "Obrigado por ajudar!"), ("👧", 62, 92, 1.1, "pula"), ("❤️", 50, 44, 0.6, "pisca")),
    ],
    "patinho_chuva": [
        C("campo", ("☁️", 50, 42, 1.4, "flutua"), ("🦆", 30, 92, 0.8)),
        C("chuva", ("🌧️", 50, 36, 1.2, "flutua"), ("🦆", 40, 92, 0.8, "treme", "Quack!")),
        C("chuva", ("🦆", 44, 90, 1.0, "pula", "Splash, splash!"), ("💦", 62, 90, 0.6, "pula")),
        C("ceu", ("🌈", 50, 56, 1.8), ("🦆", 40, 92, 0.9, "pula", "Quack, quack!"), ("☀️", 80, 26, 0.6, "gira")),
    ],
    "robo_amigo": [
        C("lab", ("🤖", 50, 92, 1.4, "balanca", "Bip, bip!"), ("🔧", 76, 88, 0.6)),
        C("lab", ("🤖", 50, 92, 1.3, "pisca", "Ninguém brinca comigo..."), ("💭", 68, 44, 0.6, "flutua")),
        C("lab", ("👧", 30, 92, 1.1, "balanca", "Oi, Bip! Quer brincar?"), ("🤖", 66, 92, 1.2)),
        C("campo", ("👧", 34, 92, 1.0, "pula"), ("🤖", 62, 92, 1.1, "pula", "Bip, bip! Amiga!"), ("💙", 50, 44, 0.6, "pisca")),
    ],
    "cinco_patinhos": [
        C("jardim", ("🐞", 50, 70, 1.0, "flutua", "Uma!")),
        C("jardim", ("🌸", 34, 88, 0.9, "balanca", "Uma!"), ("🌸", 66, 88, 0.9, "balanca", "Duas!"), ("🐞", 50, 44, 0.6, "flutua")),
        C("jardim", ("🐛", 24, 92, 0.7, "anda", "Uma!"), ("🐛", 50, 92, 0.7, "anda", "Duas!"), ("🐛", 76, 92, 0.7, "anda", "Três!")),
        C("ceu", ("🦋", 14, 56, 0.6, "flutua", "Uma!"), ("🦋", 32, 38, 0.6, "flutua", "Duas!"), ("🦋", 50, 60, 0.6, "flutua", "Três!"),
          ("🦋", 68, 38, 0.6, "flutua", "Quatro!"), ("🦋", 86, 56, 0.6, "flutua", "Cinco!")),
    ],
    "cores_pintor": [
        C("casa", ("👨‍🎨", 28, 92, 1.3, "", "Vamos pintar!"), ("🎨", 62, 80, 1.1, "balanca")),
        C("casa", ("🍎", 50, 78, 1.2, "pula", "Vermelho!"), ("🖌️", 72, 60, 0.6, "balanca")),
        C("campo", ("🌳", 50, 88, 1.8, "balanca", "Verde!"), ("🖌️", 78, 60, 0.6, "balanca")),
        C("ceu", ("☀️", 50, 62, 1.6, "gira", "Amarelo!"), ("🖼️", 82, 88, 0.7)),
    ],
}


def livros_das_colecoes() -> List[Dict[str, Any]]:
    """Todos os livros novos (contos, escola e Bíblia)."""
    return CONTOS + ESCOLA + BIBLIA


def ilustrar_licoes(livros: List[Dict[str, Any]]) -> List[Dict[str, Any]]:
    """Devolve cópias dos livros de lições com a cena de cada página e a coleção."""
    saida = []
    for livro in livros:
        novo = dict(livro)
        novo.setdefault("colecao", "licoes")
        cenas = CENAS_LICOES.get(livro.get("id", ""))
        if cenas:
            paginas = []
            for n, pag in enumerate(livro.get("pages", [])):
                p = dict(pag)
                if n < len(cenas) and "cena" not in p:
                    p["cena"] = cenas[n]
                    p.setdefault("emoji", cenas[n]["itens"][0][0])
                paginas.append(p)
            novo["pages"] = paginas
        saida.append(novo)
    return saida
