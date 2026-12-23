# Kraken

Jogo de palavras em dois times para jogar presencialmente, cada pessoa no seu celular. De 2 a 20 pessoas.

São 25 ilhas, cada uma com uma palavra. Duas tripulações, a do **Barba Ruiva** e a do **Barba Azul**, procuram os seus tesouros. Só os dois **capitães** veem o mapa que diz o que há em cada ilha: 9 tesouros de quem começa, 8 da outra tripulação, 7 ilhas desertas e 1 onde dorme o **Kraken**.

1. Na sua vez, o capitão fala em voz alta **uma palavra e um número**. A palavra lembra as ilhas, e o número diz quantas são: para MANGA e BANANA, "fruta, 2".
2. A tripulação conversa, toca numa ilha e **cava**. Uma pessoa só confirma.
   - Tesouro seu: pode cavar outra, até o número da dica mais uma, ou parar quando quiser.
   - Ilha deserta: passa a vez.
   - Tesouro do rival: passa a vez, e o tesouro é dele.
   - Kraken: a tripulação perde na hora.
3. Vence quem achar primeiro todos os seus tesouros.

**A dica é falada.** Ninguém digita nem toca o que já disse em voz alta: o app não sabe qual foi a dica nem conta quantas ilhas ainda dá para cavar. Isso é da mesa.

**Dica que não vale** (letra, rima, palavra que está na mesa ou parte dela): quem decide é o capitão da outra tripulação. Se ele tocar em "Essa dica não vale", a vez passa e ele pode abrir uma ilha sua.

**Pouca gente:** com 3 pessoas, são dois capitães e uma pessoa que cava pelos dois. A partir de 2, dá para jogar todo mundo junto contra um rival de mentira, que leva um tesouro a cada vez.

**Capitão sumiu:** outra pessoa da tripulação dele pode assumir o mapa, se ainda sobrar alguém para cavar. Se ele ia abrir uma ilha, qualquer pessoa pode seguir sem abrir.

As palavras saem de 14 temas, e quem organiza escolhe quais entram na sala.

Versão digital, com tema, nomes, desenhos e palavras próprios, da mecânica de *Codenames* (*Código Secreto*).

## Como funciona

Site 100% estático (GitHub Pages). A partida não mora em nenhum celular específico: é um log de eventos que todos os aparelhos da sala guardam e trocam entre si pela [biblioteca de salas da Igoteca](https://github.com/igorcruzf/academia_boardgame_backend) (`vendor/salas.js`). Por isso:

- **fechar a aba ou o navegador não tira ninguém do jogo**: abrindo o site de novo aparece "Voltar para a sala";
- entrar com o mesmo nome em outro celular pergunta "é você?" e continua de onde parou;
- quem organiza pode sair: a próxima pessoa que chegou assume;
- quem some por mais de um minuto fica "ausente" e o jogo não fica esperando por essa pessoa;
- na aba **Mesa**, dá para passar a organização, encerrar a partida, e votar para tirar alguém: sai com os votos de metade da mesa (pelo menos 2).

O mapa vai para todos os aparelhos, como o resto da partida; quem esconde é a tela (`viewFor`, em `game.js`). Entre amigos, na mesma mesa, basta.

| Arquivo | O que faz |
|---|---|
| `game.js` | Regras, placar e o que cada jogador pode ver |
| `vendor/salas.js` | Biblioteca de salas (cópia de `lib/dist/salas.js` do repositório do backend) |
| `app.js` | Telas |
| `desenho.js` | O bicho, as ilhas, os capitães e os ícones, desenhados em SVG |
| `palavras.js` | Palavras de cada tema (edite à vontade) |

## Rodar localmente

```bash
npm start   # http://localhost:3000
npm test
```
