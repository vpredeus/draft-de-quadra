# Draft de Quadra

Jogo de futsal para 2 a 4 pessoas no mesmo aparelho. Leiloe atletas reais, monte seu quinteto e acompanhe o campeonato lance a lance.

## Como jogar

Abra `game/index.html` no navegador e escolha **Jogar local**. O jogo roda com HTML, CSS e JavaScript, sem instalação ou conta. A opção **Jogar online** mostra o status das salas em desenvolvimento. [Abrir o jogo](game/index.html)

1. Dê um nome para cada time e escolha entre **Atuais**, **Lendas**, **Brasileirão** e **Champions League**. A classe europeia inclui quem jogou a Champions League, suas eliminatórias oficiais ou a antiga Copa dos Campeões. O sorteio inclui quem pertence a pelo menos uma classe selecionada e conta cada atleta uma única vez. Ronaldinho, por exemplo, está em **Lendas**, **Brasileirão** e **Champions League**.
2. O leilão tem cinco lotes por time e sorteia atletas suficientes para cobrir todas as posições. Com três times, os 15 lotes incluem pelo menos três goleiros, três fixos, três alas direitos, três alas esquerdos e três pivôs, sempre com atletas distintos. Até cinco reservas são sorteadas entre os demais atletas das categorias escolhidas, sem cota por posição.
3. Cada time recebe **R$ 20 fictícios** e **um pulo por leilão**. O dealer abre com pelo menos R$ 1 ou usa um pulo. Se pular deixar vagas sem atletas suficientes, o lance é obrigatório. Depois da abertura, os outros times podem aumentar ou passar sem gastar pulo. Ao fim do leilão, o jogo completa os elencos por R$ 1 por vaga.
4. Distribua seus cinco atletas livremente entre goleiro, fixo, ala direito, ala esquerdo e pivô.
5. Sorteie os confrontos. Cada equipe enfrenta as demais duas vezes, uma em casa e outra fora. A quadra mostra a escalação e marca gols, assistências e cartões junto aos retratos. Ao fim, confira os resultados e a classificação.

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
