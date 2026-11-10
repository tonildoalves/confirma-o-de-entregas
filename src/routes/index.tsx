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

function Index() {
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center gap-10 bg-background px-6 py-8 text-foreground">
      <h1 className="text-center text-3xl font-bold sm:text-4xl">Confirmação de Entregas</h1>
      <div className="flex w-full max-w-sm flex-col gap-5">
        <a
          href="https://food-b-h5.99app.com/pt-BR/v2/confirmation-entrega"
          target="_blank"
          rel="noopener noreferrer"
          className="delivery-btn bg-food99 text-food99-foreground"
          aria-label="Abrir confirmação de entrega do 99Food em nova aba"
        >
          <span aria-hidden="true">🛵</span> 99Food
        </a>
        <a
          href="https://confirmacao-entrega-propria.ifood.com.br/numero-pedido"
          target="_blank"
          rel="noopener noreferrer"
          className="delivery-btn bg-ifood text-ifood-foreground"
          aria-label="Abrir confirmação de entrega do iFood em nova aba"
        >
          <span aria-hidden="true">🍔</span> iFood
        </a>
      </div>
      <p className="text-center text-sm text-muted-foreground">Toque para abrir a página de confirmação</p>
    </main>
  );
}
