# Draft de Quadra

Jogo de futsal para 2 a 4 pessoas no mesmo aparelho ou em uma sala online. Leiloe atletas reais, monte seu quinteto e acompanhe o campeonato lance a lance.

## Como jogar

Para jogar no mesmo aparelho, abra `game/index.html` no navegador e escolha **Jogar local**. Para jogar com amigos em outros aparelhos, acesse uma instalação com a API configurada e escolha **Jogar online**.

1. Dê um nome para cada time e escolha entre **Atuais**, **Lendas**, **Brasileirão** e **Champions League**. A classe europeia inclui quem jogou a Champions League, suas eliminatórias oficiais ou a antiga Copa dos Campeões. O sorteio inclui quem pertence a pelo menos uma classe selecionada e conta cada atleta uma única vez. Ronaldinho, por exemplo, está em **Lendas**, **Brasileirão** e **Champions League**.
2. O leilão tem cinco lotes por time e sorteia atletas suficientes para cobrir todas as posições. Com três times, os 15 lotes incluem pelo menos três goleiros, três fixos, três alas direitos, três alas esquerdos e três pivôs, sempre com atletas distintos. Até cinco reservas são sorteadas entre os demais atletas das categorias escolhidas, sem cota por posição.
3. Cada time recebe **R$ 20 fictícios** e **um pulo por leilão**. O dealer abre com pelo menos R$ 1 ou usa um pulo. Se pular deixar vagas sem atletas suficientes, o lance é obrigatório. Depois da abertura, os outros times podem aumentar ou passar sem gastar pulo. Ao fim do leilão, o jogo completa os elencos por R$ 1 por vaga.
4. Distribua seus cinco atletas livremente entre goleiro, fixo, ala direito, ala esquerdo e pivô.
5. Sorteie os confrontos. Cada equipe enfrenta as demais duas vezes, uma em casa e outra fora. A quadra mostra a escalação e marca gols, assistências e cartões junto aos retratos. Ao fim, confira os resultados e a classificação.

O simulador usa as notas dos atletas para influenciar os lances. Você pode pausar ou acelerar as partidas. No modo local, o navegador salva o progresso da sessão.

## Salas online

A sala aceita de dois a quatro jogadores por código ou link. Na espera, cada jogador pode mudar o nome e a cor do time e indicar que está pronto. Quando todos estiverem prontos, o anfitrião escolhe as classes do sorteio e começa o leilão com quem estiver na sala.

Cada jogador dá lances na sua vez e confirma a própria escalação. O anfitrião sorteia os confrontos depois dessas confirmações e conduz a simulação. A lista de jogadores fica disponível durante o campeonato. Se o anfitrião sair da sala, o próximo jogador que entrou assume. Um time cujo jogador sai durante o campeonato continua no sorteio de confrontos, com lance mínimo nas aberturas, passes nas disputas e escalação automática.

Durante o leilão, a escalação e os jogos, **Cancelar partida** abre uma votação. Todos os jogadores da sala precisam aprovar para voltar à espera. **Sair da sala** permite que um jogador saia individualmente. Ao terminar a última partida, o jogo mostra a classificação final para todos. Cada jogador usa **Voltar à sala** para retornar à espera, onde pode consultar a classificação anterior ou marcar que está pronto para outro campeonato.

Recarregar a página na mesma aba recupera seu time. A sala expira após 24 horas sem alterações. Os 40 minutos simulados levam cerca de 14 segundos na velocidade 1×. O relógio é compartilhado e os navegadores consultam o servidor com mais frequência durante o jogo ao vivo.

### Testar no computador

Rode o comando abaixo na raiz do repositório com Node.js 22 ou mais recente.

```sh
node game/server/local.mjs
```

Abra [localhost:3000](http://localhost:3000/#online). Crie uma sala numa janela e entre pelo código em outra janela anônima. Nesse servidor de teste, as salas ficam em memória até o servidor ser desligado.

### Rodar os testes de regressão

Na raiz, rode `node --test`. A suíte usa o Node.js 22 ou mais recente, sem dependências externas. Ela verifica a API HTTP, a prontidão, a troca de anfitrião, o cancelamento por votação e campeonatos completos com 2, 3 e 4 times.

### Publicar na Vercel

1. No projeto da Vercel, use `game` como **Root Directory** e **Other** como **Framework Preset**. Deixe o comando de build e o diretório de saída nos padrões do projeto estático.
2. Em **Settings → Environment Variables**, confira se a integração do Upstash adicionou `KV_REST_API_URL` e `KV_REST_API_TOKEN` ao ambiente **Preview**. A API também aceita o par `UPSTASH_REDIS_REST_URL` e `UPSTASH_REDIS_REST_TOKEN` para configuração manual. Use o token REST com permissão de escrita. [Integração do Upstash com a Vercel](https://upstash.com/docs/redis/howto/vercelintegration)
3. Faça um novo deploy de prévia. Abra **Jogar online**, crie uma sala e entre com outro time em uma janela anônima. A [Vercel Function](https://vercel.com/docs/functions/runtimes/node-js) em `game/api/room.mjs` usa o Redis para compartilhar a sala entre os aparelhos. Ao publicar no site principal, confira as mesmas variáveis no ambiente **Production**.

## Estrutura

```text
.
├── README.md
└── game/
    ├── index.html       # Entrada do jogo
    ├── app.js           # Interface, escalação e quadra ao vivo
    ├── game.js          # Regras do leilão e simulador de partidas
    ├── online.js        # Conexão do navegador com a sala
    ├── players.js       # Catálogo de atletas
    ├── styles.css       # Estilos e layout responsivo
    ├── api/             # Entrada da API no Vercel
    ├── server/          # Estado compartilhado e servidor de teste
    └── assets/          # Imagens, retratos, fontes e créditos
```

## Créditos

Os retratos dos atletas vieram da Wikimedia Commons e foram recortados e redimensionados para o jogo. Consulte a autoria, o arquivo original e a licença de cada foto. [Créditos das fotos](game/assets/ft_jogadores/creditos.html)
