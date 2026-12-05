# Draft de Quadra

Jogo de futsal para 2 a 4 pessoas no mesmo aparelho. Leiloe atletas reais, monte seu quinteto e acompanhe o campeonato lance a lance.

## Como jogar

Abra `game/index.html` no navegador. O jogo roda localmente com HTML, CSS e JavaScript, sem instalação ou conta. [Abrir o jogo](game/index.html)

1. Dê um nome para cada time e escolha as classes do sorteio: **Atuais**, **Lendas** ou as duas.
2. Cada time recebe **R$ 20 fictícios**. O dealer da rodada abre o lance com pelo menos R$ 1. Os outros times podem aumentar ou passar. Ao fim do leilão, o jogo completa os elencos por R$ 1 por vaga.
3. Distribua seus cinco atletas livremente entre goleiro, fixo, ala direito, ala esquerdo e pivô.
4. Sorteie os confrontos. Cada equipe enfrenta todas as demais. A quadra mostra a escalação e marca gols, assistências e cartões junto aos retratos. Ao fim, confira os resultados e a classificação.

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

Os retratos dos 50 atletas vieram da Wikimedia Commons e foram recortados e redimensionados para o jogo. Consulte a autoria, o arquivo original e a licença de cada foto. [Créditos das fotos](game/assets/ft_jogadores/creditos.html)
