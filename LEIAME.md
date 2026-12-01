# Dungeon Infinito Co-op (v0.4.1)

RPG cooperativo para 2 jogadores: **Suporte** e **Ataque**. Vida, nível, XP e ouro são da dupla.

## Jogar no celular, pela internet, com um amigo
O jogo precisa de um servidor ligado. Um caminho sem pagar é o plano Free do Render (faça num computador, só uma vez):

1. Extraia o .zip.
2. Crie uma conta em https://github.com, clique em "New repository", dê um nome e crie.
3. No repositório, use "uploading an existing file" e arraste o CONTEÚDO da pasta `rpg` (inclusive a pasta `public`). `server.js` deve ficar na raiz. Clique em "Commit changes".
4. Crie uma conta em https://render.com e autorize o acesso ao GitHub.
5. Clique em "+ New" > "Web Service" e escolha o repositório.
6. Preencha: Language `Node`; Build Command `npm install`; Start Command `npm start`; plano `Free`.
7. Clique em "Deploy" e espere o status "Live". O endereço termina em `.onrender.com`.
8. No celular, abra o endereço, escolha o modo, toque em "Criar sala" e depois em "Copiar convite". Mande o link ao amigo.

Atenção: no plano Free o serviço dorme depois de 15 minutos sem acessos. O primeiro acesso demora um pouco e as salas abertas se perdem.

## Jogar em casa, no mesmo Wi-Fi
1. Instale o Node.js (versão LTS) em https://nodejs.org
2. No terminal, dentro da pasta `rpg`: `node server.js`
3. No computador abra http://localhost:3000. No celular use o endereço "No celular" mostrado no terminal (libere o Node no firewall se não abrir).

Para atualizar uma versão antiga, feche o servidor antes (no Render, envie os arquivos novos ao mesmo repositório).

## Regras
O tutorial completo está dentro do jogo (botão ☰ ou "Tutorial" na entrada). O diário fica no botão 📜.

- São sempre 2 jogadores. Quem cria a sala escolhe o modo: **História** ou **Infinito**.
- História: Monstro das Almas no andar 100 e Rei Demônio no 150. Os dois não têm livrinho e usam itens.
- A subida é automática (botão ⏸ pausa). Lojinha nos andares 5, 15, 25...; Boss e loja grande nos andares 10, 20, 30...
- Arraste as cartas até os slots. Toque no círculo para escolher o efeito.
- Arrastar para o slot do parceiro faz um pedido, que ele aceita ou recusa.
- Contra Boss, cada preparação tem 1 minuto.
- Bag única da dupla, com 16 lugares. Uma Fumaça por turno.
- Na loja dá para vender cartas (mínimo de 2 por jogador).

## Ajustar o balanceamento
No começo de `game.js`: força das cartas (`CARDS`), classes, combos, inimigos, vida inicial (`START_HP`),
crescimento dos inimigos por andar (`GROWTH` no Infinito, `STORY_GROWTH` na História), chefes finais (`SOUL`, `KING`) e preços da loja (`PRICE`).

## Limites desta versão
- As salas ficam na memória: se o servidor reiniciar, as partidas se perdem.
- Quem fecha a aba perde o lugar na sala (recarregar a página mantém).
- Sem contas nem recorde permanente.
- A História não tem ponto de salvamento: se a dupla cair ou a sala se perder, recomeça do andar 0.

## Arquivos
`game.js` regras e números · `server.js` rede · `public/index.html` tela, pixel art, animações e sons · `game.test.js` testes (`node --test`)
