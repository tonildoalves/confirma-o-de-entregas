import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState, type FormEvent } from "react";
import { ArrowUpRight, Plus, Trash2, Package, ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { dailyTotals, money, parseBRL, readDeliveries, type Delivery, type Platform } from "@/lib/deliveries";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Confirmação de Entregas" },
      { name: "description", content: "Controle suas entregas e valores do dia neste aparelho, com atalhos oficiais para 99Food e iFood." },
      { property: "og:title", content: "Confirmação de Entregas" },
      { property: "og:description", content: "Controle local de entregas, valores do dia e atalhos oficiais 99Food e iFood." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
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
  const [records, setRecords] = useState<Delivery[]>([]);
  const [now, setNow] = useState<number | null>(null);
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [registerOpen, setRegisterOpen] = useState(false);
  const [platform, setPlatform] = useState<Platform | null>(null);
  const [value, setValue] = useState("");
  const [formError, setFormError] = useState("");
  const [removing, setRemoving] = useState<Delivery | null>(null);

  useEffect(() => {
    let alive = true;
    const refresh = async () => {
      try {
        const rows = await readDeliveries();
        if (alive) { setRecords(rows); setNow(Date.now()); setReady(true); setError(""); }
      } catch {
        if (alive) setError("Não foi possível acessar os dados deste aparelho. Libere o armazenamento do navegador e reabra o app.");
      }
    };
    const visible = () => { if (document.visibilityState === "visible") void refresh(); };
    void refresh();
    const timer = window.setInterval(() => void refresh(), 60000);
    document.addEventListener("visibilitychange", visible);
    window.addEventListener("focus", visible);
    return () => { alive = false; window.clearInterval(timer); document.removeEventListener("visibilitychange", visible); window.removeEventListener("focus", visible); };
  }, []);

  const totals = dailyTotals(records, now ?? 0);
  async function save(event: FormEvent) {
    event.preventDefault();
    const cents = parseBRL(value);
    if (!platform) { setFormError("Escolha 99Food ou iFood."); return; }
    if (cents === null) { setFormError("Informe um valor válido, como R$ 12,50."); return; }
    setBusy(true); setFormError("");
    try {
      const rows = await readDeliveries({ add: { id: crypto.randomUUID(), platform, cents, createdAt: Date.now() } });
      setRecords(rows); setNow(Date.now()); setRegisterOpen(false); setNotice("Entrega registrada neste aparelho.");
    } catch { setFormError("Não foi possível salvar. O registro não foi confirmado; tente novamente."); }
    finally { setBusy(false); }
  }
  async function remove() {
    if (!removing) return;
    setBusy(true);
    try {
      setRecords(await readDeliveries({ remove: removing.id })); setNow(Date.now()); setRemoving(null); setNotice("Registro excluído.");
    } catch { setError("Não foi possível excluir o registro. Tente novamente."); }
    finally { setBusy(false); }
  }

  return (
    <main className="mx-auto min-h-dvh w-full max-w-lg bg-background px-4 pb-[max(1.5rem,env(safe-area-inset-bottom))] pt-[max(1.5rem,env(safe-area-inset-top))] text-foreground sm:px-6">
      <header className="mb-7 flex items-center gap-3">
        <Package aria-hidden="true" className="size-9 shrink-0 text-food99" />
        <h1 className="text-2xl font-extrabold leading-tight">Confirmação de Entregas</h1>
      </header>
      <section aria-labelledby="today-heading" className="mb-7">
        <div className="mb-3 flex items-center justify-between gap-3"><h2 id="today-heading" className="text-lg font-bold">Seu dia</h2><span className="text-sm text-muted-foreground">{now ? new Date(now).toLocaleDateString("pt-BR", { day: "2-digit", month: "short" }) : "Hoje"}</span></div>
        <div className="border-y border-border py-4" aria-live="polite" aria-busy={!ready}>
          <p className="text-sm text-muted-foreground">Recebido hoje</p>
          <p className="mt-1 text-4xl font-extrabold tabular-nums" data-testid="daily-money">{ready ? money(totals.cents) : "—"}</p>
          <div className="mt-5 grid grid-cols-3 divide-x divide-border text-center">
            <div><p className="text-sm text-food99">99Food</p><p className="text-2xl font-bold" data-testid="food99-count">{ready ? totals.food99 : "—"}</p></div>
            <div><p className="text-sm text-ifood-readable">iFood</p><p className="text-2xl font-bold" data-testid="ifood-count">{ready ? totals.ifood : "—"}</p></div>
            <div><p className="text-sm text-muted-foreground">Total</p><p className="text-2xl font-bold" data-testid="total-count">{ready ? totals.count : "—"}</p></div>
          </div>
        </div>
        <Button className="mt-4 h-14 w-full text-base font-bold active:scale-[0.98]" disabled={!ready || busy} onClick={() => { setPlatform(null); setValue(""); setFormError(""); setRegisterOpen(true); }}><Plus aria-hidden="true" />Registrar entrega</Button>
        <p role="status" className="mt-2 text-sm text-muted-foreground">{notice}</p>
        {error && <p role="alert" className="mt-2 text-sm text-ifood-readable">{error}</p>}
      </section>
      <section aria-labelledby="official-heading">
        <h2 id="official-heading" className="text-lg font-bold">Confirmação oficial</h2>
        <p className="mb-4 mt-1 text-sm leading-relaxed text-muted-foreground">Confira o número do pedido e siga as instruções da plataforma</p>
        <nav aria-label="Confirmação oficial de entrega" className="flex flex-col gap-3">
          {links.map(l => <Button asChild key={l.name} className={`delivery-btn ${l.cls}`}><a href={l.href} target="_blank" rel="noopener noreferrer" aria-label={`${l.name}: abrir confirmação oficial de entrega em nova aba`}><span aria-hidden="true" className="delivery-badge">{l.emoji}</span><span className="flex min-w-0 flex-1 flex-col"><span className="text-xl leading-tight">{l.name}</span><span className="text-sm font-semibold">Abrir confirmação oficial de entrega</span></span><ArrowUpRight aria-hidden="true" className="size-5 shrink-0" /></a></Button>)}
        </nav>
        <p className="mt-3 text-xs text-muted-foreground">As páginas oficiais abrem em nova aba e precisam de internet.</p>
      </section>
      <section aria-labelledby="history-heading" className="mt-7">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2"><h2 id="history-heading" className="text-lg font-bold">Histórico</h2><span className="text-xs text-muted-foreground">Últimos 7 dias · remoção automática</span></div>
        {!ready ? <p className="py-5 text-sm text-muted-foreground">Carregando registros…</p> : records.length === 0 ? <p className="border-y border-border py-6 text-center text-sm text-muted-foreground">Nenhuma entrega registrada nos últimos 7 dias.</p> : <ul className="divide-y divide-border border-y border-border">{records.map(record => <li key={record.id} className="flex items-center gap-3 py-3"><span className={`h-9 w-1 shrink-0 rounded-full ${record.platform === "99Food" ? "bg-food99" : "bg-ifood"}`} aria-hidden="true" /><div className="min-w-0 flex-1"><p className="font-semibold">{record.platform}</p><time dateTime={new Date(record.createdAt).toISOString()} className="text-xs text-muted-foreground">{new Date(record.createdAt).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" })}</time></div><span className="font-bold tabular-nums">{money(record.cents)}</span><Button variant="ghost" size="icon" className="size-11 shrink-0 text-muted-foreground" title="Excluir registro" aria-label={`Excluir registro ${record.platform} de ${money(record.cents)}`} onClick={() => setRemoving(record)}><Trash2 aria-hidden="true" /></Button></li>)}</ul>}
      </section>
      <footer className="mt-6 flex items-start gap-2 border-t border-border pt-4 text-xs leading-relaxed text-muted-foreground"><ShieldCheck aria-hidden="true" className="mt-0.5 size-4 shrink-0" /><p>Os dados ficam somente neste aparelho, sem sincronização. Podem ser perdidos se os dados do navegador ou app forem apagados. Não são armazenados dados de clientes ou endereços.</p></footer>
      <Dialog open={registerOpen} onOpenChange={open => { if (!busy) setRegisterOpen(open); }}>
        <DialogContent className="max-h-[90dvh] w-[calc(100%-2rem)] max-w-md overflow-y-auto rounded-lg">
          <DialogTitle>Registrar entrega</DialogTitle><DialogDescription>Salvo somente neste aparelho, com data e horário automáticos.</DialogDescription>
          <form onSubmit={save} className="space-y-5">
            <fieldset><legend className="mb-2 text-sm font-semibold">Plataforma</legend><div className="grid grid-cols-2 gap-3">{(["99Food", "iFood"] as const).map(item => <Button key={item} type="button" variant="outline" aria-pressed={platform === item} className={`h-14 text-base font-bold ${platform === item ? (item === "99Food" ? "border-food99 bg-food99 text-food99-foreground hover:bg-food99/90 hover:text-food99-foreground" : "border-ifood bg-ifood text-ifood-foreground hover:bg-ifood/90 hover:text-ifood-foreground") : ""}`} onClick={() => setPlatform(item)}>{item}</Button>)}</div></fieldset>
            <div><label htmlFor="delivery-value" className="mb-2 block text-sm font-semibold">Valor recebido (R$) <span className="text-muted-foreground">· obrigatório</span></label><input id="delivery-value" type="text" inputMode="decimal" autoComplete="off" required placeholder="12,50" value={value} onChange={event => setValue(event.target.value)} aria-invalid={Boolean(formError)} aria-describedby={formError ? "delivery-error" : undefined} className="h-14 w-full rounded-md border border-input bg-background px-4 text-xl tabular-nums outline-none focus-visible:ring-2 focus-visible:ring-ring" /></div>
            {formError && <p id="delivery-error" role="alert" className="text-sm text-ifood-readable">{formError}</p>}
            <Button type="submit" className="h-14 w-full text-base font-bold" disabled={busy}>{busy ? "Salvando…" : "Salvar entrega"}</Button>
          </form>
        </DialogContent>
      </Dialog>
      <Dialog open={Boolean(removing)} onOpenChange={open => { if (!open && !busy) setRemoving(null); }}>
        <DialogContent className="w-[calc(100%-2rem)] max-w-md rounded-lg"><DialogTitle>Excluir este registro?</DialogTitle><DialogDescription>{removing ? `${removing.platform} · ${money(removing.cents)}. O registro será removido do histórico e dos totais. Esta ação não pode ser desfeita.` : ""}</DialogDescription><div className="grid grid-cols-2 gap-3"><Button variant="outline" className="h-12" disabled={busy} onClick={() => setRemoving(null)}>Cancelar</Button><Button variant="destructive" className="h-12" disabled={busy} onClick={() => void remove()}>{busy ? "Excluindo…" : "Excluir registro"}</Button></div></DialogContent>
      </Dialog>
    </main>
  );
}
