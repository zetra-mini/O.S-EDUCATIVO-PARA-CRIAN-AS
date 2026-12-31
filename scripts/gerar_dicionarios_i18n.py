"""
Gera static/i18n/en.json e es.json a partir da tabela abaixo (pt -> en, es).
Para acrescentar um texto fixo: adicione uma linha e rode:  python3 scripts/gerar_dicionarios_i18n.py
Números viram {n0}, {n1}... e o nome da criança {nome} (igual ao lumi_idioma.js).
"""
import json
from pathlib import Path

T = [
    # ---- Menu da criança (kid_app_shell.js) ----
    ("Balões", "Balloons", "Globos"), ("Banho", "Bath", "Baño"), ("Blocos", "Blocks", "Bloques"),
    ("Brincar", "Play", "Jugar"), ("Carimbos", "Stamps", "Sellos"), ("Carregar", "Charge", "Cargar"),
    ("Cesta", "Basket", "Cesta"), ("Clima", "Weather", "Clima"), ("Cobrinha", "Snake", "Viborita"),
    ("Comer", "Eat", "Comer"), ("Comer Bem", "Eat Well", "Comer Bien"), ("Começa com", "Starts with", "Empieza con"),
    ("Contar", "Count", "Contar"), ("Continhas", "Little Sums", "Cuentitas"), ("Cores", "Colors", "Colores"),
    ("Corrida", "Race", "Carrera"), ("Criar", "Create", "Crear"), ("Descobrir", "Discover", "Descubrir"),
    ("Desenhos", "Cartoons", "Dibujos"), ("Diferente", "Different", "Diferente"), ("Dinos", "Dinos", "Dinos"),
    ("Dormir", "Sleep", "Dormir"), ("Em ordem", "In order", "En orden"), ("Emoções", "Feelings", "Emociones"),
    ("Energia", "Energy", "Energía"), ("Esperar", "Wait", "Esperar"), ("Falar Bem", "Speak Well", "Hablar Bien"),
    ("Festas", "Holidays", "Fiestas"), ("Formas", "Shapes", "Formas"), ("Histórias", "Stories", "Cuentos"),
    ("Inglês", "English", "Inglés"), ("Lanche", "Snack", "Merienda"), ("Lava-Jato", "Car Wash", "Lavadero"),
    ("Ler", "Read", "Leer"), ("Letras", "Letters", "Letras"), ("Liga-Pontos", "Connect the Dots", "Une los Puntos"),
    ("Limpinho", "All Clean", "Limpiecito"), ("Memória", "Memory", "Memoria"), ("Meu Dia", "My Day", "Mi Día"),
    ("Meus Apps", "My Apps", "Mis Apps"), ("Misturas", "Mixing", "Mezclas"), ("Música", "Music", "Música"),
    ("Naves", "Spaceships", "Naves"), ("Números", "Numbers", "Números"), ("O que vem?", "What's next?", "¿Qué sigue?"),
    ("Orquestra", "Orchestra", "Orquesta"), ("Ovo Surpresa", "Surprise Egg", "Huevo Sorpresa"), ("Pares", "Pairs", "Parejas"),
    ("Pescaria", "Fishing", "Pesca"), ("Pintar", "Paint", "Pintar"), ("Planetas", "Planets", "Planetas"),
    ("Polir", "Polish", "Pulir"), ("Que Bicho É?", "Which Animal?", "¿Qué Animal Es?"), ("Reciclar", "Recycle", "Reciclar"),
    ("Relógio", "Clock", "Reloj"), ("Robô", "Robot", "Robot"), ("Sapo e Dado", "Frog and Dice", "Sapo y Dado"),
    ("Sombras", "Shadows", "Sombras"), ("Sons dos Bichos", "Animal Sounds", "Sonidos de Animales"),
    ("Toupeira", "Mole", "Topo"), ("Trenzinho", "Little Train", "Trencito"), ("Voar", "Fly", "Volar"),
    ("Xadrez", "Chess", "Ajedrez"), ("Jogos", "Games", "Juegos"), ("Cuidar", "Care", "Cuidar"),
    ("Início", "Home", "Inicio"), ("Voltar", "Back", "Volver"), ("Historinha", "Story", "Cuentito"),
    ("Assistir", "Watch", "Ver"), ("Depois", "Later", "Después"), ("OK!", "OK!", "¡OK!"), ("Ver", "See", "Ver"),
    ("Fiz!", "Done!", "¡Listo!"), ("Missões", "Missions", "Misiones"), ("Loja", "Shop", "Tienda"),
    ("Moedas", "Coins", "Monedas"), ("Falar", "Talk", "Hablar"),
    # ---- Telas de desenho / avisos ----
    ("O desenho acabou!", "Cartoon time is over!", "¡Se acabaron los dibujos!"),
    ("Você cumpriu o combinado. Amanhã tem mais!", "You kept your promise. More tomorrow!", "Cumpliste lo acordado. ¡Mañana hay más!"),
    ("Chegou a hora do desenho!", "It's cartoon time!", "¡Llegó la hora de los dibujos!"),
    ("O desenho de hoje acabou", "Today's cartoons are over", "Los dibujos de hoy se acabaron"),
    ("Amanhã tem mais!", "More tomorrow!", "¡Mañana hay más!"),
    ("Primeiro, uma historinha!", "First, a little story!", "¡Primero, un cuentito!"),
    ("Depois tem desenho.", "Then it's cartoon time.", "Después hay dibujos."),
    ("Ainda não é hora do desenho", "It's not cartoon time yet", "Todavía no es hora de los dibujos"),
    ("Hora do Desenho", "Cartoon Time", "Hora de los Dibujos"),
    ("HORA DE ESCOVAR OS DENTINHOS!", "TIME TO BRUSH YOUR TEETH!", "¡HORA DE CEPILLARSE LOS DIENTES!"),
    ("OPERAÇÃO QUARTO LIMPO!", "CLEAN ROOM MISSION!", "¡OPERACIÓN CUARTO LIMPIO!"),
    ("HORA DO ALMOÇO DAS ESTRELAS!", "LUNCH TIME!", "¡HORA DEL ALMUERZO!"),
    ("HORA DE DORMIR E DESCANSAR!", "TIME TO SLEEP AND REST!", "¡HORA DE DORMIR Y DESCANSAR!"),
    ("MENSAGEM ESPECIAL DA FAMÍLIA!", "SPECIAL MESSAGE FROM YOUR FAMILY!", "¡MENSAJE ESPECIAL DE TU FAMILIA!"),
    ("Carregando! Bateria em {n0}%", "Charging! Battery at {n0}%", "¡Cargando! Batería al {n0}%"),
    ("Atenção! Bateria em {n0}%! Chame o papai ou a mamãe para colocar o carregador!",
     "Attention! Battery at {n0}%! Ask mom or dad to plug in the charger!",
     "¡Atención! ¡Batería al {n0}%! ¡Llama a papá o a mamá para poner el cargador!"),
    ("Atenção urgente! Bateria em {n0}%! Coloque o carregador na tomada agora!",
     "Urgent! Battery at {n0}%! Plug in the charger now!",
     "¡Urgente! ¡Batería al {n0}%! ¡Conecta el cargador ahora!"),
    ("Pronto, {nome}! Deixei o brilho da tela em {n0} por cento.",
     "Done, {nome}! I set the screen brightness to {n0} percent.",
     "¡Listo, {nome}! Dejé el brillo de la pantalla al {n0} por ciento."),
    # ---- Boas-vindas ----
    ("Oi! Eu sou o Nobi!", "Hi! I'm Nobi!", "¡Hola! ¡Soy Nobi!"),
    ("Escolha o idioma", "Choose the language", "Elige el idioma"),
    ("Qual é o seu nome?", "What's your name?", "¿Cómo te llamas?"),
    ("Quantos anos você tem?", "How old are you?", "¿Cuántos años tienes?"),
    ("Toque na sua idade!", "Tap your age!", "¡Toca tu edad!"),
    ("Já vêm liberados os jogos da idade da criança. Toquem num jogo apagado para liberar, mesmo de outra idade, ou num aceso para guardar.",
     "The games for your child's age come unlocked. Tap a dimmed game to unlock it, even from another age, or a lit one to put it away.",
     "Los juegos de la edad del niño ya vienen liberados. Toquen un juego apagado para liberarlo, aunque sea de otra edad, o uno encendido para guardarlo."),
    ("Digam a idade da criança para aparecerem os jogos certos.", "Tell us the child's age so the right games show up.",
     "Digan la edad del niño para que aparezcan los juegos adecuados."),
    ("Digite o nome", "Type the name", "Escribe el nombre"),
    ("Continuar", "Continue", "Continuar"), ("Começar!", "Let's go!", "¡Empezar!"),
    ("Escolha seu amigo", "Choose your friend", "Elige a tu amigo"), ("Escolha a cor", "Choose the color", "Elige el color"),
    ("Gato", "Cat", "Gato"), ("Unicórnio", "Unicorn", "Unicornio"),
    ("Azul", "Blue", "Azul"), ("Rosa", "Pink", "Rosa"), ("Roxo", "Purple", "Morado"), ("Verde", "Green", "Verde"),
    ("Oi! Eu sou o Nobi! Escolha o idioma.", "Hi! I'm Nobi! Choose the language.", "¡Hola! ¡Soy Nobi! Elige el idioma."),
    ("Escolha seu amigo!", "Choose your friend!", "¡Elige a tu amigo!"), ("Escolha a cor!", "Choose the color!", "¡Elige el color!"),
    ("Oba, {nome}! Agora somos amigos! Vamos brincar?", "Yay, {nome}! Now we're friends! Shall we play?", "¡Bien, {nome}! ¡Ahora somos amigos! ¿Jugamos?"),
    ("anos", "years old", "años"), ("Peça ajuda para o papai ou a mamãe", "Ask mom or dad for help", "Pide ayuda a papá o a mamá"),
    # ---- Painel dos Pais: abas ----
    ("🏠 Início", "🏠 Home", "🏠 Inicio"), ("📋 Missões", "📋 Missions", "📋 Misiones"),
    ("🛍️ Loja e moedas", "🛍️ Shop and coins", "🛍️ Tienda y monedas"),
    ("⏱️ Tempo de tela e apps", "⏱️ Screen time and apps", "⏱️ Tiempo de pantalla y apps"),
    ("🎨 Galeria", "🎨 Gallery", "🎨 Galería"), ("📚 Histórias", "📚 Stories", "📚 Cuentos"),
    ("🧒 Criança e Nobi", "🧒 Child and Nobi", "🧒 Niño y Nobi"),
    ("🧠 Inteligência (IA)", "🧠 Intelligence (AI)", "🧠 Inteligencia (IA)"),
    ("📡 Acesso de outro aparelho", "📡 Access from another device", "📡 Acceso desde otro dispositivo"),
    ("💻 Aparelho e energia", "💻 Device and power", "💻 Dispositivo y energía"),
    ("🛠️ Problemas e registros", "🛠️ Problems and logs", "🛠️ Problemas y registros"),
    # ---- Painel: cartões ----
    ("📊 Resumo do Dia em Tempo Real", "📊 Today's Summary (Live)", "📊 Resumen del Día en Tiempo Real"),
    ("💌 Presença Paterna: Recados Secretos", "💌 Parent Presence: Secret Messages", "💌 Presencia de los Padres: Mensajes Secretos"),
    ("⚡ Ações Rápidas Imediatas", "⚡ Quick Actions", "⚡ Acciones Rápidas"),
    ("⏰ Central de Alarmes de Rotina Imediatos", "⏰ Routine Alarms", "⏰ Alarmas de Rutina"),
    ("⏱️ Linha do Tempo de Atividades do Dia (Hoje)", "⏱️ Today's Activity Timeline", "⏱️ Actividades de Hoy"),
    ("🤖 Motores de Inteligência Artificial", "🤖 Artificial Intelligence Engines", "🤖 Motores de Inteligencia Artificial"),
    ("🚩 Denunciar resposta da IA", "🚩 Report an AI answer", "🚩 Denunciar respuesta de la IA"),
    ("🧒 Perfil da Criança & Personalização", "🧒 Child Profile & Personalization", "🧒 Perfil del Niño y Personalización"),
    ("🎬 Cinema: YouTube Kids & Netflix Infantil", "🎬 Cartoons: YouTube Kids & Netflix Kids", "🎬 Cine: YouTube Kids y Netflix Infantil"),
    ("📱 Apps Instalados no Celular (Jogos & Temporizador)", "📱 Installed Apps (Games & Timer)", "📱 Apps Instaladas (Juegos y Temporizador)"),
    ("🛡️ Bloqueador de Anúncios & Filtro Família", "🛡️ Ad Blocker & Family Filter", "🛡️ Bloqueador de Anuncios y Filtro Familiar"),
    ("📚 Coleções de livros", "📚 Book collections", "📚 Colecciones de libros"),
    ("🎁 Pote do Tesouro & Economia de Fichas", "🎁 Treasure Jar & Coins", "🎁 Tarro del Tesoro y Monedas"),
    ("🛍️ Loja do Filho — Produtos para comprar com as moedas", "🛍️ Child's Shop — Things to buy with coins", "🛍️ Tienda del Niño — Cosas para comprar con monedas"),
    ("➕ Criar Nova Missão de Rotina para a criança", "➕ Create a New Routine Mission", "➕ Crear Nueva Misión de Rutina"),
    ("📋 Missões de Rotina Ativas & Status de Hoje", "📋 Active Routine Missions & Today's Status", "📋 Misiones de Rutina Activas y Estado de Hoy"),
    ("💾 Backup dos dados", "💾 Data backup", "💾 Copia de seguridad"),
    ("💡 Brilho da Tela e Filtro Noturno Circadiano", "💡 Screen Brightness & Night Filter", "💡 Brillo de Pantalla y Filtro Nocturno"),
    ("🌐 Idioma do sistema", "🌐 System language", "🌐 Idioma del sistema"),
    ("Idioma", "Language", "Idioma"), ("Idade da criança", "Child's age", "Edad del niño"),
    ("Nome da criança", "Child's name", "Nombre del niño"),
    ("Salvar", "Save", "Guardar"), ("Cancelar", "Cancel", "Cancelar"), ("Entrar", "Enter", "Entrar"),
    ("Sair", "Exit", "Salir"), ("Excluir", "Delete", "Eliminar"), ("Adicionar", "Add", "Agregar"),
    ("PIN dos pais", "Parents' PIN", "PIN de los padres"),
]

# Linhas extras (pt|en|es) em scripts/dicionario_extra.txt
_extra = Path(__file__).resolve().parent / "dicionario_extra.txt"
_ja = {pt for pt, _, _ in T}
for _linha in _extra.read_text(encoding="utf-8").splitlines():
    if not _linha.strip() or _linha.startswith("#"):
        continue
    _p = _linha.split("|")
    assert len(_p) == 3, f"linha inválida em dicionario_extra.txt: {_linha}"
    if _p[0] not in _ja:
        T.append((_p[0], _p[1], _p[2]))
        _ja.add(_p[0])

raiz = Path(__file__).resolve().parent.parent / "static" / "i18n"
raiz.mkdir(parents=True, exist_ok=True)
chaves = [pt for pt, _, _ in T]
assert len(chaves) == len(set(chaves)), "texto repetido na tabela"
for pos, cod in ((1, "en"), (2, "es")):
    dados = {"idioma": cod, "textos": {linha[0]: linha[pos] for linha in T}}
    (raiz / f"{cod}.json").write_text(json.dumps(dados, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
print(f"{len(T)} textos -> en.json, es.json")
