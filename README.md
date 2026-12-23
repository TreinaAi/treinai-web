# TreinAi

Aplicativo web de acompanhamento de treino de hipertrofia (migração em Angular de um app original em HTML/CSS/JS puro). Permite registrar sessões de treino com séries, cronômetro de descanso, acompanhar o histórico, medir a evolução corporal e consultar um guia de uso. Tudo é salvo primeiro no dispositivo (`localStorage`); quando a [TreinAi API](https://github.com/TreinaAi/treinaai-api) está configurada, o histórico também é sincronizado com a conta.

Gerado com [Angular CLI](https://github.com/angular/angular-cli) versão 22.3.0.

## Funcionalidades

### 🏋️ Treino
- O programa padrão segue A1 → B1 → C1 → A2 → B2 → C2 → A1. A última sessão salva do programa define o próximo treino; dias sem treino e descartes não avançam a ordem. O seletor permite voltar ao A/B original sem apagar o histórico.
- Card com o **último treino realizado** (nome e data).
- As sugestões de carga e repetições usam a última execução da mesma variante. Trocas valem apenas para as séries restantes; uma série feita na barra continua registrada na barra. A prancha usa segundos.
- Cada exercício é expansível/colapsável e mostra grupo muscular, séries×repetições, descanso sugerido, RIR, campos de RIR final/descanso usado/observações e uma dica de execução.
- Ao marcar uma série como concluída, inicia automaticamente um **cronômetro de descanso**, com pausa, reinício, ajustes e encerramento antecipado. O cronômetro não bloqueia o treino.
- Toasts de confirmação para ações como iniciar/finalizar treino.
- Sugestões não confirmadas não viram séries realizadas. A progressão dupla é orientativa e nunca altera a carga.

### 📋 Histórico
- Lista de sessões registradas, mais recente primeiro, expansível para ver detalhes de cada exercício (séries, RIR, descanso, observações).
- Cálculo automático do **volume total** (kg × reps) de cada sessão.
- Filtros por treino, grupo muscular e exercício executado. O histórico de carga não mistura variantes.
- Exclusão de sessões e exportação de todo o histórico (+ medições) em **CSV**.

### 📈 Evolução
- Formulário para registrar peso, cintura, peito, braço, coxa, sono e observações.
- Card de **resumo** com a variação de peso/cintura/braço desde a primeira medição (setas para cima/baixo conforme o sentido desejado — cintura menor é "bom", peso/braço maiores são "bom").
- Gráfico de peso e medidas com filtro de período e resumo de frequência semanal.
- Histórico de medições com exclusão individual.

### 📖 Guia
- Conteúdo explicativo completo (como usar, frequência, prioridade, descanso, aquecimento, intensidade, progressão, exemplos, segurança) e tabela de parâmetros de referência.
- Seção "Conta e sincronização" (somente com a API configurada): login, criação de conta com código de convite, geração de convites (conta admin), status, sincronização manual e registros recusados pela API.
- Seção "Seus dados": exportar CSV ou apagar todos os dados salvos no dispositivo.

## Arquitetura

```
src/app/
├── core/
│   ├── models/app.models.ts        # Tipos compartilhados (WorkoutTemplate, Session, Measurement...)
│   ├── data/
│   │   ├── abc-program.ts              # Catálogo ABC e variantes
│   │   ├── workout-templates.mock.ts   # Catálogo A/B original
│   │   └── local-workout-state.ts      # Leitura compatível com o formato anterior
│   ├── services/
│   │   ├── treino-data.service.ts      # Sessões, rascunho em andamento e medições do usuário (localStorage)
│   │   ├── workout-catalog.service.ts  # Catálogo de treinos (templates) + estados de loading/erro
│   │   ├── workout-templates.source.ts        # Porta (classe abstrata) de acesso ao catálogo
│   │   ├── mock-workout-templates.source.ts   # Implementação mock da porta acima
│   │   ├── toast.service.ts            # Notificações temporárias no rodapé
│   │   └── rest-timer.service.ts       # Cronômetro de descanso (beep + vibração)
│   ├── sync/
│   │   ├── api-config.ts               # URL da API definida no build (vazia = sincronização desligada)
│   │   ├── api.models.ts               # Contrato /api/v1
│   │   ├── api-mapping.ts              # Conversão local ↔ API e UUIDs
│   │   └── sync.service.ts             # Login, fila de envio, exclusões e download
│   └── utils/format.util.ts        # parseNumber, todayISO, formatTime
├── features/
│   ├── workout/      # Tela de Treino (escolha de treino + sessão em andamento)
│   ├── history/      # Tela de Histórico
│   ├── evolution/     # Tela de Evolução
│   └── guide/         # Tela de Guia
├── layouts/
│   └── main-layout/   # Topbar (subtítulo dinâmico por aba) + tabbar de navegação
├── shared/
│   ├── toast/              # <app-toast>, exibido globalmente
│   └── rest-timer-bar/     # <app-rest-timer-bar>, exibido globalmente
└── app.routes.ts      # Rotas com lazy-loading (loadComponent) por feature
```

### Fluxo de dados

- **`WorkoutCatalogService`** é responsável por *quais treinos existem* (o catálogo). Ele não sabe nada sobre sessões do usuário — só expõe `templates`, `loading` e `error` como signals somente-leitura, carregados via `WorkoutTemplatesSource.fetchTemplates()`.
- **`TreinoDataService`** é responsável pelo *progresso do usuário*: sessões concluídas, medições de evolução e o rascunho (`draft`) da sessão em andamento. Ele injeta `WorkoutCatalogService` para resolver nomes/exercícios do treino ativo, mas não conhece a origem dos dados do catálogo.
- Ambos os serviços usam **Angular signals** (`signal`, `computed`, `effect`) como única fonte de verdade; os componentes (standalone, com `inject()`) apenas leem e chamam métodos — não há `NgModule` nem RxJS para estado, só para o roteador (`toSignal` no layout).
- Sessões, medições, rascunho e programa ativo são persistidos na chave original `treinai_app_v1`, com versão 2 no conteúdo. Os registros antigos continuam legíveis; dados que não podem ser lidos não são sobrescritos.

### Catálogo de treinos pronto para uma API futura

Os catálogos ABC e A/B são locais; a API sincroniza apenas sessões e medições. A leitura do catálogo usa um padrão de porta/adaptador:

```
WorkoutCatalogService
        │  injeta
        ▼
WorkoutTemplatesSource (classe abstrata = porta/token de DI)
        ▲  implementada por
        │
MockWorkoutTemplatesSource (dados locais, com latência simulada)
```

Para integrar uma API real, basta:
1. Criar uma nova implementação (ex.: `HttpWorkoutTemplatesSource`) que implemente `WorkoutTemplatesSource` usando `HttpClient`.
2. Trocar o provider em `app.config.ts`:
   ```ts
   { provide: WorkoutTemplatesSource, useClass: HttpWorkoutTemplatesSource }
   ```

Os IDs do A/B original são preservados. No ABC, o exercício tem um ID estável, independente da sua posição no treino. Sessões novas guardam nomes e prescrição usada; mudar o catálogo não renomeia o histórico.

### Decisões técnicas

- **Angular 22**, componentes `standalone: true`, sem `NgModule`.
- **Signals** para todo o estado da aplicação (`signal`/`computed`/`effect`), em vez de `BehaviorSubject`/RxJS.
- **`@Service()`** é usado como decorator de injeção de dependência (equivalente a `@Injectable({ providedIn: 'root' })` nesta versão do Angular).
- **Lazy loading** por rota via `loadComponent` em `app.routes.ts`.
- Persistência em **`localStorage`** para os dados do usuário, com sincronização opcional pela API (ver abaixo).
- A build de produção usa o service worker do Angular para pré-carregar as abas. Após a primeira visita online e a instalação do cache, o app pode ser reaberto offline na mesma origem e navegador. `ng serve` não ativa esse cache por padrão.

## Sincronização com a TreinAi API

A sincronização fica **desligada** enquanto a URL da API não é definida no build. Sem ela, o app funciona exatamente como antes.

### Como funciona

- Contas novas são criadas só com convite: a conta admin gera o código em "Convidar alguém" e a pessoa usa "Criar conta". Cada código vale para uma conta e expira (padrão de 7 dias na API).
- O aparelho continua sendo a fonte dos registros: treinos e medições são salvos localmente e enviados quando há login e conexão. É possível treinar offline.
- Ao entrar (aba Guia → Conta e sincronização), o app envia os registros deste aparelho e baixa os da conta que ainda não estão aqui. Depois, novos registros são enviados automaticamente; falhas de rede são tentadas de novo a cada minuto enquanto houver login.
- Registros novos recebem um UUID aleatório. Registros antigos recebem um UUID v5 derivado da conta e do id local, como descrito no README da API.
- O conteúdo de cada registro é congelado na primeira tentativa de envio; reenvios usam exatamente o mesmo corpo, então a API responde `200` em vez de `409`.
- Valores que a API não aceita como número (ex.: carga "barra", RIR "2-3", descanso sem unidade) não são descartados: o campo vai como `null` e o texto original vai nas observações do exercício ou da medição.
- `409` (conflito) e `400` (recusado) ficam listados na seção da conta, e o registro continua só no aparelho. Excluir no aparelho um registro já enviado também exclui na API.
- O token fica **somente em memória**, como orienta a API: é preciso entrar de novo após recarregar a página. Um `401` encerra a sessão.
- O aparelho fica vinculado à primeira conta usada; outra conta não envia nem baixa nada.

### Limitações

- O download só adiciona registros: exclusões feitas em outro aparelho não removem a cópia local.
- Registros baixados não trazem a confirmação de "técnica controlada", então não disparam a sugestão de aumento de carga.
- "Apagar tudo" limpa apenas o aparelho; os registros já enviados voltam na próxima sincronização.

### Ativar no GitHub Pages

1. Na API (Render), inclua `https://treinaai.github.io` em `APP_CORS_ALLOWED_ORIGINS`.
2. No GitHub, em *Settings → Secrets and variables → Actions → Variables*, crie a variável de repositório `TREINAI_API_URL` com a URL HTTPS da API, sem barra final (ex.: `https://treinai-api.onrender.com`).
3. Rode o workflow *Deploy Angular to GitHub Pages* (ou faça um push na `main`).

Apenas HTTPS é aceito (HTTP só em `localhost`). Para gerar uma build manualmente: `npx ng build --define 'TREINAI_API_URL="https://sua-api"'`.

### Desenvolvimento local

`npm start` usa `http://localhost:8080`, que corresponde ao `docker compose` da API e ao CORS padrão dela (`http://localhost:4200`).

## Como rodar localmente

### Pré-requisitos
- Node.js compatível com o Angular CLI 22 (`^22.22.3 || ^24.15.0 || >=26.0.0`)
- npm

### Instalar dependências
```bash
npm install
```

### Servidor de desenvolvimento
```bash
npm start
```
Abre em `http://localhost:4200/` com reload automático a cada alteração nos arquivos.

### Build de produção
```bash
npm run build
```
Gera os artefatos otimizados em `dist/treinai-web`.

### Testes unitários
```bash
npm test
```
Executa os testes com [Vitest](https://vitest.dev/).

### Validação manual do ABC

1. Na aba Treino, inicie A1, conclua uma série, troque para a alternativa e conclua outra. Finalize: B1 deve aparecer como próximo.
2. No Histórico, abra a sessão e confirme que os dois exercícios realizados aparecem separados. Descarte uma sessão de B1 e confirme que B1 continua sugerido.
3. Selecione A/B original e depois ABC novamente. Confirme que o histórico continua disponível.
4. Sirva a build de produção por HTTPS ou `localhost`, abra o app online e aguarde o service worker instalar. Em modo offline, recarregue e navegue nas quatro abas; salve uma sessão e recarregue novamente.

