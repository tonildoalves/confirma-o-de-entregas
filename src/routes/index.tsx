import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Confirmação de Entregas" },
      { name: "description", content: "Atalhos rápidos para as páginas oficiais de confirmação de entrega do 99Food e iFood." },
      { property: "og:title", content: "Confirmação de Entregas" },
      { property: "og:description", content: "Atalhos rápidos para as páginas oficiais de confirmação de entrega do 99Food e iFood." },
    ],
  }),
  component: Index,
});

const links = [
  {
    name: "99Food",
    emoji: "🛵",
    href: "https://food-b-h5.99app.com/pt-BR/v2/confirmation-entrega",
    cls: "bg-food99 text-food99-foreground",
  },
  {
    name: "iFood",
    emoji: "🍔",
    href: "https://confirmacao-entrega-propria.ifood.com.br/numero-pedido",
    cls: "bg-ifood text-ifood-foreground",
  },
];

function Index() {
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-md flex-col bg-background px-5 pb-[max(1.5rem,env(safe-area-inset-bottom))] pt-[max(1.5rem,env(safe-area-inset-top))] text-foreground">
      <header className="flex flex-1 flex-col items-center justify-center py-4 text-center">
        <h1 className="text-2xl font-bold leading-tight sm:text-3xl">Confirmação de Entregas</h1>
        <p className="mt-2 max-w-xs text-sm text-muted-foreground">
          Confira o número do pedido e siga as instruções da plataforma
        </p>
      </header>

      <nav aria-label="Confirmação oficial de entrega" className="flex flex-col gap-6">
        {links.map((l) => (
          <a
            key={l.name}
            href={l.href}
            target="_blank"
            rel="noopener noreferrer"
            className={`delivery-btn ${l.cls}`}
            aria-label={`${l.name}: abrir confirmação oficial de entrega em nova aba`}
          >
            <span aria-hidden="true" className="shrink-0 text-4xl">{l.emoji}</span>
            <span className="flex min-w-0 flex-col">
              <span className="text-2xl leading-tight">{l.name}</span>
              <span className="text-sm font-semibold opacity-90">Abrir confirmação oficial de entrega</span>
            </span>
          </a>
        ))}
      </nav>

      <p className="mt-6 text-center text-xs text-muted-foreground">
        Toque para abrir a página de confirmação
      </p>
    </main>
  );
}
