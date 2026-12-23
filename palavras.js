// Palavras do Kraken: cada tema é um baralho. Com um tema só de 25 palavras, a mesa joga com a
// cartela inteira; com vários (ou com o Clássico), são sorteadas 25.
//
// Pode editar à vontade, separando por vírgula (nome composto vale: "One Piece"). Palavra curta
// fica maior na tela: até 11 letras é o ideal. O sorteio sai daqui, igual em todos os celulares:
// quem estiver com uma lista antiga é avisado pela sala.

(function (root) {
  const lista = (texto) => texto.split(',').map((p) => p.replace(/\s+/g, ' ').trim()).filter(Boolean);

  const TEMAS = [
    {
      id: 'classico',
      nome: 'Clássico',
      palavras: lista(`
        Abacaxi, Abelha, Acento, Agulha, Águia, Álbum, Algodão, Alvo, Anel, Anjo, Antena, Apito,
        Aranha, Arco, Areia, Arquivo, Árvore, Asa, Astronauta, Avião, Bacia, Bala, Balança, Balão,
        Baleia, Banana, Banco, Banda, Bandeira, Banheira, Baralho, Barba, Barco, Barra, Barraca,
        Barril, Base, Bateria, Batida, Baú, Bico, Bigode, Bilhete, Bloco, Boca, Boi, Bola, Bolha,
        Bolsa, Bomba, Boneca, Borboleta, Borracha, Bota, Botão, Braço, Brasil, Brinco, Bruxa,
        Buraco, Bússola, Cabeça, Cabo, Cabra, Cachorro, Cadeira, Café, Caixa, Cama, Câmera, Camelo,
        Caminhão, Campo, Canal, Caneta, Canguru, Canto, Capa, Capital, Carta, Cartão, Casamento,
        Casca, Castelo, Cauda, Cavalo, Caverna, Cegonha, Cera, Cerca, Céu, Chá, Chama, Chapa, Chave,
        Chefe, Chifre, China, Chuva, Cidade, Cinema, Circo, Cobra, Coco, Código, Coelho, Cola,
        Coluna, Colher, Compasso, Concha, Conta, Copa, Copo, Coração, Coral, Corda, Coroa, Corrente,
        Corrida, Corte, Costa, Couro, Cravo, Cruz, Cubo, Dado, Dama, Dança, Dedo, Dente, Desenho,
        Deserto, Detetive, Diamante, Dinheiro, Disco, Dragão, Egito, Elefante, Elevador, Escada,
        Escola, Escorpião, Escudo, Espelho, Espinho, Espírito, Estação, Estádio, Estrada, Estrela,
        Faca, Fada, Faixa, Fantasma, Farinha, Farol, Feira, Feitiço, Ferro, Festa, Ficha, Fila,
        Filme, Filtro, Fio, Fita, Flauta, Flecha, Floresta, Foca, Fogo, Foguete, Folha, Fonte,
        Forma, Formiga, Forno, França, Fumaça, Galho, Galo, Gancho, Garçom, Garfo, Garganta,
        Garrafa, Gato, Gelo, Gema, Gênio, Gigante, Girafa, Globo, Golpe, Gota, Grade, Grampo,
        Granada, Grécia, Greve, Grilo, Guarda, Guitarra, Harpa, Herói, História, Hospital, Hotel,
        Igreja, Ilha, Ímã, Imposto, Inverno, Isca, Janela, Joelho, Jogo, Jornal, Juiz, Júpiter,
        Laço, Ladrão, Lagarta, Lago, Lâmpada, Lança, Laranja, Lata, Leão, Leite, Lente, Leque,
        Letra, Lima, Língua, Linha, Lixo, Lobo, Lousa, Lua, Luta, Luva, Maçã, Macaco, Machado,
        Madeira, Mágico, Mala, Mancha, Manga, Manta, Mapa, Máquina, Maratona, Marca, Marte, Martelo,
        Massa, Médico, Meia, Mel, Mercado, Mergulho, Mesa, Metrô, México, Milho, Mina, Moeda, Mola,
        Molho, Morcego, Mosca, Motor, Múmia, Muro, Museu, Música, Nariz, Natal, Navio, Neve, Ninho,
        Ninja, Nó, Noite, Noiva, Nota, Novela, Nuvem, Óculos, Óleo, Olho, Onda, Orelha, Órgão,
        Orquestra, Osso, Ouro, Ovelha, Ovo, Padre, Palácio, Palco, Palha, Palma, Panela, Papel,
        Parede, Passagem, Passe, Pasta, Pata, Pato, Pé, Pedra, Peito, Peixe, Pena, Pente, Perna,
        Pérola, Peru, Peso, Piano, Pilha, Piloto, Pimenta, Pinguim, Pintura, Pipa, Pirâmide, Pista,
        Placa, Planeta, Planta, Plástico, Ponte, Ponto, Porca, Porta, Porto, Praça, Praia, Prata,
        Prato, Prego, Princesa, Professor, Programa, Pulga, Pulmão, Punho, Quadra, Quadro, Quarto,
        Queijo, Rabo, Rádio, Raio, Raiz, Raposa, Raquete, Rato, Receita, Rede, Regra, Rei, Relógio,
        Remédio, Remo, Rio, Robô, Rocha, Roda, Rolha, Rolo, Roma, Rosa, Rosto, Rua, Saco, Sal,
        Salto, Samba, Santo, Sapo, Satélite, Seda, Selo, Sereia, Serra, Sino, Sirene, Sofá, Sol,
        Sola, Soldado, Sombra, Sopa, Sorriso, Sorte, Tábua, Taça, Tambor, Tampa, Tanque, Tapete,
        Tartaruga, Tatu, Táxi, Teatro, Teclado, Teia, Tela, Telefone, Telhado, Templo, Tempo, Tênis,
        Terno, Terra, Tesoura, Testa, Teto, Tigre, Tijolo, Tinta, Tiro, Toalha, Tomada, Torneira,
        Torre, Touro, Trança, Trave, Trem, Trenó, Trigo, Trilho, Tromba, Trono, Truque, Tubarão,
        Tubo, Túnel, Unha, Universo, Urna, Urso, Vaca, Vaga, Vampiro, Vapor, Vara, Varal, Vaso,
        Vassoura, Veia, Vela, Veneno, Vento, Verão, Viagem, Vidro, Violão, Vírus, Volante, Voo,
        Vulcão, Xadrez, Xarope, Xícara, Zebra, Zero, Zíper
      `),
    },
    {
      id: 'natureza',
      nome: 'Natureza',
      palavras: lista(`
        Deserto, Caverna, Semente, Orvalho, Cometa, Vulcão, Geleira, Furacão, Neblina, Estrela,
        Floresta, Tornado, Arco-íris, Eclipse, Selva, Oceano, Trovão, Planície, Pétala, Abismo,
        Montanha, Cachoeira, Pântano, Raiz, Recife
      `),
    },
    {
      id: 'lugares',
      nome: 'Lugares para sair',
      palavras: lista(`
        Parque, Praia, Cinema, Museu, Teatro, Bar, Boate, Jardim, Circo, Estádio, Aquário, Spa,
        Trilha, Feira, Galeria, Pista, Mirante, Centro, Café, Clube, Shopping, Arena, Bosque, Porto,
        Igreja
      `),
    },
    {
      id: 'doces',
      nome: 'Doces',
      palavras: lista(`
        Chocolate, Caramelo, Chiclete, Pirulito, Goiabada, Beijinho, Paçoca, Pudim, Musse, Trufa,
        Bala, Gelatina, Suspiro, Quindim, Jujuba, Brigadeiro, Brownie, Cookie, Donut, Torta, Sonho,
        Churros, Bolo, Sorvete, Geleia
      `),
    },
    {
      id: 'legumes',
      nome: 'Legumes e verduras',
      palavras: lista(`
        Alface, Couve, Tomate, Pepino, Cenoura, Batata, Rúcula, Brócolis, Palmito, Chuchu, Abóbora,
        Quiabo, Milho, Espinafre, Repolho, Ervilha, Rabanete, Jiló, Mandioca, Alho, Cebola, Salsa,
        Coentro, Beterraba, Maxixe
      `),
    },
    {
      id: 'roupas',
      nome: 'Roupas',
      palavras: lista(`
        Camisola, Calças, Casaco, Vestido, Saia, Meias, Sapato, Gravata, Cinto, Chapéu, Luvas,
        Cachecol, Pijamas, Sobretudo, Blusa, Colete, Uniforme, Sapatilha, Botas, Boné, Avental,
        Camisa, Cueca, Calcinha, Sutiã
      `),
    },
    {
      id: 'maquiagem',
      nome: 'Maquiagem',
      palavras: lista(`
        Batom, Rímel, Base, Blush, Sombra, Gloss, Pincel, Esponja, Curvex, Primer, Lápis, Fixador,
        Paleta, Glitter, Bronzer, Pó, Máscara, Corretivo, Lenço, Contorno, Cílios, Maleta, Espelho,
        Pinça, Bálsamo
      `),
    },
    {
      id: 'eletro',
      nome: 'Eletrodomésticos',
      palavras: lista(`
        Fogão, Freezer, Batedeira, Mixer, Moedor, Exaustor, Adega, Chaleira, Torradeira, Cafeteira,
        Aspirador, Ventilador, Secadora, Ferro, Lavadora, Airfryer, Forno, Grill, Balança,
        Fritadeira, Cooktop, Cooler, Frigobar, Rádio, TV
      `),
    },
    {
      id: 'carro',
      nome: 'Carro',
      palavras: lista(`
        Volante, Pneu, Motor, Bateria, Gasolina, Farol, Espelho, Para-brisa, Chave, Trava, Banco,
        Cinto, Freio, Ré, Marcha, Escape, Radiador, Roda, Capô, Tanque, Placa, Chassi, Estepe,
        Airbag, Painel
      `),
    },
    {
      id: 'cyberpunk',
      nome: 'Cyberpunk',
      palavras: lista(`
        Cyborg, Hacker, Neon, Drone, Android, Neural, Prótese, Matriz, Vírus, Glow, Chip, Laser,
        Implante, Robô, Megacorp, Rede, Avatar, Crédito, Skynet, Punk, Distopia, Cyber, Sintético,
        Modificar, I.A.
      `),
    },
    {
      id: 'rpg',
      nome: 'RPG',
      palavras: lista(`
        Guerreiro, Mago, Ladino, Clérigo, Bárbaro, Dragão, Orc, Goblin, Mestrar, Dados, Crítico,
        Nível, Missão, Grimório, Poção, Espada, Escudo, Cajado, Masmorra, Taverna, Perícia, Talento,
        Mana, Tesouro, Atributo
      `),
    },
    {
      id: 'anime',
      nome: 'Anime e mangá',
      palavras: lista(`
        Naruto, Bleach, Akira, One Piece, Shonen, Seinen, Shojo, Otaku, Cosplay, Yuri, Yaoi, Mecha,
        Isekai, Manga, Anime, Waifu, Oni, Kawaii, Chibi, Fanfic, Otome, Pokémon, Digimon, Berserk,
        Jojo
      `),
    },
    {
      id: 'ordem',
      nome: 'Ordem Paranormal',
      palavras: lista(`
        Ritual, Medo, Símbolo, Escritas, Entidade, Relíquia, Marcado, NEX, Ordem, Agente, Cultista,
        Enigma, Sanidade, Sangue, Morte, Energia, Cinzas, Sinais, Equipe, Investigar, Sacrifício,
        Criatura, Escriptas, Gaudérios, Luzidio
      `),
    },
    {
      id: 'crime',
      nome: 'Crime e drogas',
      palavras: lista(`
        Tráfico, Assalto, Roubo, Fuga, Prisão, Cadeia, Polícia, Agente, Arma, Munição, Gangue,
        Cartel, Máfia, Suborno, Delito, Crime, Droga, Cocaína, Heroína, Crack, Canábis, LSD,
        Assassino, Criminoso, Facção
      `),
    },
  ];

  if (typeof module !== 'undefined' && module.exports) module.exports = TEMAS;
  else root.KRAKEN_TEMAS = TEMAS;
})(typeof window !== 'undefined' ? window : globalThis);
