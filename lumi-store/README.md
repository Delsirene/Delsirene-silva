# ✿ Lumi Store

Loja feminina de **produtos digitais** (arquivos ZIP ou PDF): packs de prompts, roteiros, planners, guias.
Site e "app" de iPhone (instalado pela tela de início), com pagamento por **Pix, cartão e boleto** via Mercado Pago.

## O que tem

**Para as clientes**
- Vitrine com destaques, categorias e busca, e página de cada produto com preço, promoção e "o que vem no pack".
- Carrinho com **cupom de desconto**.
- Conta da cliente: **Minhas compras** (baixar quando quiser, com as atualizações), Pedidos e Meus dados.
- **Download protegido:** só baixa quem pagou, por um link que expira em 10 minutos, com limite de downloads por produto.
- Página de ajuda (prazo de 7 dias do Código de Defesa do Consumidor, como baixar no iPhone etc.).

**Para você (Painel ✨)**
- Resumo: vendas de hoje, do mês e no total, gráfico de 30 dias, mais vendidos e checklist do que falta.
- Produtos: nome, preços, promoção, categoria, versão, descrição, capa e **envio do ZIP/PDF** (com barra de progresso), publicar ou tirar da loja.
- Pedidos: filtrar, marcar como pago (Pix recebido por fora), cancelar, registrar reembolso.
- Clientes: quem comprou, quantas vezes e quanto.
- Cupons: % ou R$, validade e limite de usos.
- Ajustes: nome da loja, textos, Instagram, WhatsApp, e-mail, limite de downloads e **conexão com o Mercado Pago**.

**Segurança**
- Senhas guardadas com scrypt (nunca em texto), sessão em cookie protegido, bloqueio após várias tentativas de login.
- O pagamento só é confirmado **consultando o próprio Mercado Pago**, nunca confiando em um aviso recebido.
- Arquivos à venda ficam fora da parte pública do site.

## Testar no computador

Precisa do **Node.js 22.13 ou mais novo** (https://nodejs.org).

```bash
cd lumi-store
npm install
cp .env.example .env     # coloque o SEU e-mail em ADMIN_EMAIL
npm start
```

Abra http://localhost:3400 → **Criar conta** com o mesmo e-mail do `ADMIN_EMAIL`. Essa conta vira a administradora e aparece o **Painel ✨**.

Sem o Mercado Pago conectado, a loja fica em **modo teste**: dá para fazer uma compra inteira e um botão simula o pagamento.

Os 4 produtos que aparecem no começo são **exemplos em rascunho**: só você vê. Edite, envie o arquivo e publique, ou apague.

## Publicar na internet (Render)

1. Entre em https://render.com com **Sign in with GitHub** e libere o repositório `delsirene-silva`.
2. **New → Web Service** → escolha o repositório e o branch onde está a loja.
3. Preencha:
   - **Root Directory:** `lumi-store`
   - **Build Command:** `npm ci`
   - **Start Command:** `npm start`
   - **Plano:** Starter (o gratuito apaga os arquivos)
4. Em **Advanced → Add Disk**: nome `dados`, caminho `/var/data`, 5 GB.
5. Em **Environment**, adicione:
   - `NODE_VERSION` = `22`
   - `NODE_ENV` = `production`
   - `DATA_DIR` = `/var/data`
   - `ADMIN_EMAIL` = o seu e-mail
6. **Create Web Service**. Quando terminar, abra o endereço e crie a sua conta com o e-mail do `ADMIN_EMAIL`.
7. (Opcional) Em **Settings → Custom Domains**, coloque o seu domínio, por exemplo `www.sualoja.com.br`, e defina `PUBLIC_URL` com ele.

**Custo aproximado:** Render Starter ~US$ 7/mês + disco ~US$ 0,25/GB. O Mercado Pago cobra uma taxa por venda (veja a tabela atual no site deles).

## Conectar o Mercado Pago (vender de verdade)

1. Entre em https://www.mercadopago.com.br/developers com a sua conta do Mercado Pago.
2. **Suas integrações → Criar aplicação** → escolha **Checkout Pro**.
3. Em **Credenciais de produção**, copie o **Access Token** (começa com `APP_USR-`).
4. Na loja: **Painel → Ajustes → Mercado Pago** → cole e salve.

Para testar antes, use as **credenciais de teste** (começam com `TEST-`) e os cartões de teste do Mercado Pago.

## No iPhone

No Safari, abra a loja → **Compartilhar → Adicionar à Tela de Início**. Ela vira um ícone e abre em tela cheia, como um app.
Publicar na App Store também é possível, mas a Apple exige que produtos digitais vendidos dentro de apps usem o pagamento dela (15% a 30% de taxa). Pelo site, você usa o Mercado Pago.

## Lembretes para vender certinho

- Venda só materiais **seus** ou que você tem direito de revender.
- Como MEI, emita nota fiscal de serviço quando a cliente pedir (ou conforme a regra da sua cidade).
- Pelo CDC, compras online podem ser canceladas em até 7 dias: deixe o contato visível (Ajustes → WhatsApp/e-mail).
- Faça cópia de segurança da pasta de dados (`DATA_DIR`) de vez em quando.

## Testes

```bash
npm test
```
