# Provisão

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="apps/web/public/brand/provisao-forte-claro.svg" />
  <img src="apps/web/public/brand/provisao-forte.svg" alt="Logo da Provisão" width="260" />
</picture>

> Planejamento financeiro pessoal e controle profissional em um só lugar: saldo previsto, cartões, serviços por assinatura e configuração inicial com IA.

**🔗 [Acesse o app ao vivo](https://provisao.space)** · **[API em produção](https://fintrack-api-oyjx.onrender.com/health)**

![CI](https://github.com/dev-alef/fintrack/actions/workflows/ci.yml/badge.svg)
![CodeQL](https://github.com/dev-alef/fintrack/actions/workflows/codeql.yml/badge.svg)
![Segurança](https://github.com/dev-alef/fintrack/actions/workflows/seguranca.yml/badge.svg)

---

## 📸 Preview

![Dashboard atual da Provisão: resumo mensal, patrimônio atual e leitura das previsões](docs/dashboard.png)

As capturas usam **dados fictícios em ambiente local isolado**. Nenhum dado financeiro real foi publicado.

<details>
<summary>Previsões de saldo, cartões e empréstimos</summary>

![Leitura da IA com saldo previsto em dezembro e próximos meses](docs/previsoes.png)

</details>

<details>
<summary>Assistente de configuração inicial</summary>

![Introdução do assistente, temas e explicação de privacidade](docs/assistente.png)

</details>

<details>
<summary>Clientes e serviços por assinatura</summary>

![Controle profissional de clientes, assinaturas e despesas](docs/profissional.png)

</details>

## ✨ Funcionalidades

- 🔐 **Autenticação completa** — cadastro, login, **login com Google** (com vinculação de conta), verificação de e-mail e recuperação de senha
- 🔒 **2FA por TOTP** — QR code, aplicativo autenticador, códigos de backup com regeneração
- 🛡️ **Proteção contra roubo de sessão** — alerta por e-mail em acesso de dispositivo novo, tela de sessões ativas com opção de encerrar, sessão curta com renovação automática no uso
- 📊 **Dashboard financeiro** — receita estimada, saldo calculado automaticamente, patrimônio com Saldo Atual + valor atual da carteira + metas, resumo de empréstimos pendentes, quitação dos cartões e saldo previsto no mês final dentro de Leitura da IA, com aviso de planejamento incompleto (inclusive entre anos) e gráfico anual de entradas e saídas
- 🧭 **Assistente inicial** — introdução visual após confirmar o e-mail, perguntas adaptativas e configuração pessoal e profissional por respostas livres com Gemini ou campos guiados; rascunho retomável, revisão editável e confirmação antes de criar cadastros, sem substituir os existentes
- 💰 **Saldo até dezembro** — Saldo Atual aplicado uma vez + receitas estimadas − contas fixas − faturas de cada mês; tabela com saldo acumulado e recálculo automático ao alterar o saldo, sem somar investimentos ou metas
- 📆 **Próximos três meses** — previsão acumulada na Leitura da IA, com Saldo Atual aplicado uma vez, receitas, contas fixas e faturas; lacunas no planejamento são indicadas
- 💳 **Controle de cartões** — cartões personalizáveis com faturas mensais e totais anuais
- 📋 **Despesas fixas** — controle de contas com status pago/pendente por mês
- 💸 **Transações** — CRUD completo com filtros, paginação e categorias
- 🤝 **Empréstimos** — valores a pagar e a receber por pessoa, pagamentos parciais, histórico e vencimentos; controle separado do saldo e da projeção
- 💼 **Profissional** — clientes, serviços por assinatura mensal/trimestral/anual, vencimentos, recebimentos integrais manuais com estorno e despesas profissionais; resultado de caixa separado das finanças pessoais
- 💎 **Carteira de investimentos** — tipos personalizados, rentabilidade, distribuição e cores personalizadas
- 🎯 **Metas financeiras** — progresso automático com barra visual
- 🤖 **Insights com IA** — análise financeira personalizada via Google Gemini, persistente durante a navegação
- 🎨 **Quatro temas** — claro, escuro, rosa e um tema "tech" inspirado em terminal
- 🌿 **Identidade visual** — símbolo P transparente, logo Provisão e marca nos e-mails; animação curta nas entradas de quem já configurou a conta
- 💬 **Canal de suporte** — formulário dentro do app, enviado por e-mail
- 📱 **Design responsivo** — funciona em desktop e mobile

## 🔒 Segurança

Área de maior investimento do projeto:

- **Better Auth** — sessão server-side em cookie `httpOnly` + `Secure`, com revogação real (nada de refresh token que sobrevive ao logout)
- **Rate limiting em duas camadas** — por IP (resolvendo a cadeia real de proxies, imune a cabeçalho forjado) e **por conta** (bloqueia após falhas repetidas de login, independente de quantos IPs o atacante usar)
- **`helmet`** com política de cabeçalhos ajustada para API cross-origin
- **CodeQL, Dependabot, `npm audit` e gitleaks** rodando no CI a cada PR
- Alertas de segurança tratados como código: cada falso positivo é investigado e corrigido, não silenciado

## 🛠️ Stack

**Backend**
- Node.js + TypeScript + Express
- PostgreSQL, com queries SQL nativas + agregações
- **Drizzle Kit** — migrations versionadas, com lock e histórico
- **Better Auth** — sessões, OAuth com Google, 2FA, verificação de e-mail e recuperação de senha
- **Zod** — validação em transações, metas e empréstimos
- **Resend** — e-mail transacional (verificação, recuperação, alertas, suporte)
- **Sentry** — monitoramento de erro, com filtro de dado sensível antes do envio
- Google Gemini AI — análise financeira
- Redis provisionado para cache (middleware pronto, ainda não plugado nas rotas)

**Frontend**
- React 18 + TypeScript + Vite
- **Tailwind CSS v4 + shadcn/ui** (Radix primitives) — sistema de tokens de design, quatro temas
- React Query (sincronização com API)
- Zustand (estado global)
- Recharts (gráficos)
- React Router (navegação SPA)
- Sentry (erros do frontend)

**DevOps**
- Docker + Docker Compose (ambiente local)
- **Vitest + Supertest** — testes de integração contra Postgres real
- GitHub Actions — CI, CodeQL, gitleaks e `npm audit`, Dependabot semanal
- Render (deploy backend) · Neon (PostgreSQL serverless) · Vercel (deploy frontend, com proxy para cookies de primeira-parte)

## Como as previsões são calculadas

| Indicador | Cálculo |
|---|---|
| Sobra prevista no mês | No mês atual, Saldo Atual − contas e faturas em aberto. Nos meses futuros, saldo previsto anterior + receita estimada − contas e faturas em aberto |
| Saldo acumulado previsto | Sobra do mês selecionado + receitas estimadas dos meses seguintes − compromissos em aberto desses meses |
| Saldo previsto em dezembro | Acumulado até dezembro; investimentos e metas ficam fora |
| Patrimônio total atual | Saldo Atual + valor atual dos investimentos + valores guardados em metas |
| Saldo na quitação dos cartões | Saldo Atual menos contas fixas e faturas ainda não pagas, seguindo o contrato próprio dessa previsão |

O Saldo Atual representa o dinheiro disponível hoje, já considerando o que foi recebido e pago. A receita estimada do mês selecionado não é somada novamente: ela continua como referência do orçamento e entra nas previsões apenas nos meses seguintes. Valores marcados como pagos ficam fora das projeções de caixa, inclusive pagamentos antecipados. Transações novas atualizam o Saldo Atual do mês em curso ao salvar. Para movimentos sem transação registrada, atualize o saldo manualmente. Marcar como pago não movimenta o saldo. O app não consulta o saldo bancário. Na página Transações, a categoria é opcional. A data define o mês em “Para onde foi” e em “Entradas e saídas no ano” na opção “Registrado”. Os lançamentos anteriores à migração aparecem nos gráficos sem ajustes retroativos de saldo. Na tabela anual, “Resultado do orçamento” usa a receita menos as despesas integrais do mês e é diferente do “Saldo acumulado previsto”.

Cada fatura sem lançamento vale zero. Saldo Atual e receitas futuras ainda precisam ser informados; use `0` quando o valor for zero. Alterar o Saldo Atual recalcula as previsões seguintes sem sobrescrever os saldos registrados em outros meses. O caixa profissional permanece separado do pessoal; recebimentos são confirmados manualmente, e não há emissão automática de cobranças.

## Hospedagem e uso comercial

A arquitetura atual usa Vercel no frontend, Render na API e Neon no PostgreSQL. Na Vercel, o plano Hobby é destinado a uso pessoal e não comercial; uso comercial exige Pro ou Enterprise, conforme as [regras de uso da plataforma](https://vercel.com/docs/limits/fair-use-guidelines#commercial-usage). Migrar para Railway é uma alternativa, e não um requisito para comercializar. Confira os planos e limites vigentes antes de contratar.

## 🏗️ Arquitetura

```
fintrack/
├── apps/
│   ├── api/                     # Backend Node.js
│   │   └── src/
│   │       ├── auth.ts              # Configuração central do Better Auth
│   │       ├── ip-cliente.ts        # Resolução de IP real por trás de proxy
│   │       ├── limite-por-conta.ts  # Rate limiting por conta
│   │       ├── acesso-novo.ts       # Alerta de login em dispositivo novo
│   │       ├── emails/              # Templates de e-mail transacional
│   │       ├── controllers/         # Camada de requisição/resposta
│   │       ├── services/            # Lógica de negócio
│   │       ├── routes/              # Definição de endpoints
│   │       ├── middlewares/         # Auth, cache (pronto, ainda não plugado)
│   │       ├── db/                  # Cliente PostgreSQL + schema
│   │       ├── drizzle/             # Migrations versionadas
│   │       └── __tests__/           # Testes com Vitest + Supertest
│   └── web/                     # Frontend React
│       └── src/
│           ├── pages/         # Telas da aplicação
│           ├── components/    # Componentes reutilizáveis + shadcn/ui
│           ├── hooks/         # React Query hooks
│           ├── lib/           # Cliente do Better Auth
│           ├── services/      # Cliente HTTP (axios)
│           └── store/         # Estado global (Zustand)
├── .github/
│   ├── workflows/                # CI, CodeQL, Segurança
│   └── dependabot.yml
└── docker-compose.yml            # PostgreSQL + Redis + pgAdmin
```

## 🚀 Como rodar localmente

### Pré-requisitos
- Node.js 22.12+ (recomendado, compatível com as ferramentas atuais)
- Docker e Docker Compose

### Passo a passo

```bash
# 1. Clone o repositório
git clone https://github.com/dev-alef/fintrack.git
cd fintrack

# 2. Suba o banco e o Redis
docker compose up -d

# 3. Configure as variáveis de ambiente
cp apps/api/.env.example apps/api/.env
cp apps/web/.env.example apps/web/.env

# Gere o segredo do Better Auth e cole em apps/api/.env:
openssl rand -base64 32

# 4. Instale as dependências
npm install

# 5. Rode as migrations
cd apps/api
npm run migrate
cd ../..

# 6. Inicie o projeto (API + Web juntos)
npm run dev
```

- **API:** http://localhost:3001
- **Web:** http://localhost:5173
- **pgAdmin:** http://localhost:5050

Login com Google, e-mail transacional e IA são opcionais localmente — sem as credenciais correspondentes, cada recurso desliga sozinho com uma mensagem clara, sem quebrar o resto do app (e-mail cai no log do terminal, com o link clicável).

## Assistente de configuração inicial

Após cada login, a introdução animada dá as boas-vindas. Contas novas seguem para uma conversa com perguntas adaptativas; contas já configuradas veem somente a animação curta de boas-vindas e seguem automaticamente ao Dashboard. A confirmação de e-mail também passa pelas boas-vindas. Também é possível acessar pelo convite no Dashboard ou em Configurações → Assistente de configuração inicial. A introdução pode ser pulada, respeita movimento reduzido e a conversa permite salvar e continuar depois. Se uma tentativa de entrada demorar mais de 8 segundos, o login avisa que o servidor pode estar iniciando. Falhas de rede/servidor orientam aguardar cerca de 1 minuto e tentar novamente; erros de credenciais mantêm a mensagem própria. O modo guiado funciona sem IA. Respostas livres exigem `GEMINI_API_KEY` na API e consentimento explícito para enviar resposta e itens do rascunho ao Google Gemini; `ONBOARDING_AI_MODEL` pode substituir o padrão `gemini-2.5-flash`. Há limite de 30 interpretações por conta/hora e timeout de 20 segundos. Não armazenamos a conversa, apenas os itens estruturados; rascunhos inativos por 30 dias são reiniciados no próximo acesso. É possível descartá-los manualmente.

A migration `0008_onboarding` adiciona rascunhos e comprovantes de confirmação. A confirmação valida novamente os cadastros e grava tudo em uma transação; repetir o mesmo pedido não duplica registros. Mudanças concorrentes exigem nova revisão. Para coordenar com os cadastros já existentes, a confirmação usa breves locks de tabelas com timeout de 3 segundos; em caso de disputa, a operação pode precisar ser repetida. O caixa profissional continua separado, sem emissão de cobranças ou recebimentos automáticos.

A previsão do Dashboard mostra o mês selecionado e os seguintes até dezembro, com destaque para o saldo de dezembro. Ao consultar um mês futuro, o Dashboard parte do Saldo Atual do mês de calendário e carrega o resultado por todos os meses intermediários, inclusive na virada de ano. No mês base, desconta as contas fixas ativas e as faturas em aberto sem somar a receita estimada. Nos meses seguintes, acrescenta a receita estimada e desconta os compromissos ainda em aberto, levando o resultado ao seguinte. Saldos manuais futuros não são somados. A ausência do saldo inicial ou de receitas futuras bloqueia os resultados afetados. O mês base não exige receita estimada. A previsão depende do saldo atualizado manualmente e dos status de pagamento informados.

## 🧪 Testes

```bash
cd apps/api
npm test
```

A suíte de integração usa Vitest + Supertest contra PostgreSQL real em container. Cobre autenticação, login com Google, 2FA, e-mail, rate limiting, sessões, suporte, transações e planejamento anual. Em empréstimos, verifica pagamentos parciais, quitação, correção, isolamento entre contas, repetição de requisições e quitações simultâneas, sem alterar os outros dados financeiros. A previsão dos cartões verifica agregação entre anos e isolamento entre contas. O saldo no mês de quitação parte do Saldo Atual e desconta apenas contas fixas e faturas ainda não pagas; receitas futuras, investimentos, metas, empréstimos e transações avulsas não entram nessa conta. No Dashboard há uma única “Sobra prevista no mês”: Saldo Atual − contas fixas em aberto − faturas em aberto. O detalhamento mostra as três parcelas e destaca resultado negativo. “Saldo previsto em dezembro” parte dessa sobra e soma somente as receitas estimadas dos meses seguintes, descontando os compromissos em aberto até dezembro. Valores pagos, investimentos e metas ficam fora dessa projeção. A tabela anual mostra o saldo acumulado previsto de cada mês; alterar o Saldo Atual recalcula os seguintes e a previsão até dezembro. Saldo ou receitas futuras ausentes bloqueiam o acumulado. A prévia do Dashboard e a tabela refletem o rascunho até salvar. Testes cobrem lacunas no planejamento, zero explícito, saldo negativo e pendências anteriores. O cálculo do patrimônio enviado à IA tem teste isolado, sem chamadas ao provedor. O frontend testa a composição do patrimônio (carteira + metas + saldo), isolamento entre contas, falhas de carregamento, resumo de empréstimos e previsão de quitação dos cartões. Os demais fluxos de investimentos e metas ainda não têm suíte de integração dedicada.

O controle profissional tem testes de calendário (dias 29–31, trimestre e ano bissexto), encerramento, caixa por data de recebimento, snapshots históricos, isolamento por usuário, idempotência, recebimentos concorrentes e despesas sem efeito em transações ou no saldo pessoal.

### Controle profissional

A área **Profissional** permite cadastrar clientes e serviços recorrentes. O primeiro vencimento define o dia âncora; meses mais curtos usam o último dia, sem alterar o dia dos meses seguintes. Valor, cliente, início e frequência ficam definidos na criação: para reajustar o contrato, encerre a assinatura anterior e cadastre outra. O último dia de vigência é inclusive; uma data anterior ao primeiro vencimento cancela o serviço antes do início.

A assinatura é previsão. Só a confirmação manual de recebimento integral entra na receita recebida, pela data em que o dinheiro entrou. Estornos preservam o registro e reabrem a pendência, sem devolver dinheiro automaticamente. O resultado profissional é **recebido no mês − despesas profissionais realizadas no mês**. A receita recorrente mensal equivalente divide contratos trimestrais por 3 e anuais por 12 e é uma medida contratual, não dinheiro recebido.

Recebimentos e despesas profissionais não alteram Transações nem o Saldo Atual pessoal. Não há emissão de cobranças, Pix, boleto ou integração com provedor de pagamentos nesta etapa.

Na raiz, rode `npm test --workspace=apps/web` para os testes do frontend; eles não precisam de banco.

O assistente tem testes de confirmação atômica, rollback real, repetição concorrente, isolamento, revisão obsoleta, reutilização de cadastros e saldo restante de empréstimos. A extração por IA é testada com provedor substituído, incluindo consentimento, falha e limite de uso; esses testes não comprovam a disponibilidade do Gemini em produção. A projeção de três meses cobre mudança de ano, negativos, zero e dados ausentes.

## 📡 Principais endpoints

| Método | Rota | Descrição |
|--------|------|-----------|
| POST | `/api/auth/sign-up/email` | Criar conta |
| POST | `/api/auth/sign-in/email` | Login (sessão em cookie `httpOnly`) |
| POST | `/api/auth/sign-in/social` | Login com Google (`{ provider: "google" }`) |
| POST | `/api/auth/two-factor/enable` | Ativar 2FA |
| GET | `/api/auth/list-sessions` | Sessões ativas |
| GET | `/transactions` | Listar com filtros e paginação |
| GET | `/transactions/summary` | Resumo com agregações SQL |
| GET | `/finance/cards` | Cartões de crédito |
| GET | `/finance/cards/annual?year=2026` | Faturas de cada cartão no ano |
| GET | `/finance/annual?year=2026` | Receitas e totais mensais do planejamento |
| POST | `/finance/config` | Saldo Atual e receita estimada do mês |
| POST | `/finance/planejamento` | Salvar receitas e faturas de vários meses |
| GET | `/finance/cards/payoff` | Última fatura aberta e evolução mensal dos cartões |
| GET | `/finance/cards/payoff/projection?month=10&year=2026` | Saldo previsto na quitação |
| GET | `/finance/forecast/three-months?month=10&year=2026` | Saldo acumulado dos próximos três meses |
| GET | `/finance/payments` | Contas fixas com status |
| GET | `/investments/portfolio` | Resumo da carteira |
| GET | `/goals` | Metas financeiras |
| GET / POST | `/loans` | Listar ou cadastrar empréstimos |
| PUT / DELETE | `/loans/:id` | Editar ou excluir um empréstimo |
| POST | `/loans/:id/payments` | Registrar pagamento parcial ou quitação |
| DELETE | `/loans/:id/payments/:paymentId` | Remover um pagamento lançado por engano |
| GET | `/business?year=2026&month=10` | Clientes, assinaturas, vencimentos, histórico e resumo profissional |
| POST / PUT / DELETE | `/business/clients[/:id]` | Cadastrar, editar ou arquivar cliente |
| POST / PUT | `/business/subscriptions[/:id]` | Cadastrar assinatura ou editar serviço/observações |
| POST | `/business/subscriptions/:id/end` | Definir último dia de vigência |
| POST | `/business/subscriptions/:id/receipts` | Confirmar recebimento integral com UUID de repetição |
| DELETE | `/business/subscriptions/:id/receipts/:receiptId` | Estornar recebimento mantendo histórico |
| POST / PUT / DELETE | `/business/expenses[/:id]` | Registrar, corrigir ou excluir despesa profissional |
| GET / PUT | `/onboarding` | Consultar ou salvar rascunho do assistente |
| POST | `/onboarding/answer` | Interpretar resposta com consentimento para Gemini |
| POST | `/onboarding/preview` | Revisar os cadastros propostos |
| POST | `/onboarding/commit` | Confirmar gravação atômica e idempotente |
| GET | `/insights` | Análise financeira com IA |
| POST | `/suporte` | Enviar mensagem de suporte |

## 👨‍💻 Autor

**Alerson** — Fullstack Developer

- LinkedIn: [Alerson Ferreira](https://www.linkedin.com/in/alersonferreira/)
- GitHub: [@dev-alef](https://github.com/dev-alef)
- Genesis Code — Desenvolvimento de sistemas web

---

⭐ Se este projeto te ajudou de alguma forma, considere deixar uma estrela!
