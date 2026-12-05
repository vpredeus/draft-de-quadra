# Draft de Quadra

Jogo de futsal para 2 a 4 pessoas no mesmo aparelho. Leiloe atletas reais, monte seu quinteto e acompanhe o campeonato lance a lance.

## Como jogar

Abra `game/index.html` no navegador e escolha **Jogar local**. O jogo roda com HTML, CSS e JavaScript, sem instalação ou conta. A opção **Jogar online** mostra o status das salas em desenvolvimento. [Abrir o jogo](game/index.html)

1. Dê um nome para cada time e escolha entre **Atuais**, **Lendas** e **Brasileirão**. Você pode marcar mais de uma classe. Brasileirão reúne atletas em atividade e aposentados que jogaram na Série A.
2. Cada time recebe **R$ 20 fictícios**. O dealer da rodada abre o lance com pelo menos R$ 1. Os outros times podem aumentar ou passar. Ao fim do leilão, o jogo completa os elencos por R$ 1 por vaga.
3. Distribua seus cinco atletas livremente entre goleiro, fixo, ala direito, ala esquerdo e pivô.
4. Sorteie os confrontos. Cada equipe enfrenta as demais duas vezes, uma em casa e outra fora. A quadra mostra a escalação e marca gols, assistências e cartões junto aos retratos. Ao fim, confira os resultados e a classificação.

O simulador usa as notas dos atletas para influenciar os lances. Você pode pausar ou acelerar as partidas, e o navegador salva o progresso da sessão.

## Estrutura

```text
.
├── README.md
└── game/
    ├── index.html       # Entrada do jogo
    ├── app.js           # Interface, escalação e quadra ao vivo
    ├── game.js          # Regras do leilão e simulador de partidas
    ├── players.js       # Catálogo de atletas
    ├── styles.css       # Estilos e layout responsivo
    └── assets/          # Imagens, retratos, fontes e créditos
```

## Créditos

Os retratos dos atletas vieram da Wikimedia Commons e foram recortados e redimensionados para o jogo. Consulte a autoria, o arquivo original e a licença de cada foto. [Créditos das fotos](game/assets/ft_jogadores/creditos.html)
