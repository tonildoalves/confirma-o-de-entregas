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
    <main className="mx-auto flex min-h-dvh w-full max-w-md flex-col bg-background px-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] pt-[max(1.5rem,env(safe-area-inset-top))] text-foreground">
      <header className="flex flex-1 flex-col items-center justify-center py-4 text-center">
        <span
          aria-hidden="true"
          className="mb-4 flex h-16 w-16 items-center justify-center rounded-3xl bg-card text-3xl shadow-[inset_0_1px_0_oklch(1_0_0/0.08),0_8px_20px_-8px_oklch(0_0_0/0.8)]"
        >
          📦
        </span>
        <h1 className="text-3xl font-extrabold leading-tight tracking-tight sm:text-4xl">
          Confirmação de Entregas
        </h1>
        <p className="mt-3 max-w-xs text-base leading-snug text-muted-foreground">
          Confira o número do pedido e siga as instruções da plataforma
        </p>
      </header>

      <p className="mb-3 flex items-center justify-center gap-2 text-sm font-semibold uppercase tracking-widest text-muted-foreground">
        <span aria-hidden="true">👇</span> Escolha a plataforma do seu pedido
      </p>

      <nav aria-label="Confirmação oficial de entrega" className="flex flex-col gap-5">
        {links.map((l) => (
          <a
            key={l.name}
            href={l.href}
            target="_blank"
            rel="noopener noreferrer"
            className={`delivery-btn ${l.cls}`}
            aria-label={`${l.name}: abrir confirmação oficial de entrega em nova aba`}
          >
            <span aria-hidden="true" className="delivery-badge">{l.emoji}</span>
            <span className="flex min-w-0 flex-1 flex-col">
              <span className="text-2xl leading-tight">{l.name}</span>
              <span className="text-sm font-semibold opacity-90">Abrir confirmação oficial de entrega</span>
            </span>
            <svg
              aria-hidden="true"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.5"
              strokeLinecap="round"
              strokeLinejoin="round"
              className="h-7 w-7 shrink-0 opacity-70"
            >
              <path d="m9 18 6-6-6-6" />
            </svg>
          </a>
        ))}
      </nav>

      <p className="mt-6 text-center text-xs leading-relaxed text-muted-foreground">
        Os botões abrem as páginas oficiais das plataformas em uma nova aba.
      </p>
    </main>
  );
}
