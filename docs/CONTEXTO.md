# Contexto do projeto

- **Produto:** app de controle de entregas e ganhos, com confirmação de pedidos por links oficiais do 99Food e iFood.
- **Stack:** React 19 + TypeScript, TanStack Start/Router e Vite; Tailwind CSS v4, shadcn/ui (Radix) e Lucide.
- **Execução:** `bun run dev` inicia Vite; `bun run build` gera build de produção; `bun run preview` serve o build. Testes com `bun run test`; lint com `bun run lint`.
- **Configuração:** `vite.config.ts` usa a configuração integrada da Lovable e `vite-plugin-pwa`; `src/start.ts` configura middleware de erro e CSRF; `src/server.ts` trata o entry SSR.

## Estrutura principal

- `src/routes/`: rotas TanStack Start baseadas em arquivos.
- `src/components/`: componentes compartilhados da aplicação; `src/components/ui/`: componentes shadcn/ui.
- `src/lib/`: lógica de negócio e persistência local (entregas, trabalho, offline e captura de erros).
- `src/hooks/`: hooks React reutilizáveis.
- `src/styles.css`: Tailwind v4, tokens do tema e estilos globais.
- `src/test/`: testes Vitest.
- `public/`: manifesto e ícones estáticos.
- `docs/DB_SCHEMA.json`: não localizado na leitura; não há resumo de schema de banco remoto.

## Rotas

- `/` — `src/routes/index.tsx`: tela principal com confirmação oficial, resumo e contadores do dia, cadastro de entrega/diária, resumo semanal, fechamento do dia, histórico e exportação de backup.
- `src/routes/__root.tsx`: shell HTML, metadados, CSS, providers, `Outlet`, tratamento de erro e inicialização offline.
- Não foram identificadas outras páginas de rota no projeto.

## Componentes importantes

- `src/components/PlatformHistory.tsx`: histórico expansível compartilhado por plataforma, agrupado por data, com opção de excluir registro.
- `src/components/ui/button.tsx`: botão shadcn com variantes e suporte `asChild`.
- Diálogos, formulários e layout da página principal estão implementados diretamente em `src/routes/index.tsx`; não há header/layout de página separado.
- `src/lib/utils.ts`: utilitários compartilhados como composição de classes (consultar antes de duplicar utilidades).

## Estilos e tema

- Tailwind v4 é configurado em `src/styles.css` (não há `tailwind.config` como fonte do tema).
- Tokens semânticos shadcn ficam em `:root`/`.dark` e são mapeados em `@theme inline`; cores devem usar formato oklch.
- Cores específicas das plataformas e estilos reutilizáveis (`delivery-btn`, `delivery-counter`) também estão em `src/styles.css`.
- A aplicação usa tema escuro como padrão. Prefira utilitários semânticos (`bg-background`, `text-foreground`, `border-border`) e preserve variantes existentes.

## Dados e persistência

- Não há integração de banco remoto/Supabase evidenciada. Os dados são mantidos no IndexedDB local do aparelho, banco `confirmacao-entregas`, definido em `src/lib/deliveries.ts`.
- Stores IndexedDB: `deliveries` (entregas), `allowances` (diárias por data), `work` (configurações e turno ativo) e `shifts` (fechamentos imutáveis). Isso não representa tabelas SQL.
- Valores monetários são inteiros em centavos; horários são epoch em milissegundos. Entregas e fechamentos têm retenção de dez dias; histórico e totais usam datas locais.
- `src/lib/deliveries.ts` trata CRUD, totais, agrupamento, diárias, resumo semanal e exportação JSON. `src/lib/work.ts` trata configuração/turnos e snapshots; diárias são alocadas uma vez entre fechamentos.
- `src/lib/offline.ts` registra o service worker apenas em contexto publicado elegível; previews e desenvolvimento permanecem sem worker.

## Convenções para futuras edições

- Criar páginas apenas em `src/routes/` e seguir roteamento por arquivos. Não editar `src/routeTree.gen.ts` (gerado) nem remover o `<Outlet />` do root.
- Respeitar SSR/hidratação: acessar `window`, `document`, `localStorage` e APIs do navegador apenas em handlers ou `useEffect`, nunca no escopo do módulo ou durante renderização.
- Manter IndexedDB local; não introduzir dependência de schema remoto. Não alterar a estrutura das stores sem preservar dados existentes e convenções de migração.
- Manter centavos inteiros e timestamps em milissegundos; retenção em transação, datas de calendário local e regras de turno/diárias existentes.
- Para histórico, reutilizar `PlatformHistory` e uma única fonte filtrada; estender categorias via campo `platform` e fluxos compartilhados, preservando registros antigos.
- Usar componentes UI existentes e tokens de `src/styles.css`; adicionar cores semânticas nos tokens e registrar o mapeamento Tailwind. Não criar `tailwind.config`.
- Não editar arquivos gerados ou lockfiles; não adicionar plugins Vite duplicados à configuração Lovable.
