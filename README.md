
# Gabriel Dashboard Frontend

Frontend em Next.js com App Router e autenticação por email e senha com Supabase.

## Stack

- Next.js 16 com App Router
- React 19
- Tailwind CSS 4
- Supabase Auth com `@supabase/ssr`

## Setup

1. Copie `.env.example` para `.env.local`.
2. Preencha as variáveis do projeto:

```bash
NEXT_PUBLIC_SUPABASE_URL=https://your-project-id.supabase.co
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=sb_publishable_xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx
NEXT_PUBLIC_SESSION_IDLE_TIMEOUT_MINUTES=120
```

3. Instale as dependências:

```bash
npm install
```

4. Rode em desenvolvimento:

```bash
npm run dev
```

## Padrão de autenticação aplicado

- Login com `signInWithPassword()`.
- Refresh de sessão por cookie com `@supabase/ssr`.
- Validação de rota protegida no servidor com `getClaims()`.
- Redirecionamento automático entre `/auth/login` e `/dashboard`.
- Logout manual em `/dashboard`.
- Logout automático após 120 minutos sem interação do usuário.

## Configuração necessária no Supabase

Para o comportamento de sessão seguir a documentação e o padrão de mercado, ajuste também no painel do Supabase:

1. `Auth > Sessions > Inactivity timeout`: `2 hours`.
2. `JWT expiry`: mantenha o valor padrão de `1 hour`.

Notas importantes da documentação do Supabase:

- O timeout de inatividade do Supabase é avaliado quando a sessão é renovada via refresh token.
- Na prática, a expiração percebida pode ser `inactivity timeout + JWT expiry`.
- Esse controle de sessão no painel está disponível em planos `Pro` ou superiores.

Por isso o app também aplica um timeout local por inatividade no frontend. Essa camada complementar é a forma mais previsível de exigir novo login após exatamente 120 minutos sem uso.

## Validação

Valide com:

```bash
npm run build
```

## Agendamento do producer e do worker

Para manter a coleta do Facebook e o processamento da fila sincronizados no Supabase, use `pg_cron` + `pg_net` e guarde o segredo de invocação no Vault.

1. Configure um segredo dedicado na Edge Function. Exemplo:

```bash
supabase secrets set SUPABASE_SECRET_KEY="um-segredo-interno-forte"
```

Deploy das duas functions com JWT verification desativada, porque elas validam o segredo interno no proprio codigo:

```bash
supabase functions deploy facebook-traffic-raw --no-verify-jwt
supabase functions deploy facebook-traffic-cost-worker --no-verify-jwt
```

Tambem configure as contas da Meta na function producer:

```bash
supabase secrets set META_AD_ACCOUNTS='[
  {"accountId":"act_111111111","accessToken":"EAAB...","name":"Conta 1"},
  {"accountId":"act_222222222","accessToken":"EAAB...","name":"Conta 2"}
]'
```

2. Salve no Vault a URL do projeto e um segredo de invocação compartilhado pelas duas Edge Functions:

```sql
select vault.create_secret('https://your-project-id.supabase.co', 'project_url');
select vault.create_secret('um-segredo-interno-forte', 'facebook_functions_invoker_secret');
```

3. Execute estes SQLs, nesta ordem, para criar as RPCs da fila e as tabelas auxiliares do worker:

- [supabase/sql/enqueue-pgmq-message.sql](c:/projects/gabriel-dashboard/supabase/sql/enqueue-pgmq-message.sql)
- [supabase/sql/facebook-traffic-worker.sql](c:/projects/gabriel-dashboard/supabase/sql/facebook-traffic-worker.sql)

4. Execute [supabase/sql/schedule-facebook-traffic-cost-worker.sql](c:/projects/gabriel-dashboard/supabase/sql/schedule-facebook-traffic-cost-worker.sql). Esse script:

- habilita `pg_cron`, `pg_net` e `pgmq`
- usa o schema `vault` já disponível no projeto e valida a existência de `vault.decrypted_secrets`
- cria `public.invoke_facebook_traffic_raw()` e `public.invoke_facebook_traffic_cost_worker()`
- recria os jobs `facebook-traffic-raw-every-5-minutes` e `facebook-traffic-cost-worker-every-5-minutes`
- agenda o producer em `*/5 * * * *`
- agenda o worker em `2-59/5 * * * *`

5. Verifique se o job ficou ativo:

```sql
select jobid, jobname, schedule, active
from cron.job
where jobname in (
	'facebook-traffic-raw-every-5-minutes',
	'facebook-traffic-cost-worker-every-5-minutes'
)
order by jobname;
```

6. Inspecione as chamadas HTTP feitas pelo banco:

```sql
select id, status_code, error_msg, content, created
from net._http_response
order by created desc
limit 20;
```

Se quiser executar manualmente antes do cron entrar em ação:

```sql
select public.invoke_facebook_traffic_raw();
select public.invoke_facebook_traffic_cost_worker();
```

O worker mantem um unico custo de trafego por BM e por dia. O `origin` fica no formato `facebook:<nome-da-BM>:<YYYY-MM-DD>` e cada mensagem nova de `today` atualiza o `amount` acumulado desse mesmo registro.

Se existirem custos antigos criados por mensagem, com `origin` contendo `:msg:`, remova-os depois de validar que o novo worker ja criou os registros diarios:

```sql
delete from public.operation_costs
where category = 'traffic'
  and origin like 'facebook:%:msg:%';
```
