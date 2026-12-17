import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState, type FormEvent } from "react";
import { ArrowUpRight, Plus, Package, ShieldCheck, House, ShoppingBag, Utensils, Trash2, CalendarCheck, Clock3, Download } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { dailyTotals, daySummary, localDateKey, money, parseBRL, readAllowance, readDeliveries, readWorkSetup, saveDailySetup, deleteSavedCompany, weeklySummary, exportBackup, type Delivery, type Platform } from "@/lib/deliveries";
import { PlatformHistory } from "@/components/PlatformHistory";
import { readWork, type ClosedShift } from "@/lib/work";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Entregas e ganhos do dia | Controle pessoal" },
      { name: "description", content: "Registre entregas da 99Food, do iFood e da casa, some diárias e acompanhe seus ganhos diários e semanais." },
      { property: "og:title", content: "Entregas e ganhos do dia | Controle pessoal" },
      { property: "og:description", content: "Registre entregas e diárias, acompanhe os totais e acesse a confirmação oficial de pedidos da 99Food e do iFood." },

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
  const [allowances, setAllowances] = useState<Record<string, number>>({});
  const [allowanceOpen, setAllowanceOpen] = useState(false);
  const [allowanceValue, setAllowanceValue] = useState("");
  const [allowanceError, setAllowanceError] = useState("");
  const [allowanceDate, setAllowanceDate] = useState("");
  const [company, setCompany] = useState("");
  const [companies, setCompanies] = useState<string[]>([]);
  const [newCompany, setNewCompany] = useState(false);
  const [weekStartsOn, setWeekStartsOn] = useState("0");
  const [preferencesReady, setPreferencesReady] = useState(false);
  const [closedDays, setClosedDays] = useState<ClosedShift[]>([]);
  const [finishOpen, setFinishOpen] = useState(false);
  const [finishDate, setFinishDate] = useState("");
  const [finishError, setFinishError] = useState("");

  useEffect(() => {
    let alive = true;
    const refresh = async () => {
      try {
        const timestamp = Date.now();
        const date = localDateKey(timestamp);
        const [rows, allowance, setup] = await Promise.all([readDeliveries(), readAllowance(date), readWorkSetup()]);
        const work = await readWork();
        if (alive) { setRecords(rows); setAllowances({ ...setup.allowances, [date]: allowance }); setCompany(setup.preferences.company); setCompanies(setup.companies); setWeekStartsOn(String(setup.preferences.weekStartsOn)); setPreferencesReady(true); setClosedDays(work.shifts); setNow(timestamp); setReady(true); setError(""); }
        if (alive) setClosedDays(work.shifts);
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
  const summary = daySummary(records, now ?? 0, allowances);
  const weekly = weeklySummary(records, allowances, now ?? 0, Number(weekStartsOn));
  const weekLabel = now ? `${new Date(weekly.start).toLocaleDateString("pt-BR")} a ${new Date(weekly.end - 86400000).toLocaleDateString("pt-BR")}` : "—";
  async function saveAllowance(event: FormEvent) {
    event.preventDefault();
    const cents = parseBRL(allowanceValue);
    if (cents === null) { setAllowanceError("Informe um valor válido, como R$ 80,00."); return; }
    if (localDateKey(Date.now()) !== allowanceDate) { setAllowanceError("O dia mudou. Feche e reabra Minha diária para informar o valor de hoje."); return; }
    setBusy(true); setAllowanceError("");
    try {
      await saveDailySetup(allowanceDate, cents, company, Number(weekStartsOn));
      const saved = await readAllowance(allowanceDate);
      setAllowances(current => ({ ...current, [allowanceDate]: saved })); setCompanies(current => Array.from(new Set([...current, company.trim()]))); setNow(Date.now()); setAllowanceOpen(false); setNotice("Diária, empresa e semana salvas neste aparelho.");
    } catch { setAllowanceError("Não foi possível salvar a diária. Tente novamente."); }
    finally { setBusy(false); }
  }
  const todayClosed = closedDays.some(shift => localDateKey(shift.endedAt) === localDateKey(now ?? Date.now()));
  const dayName = now ? new Date(now).toLocaleDateString("pt-BR", { weekday: "long" }) : "hoje";
  function openFinishDay() {
    const date = localDateKey(Date.now());
    setFinishDate(date);
    setAllowanceDate(date);
    setAllowanceValue(((allowances[date] ?? 0) / 100).toFixed(2).replace(".", ","));
    setFinishError("");
    setFinishOpen(true);
  }
  async function finishDay(event: FormEvent) {
    event.preventDefault();
    const cents = parseBRL(allowanceValue);
    if (cents === null) { setFinishError("Informe um valor válido, como R$ 80,00."); return; }
    if (localDateKey(Date.now()) !== finishDate) { setFinishError("A data mudou. Feche esta janela e inicie o fechamento para o novo dia."); return; }
    setBusy(true); setFinishError("");
    try {
      const current = await readWork();
      const todayShift = current.shifts.find(shift => localDateKey(shift.endedAt) === finishDate);
      if (todayShift) { setClosedDays(current.shifts); setFinishOpen(false); setNotice("Este dia já foi finalizado."); return; }
      await saveDailySetup(finishDate, cents, company || "Trabalho diário", Number(weekStartsOn));
      const completed = await readWork({ start: true });
      const activeId = completed.active?.id;
      if (!activeId) throw new Error("Não foi possível iniciar o fechamento diário.");
      const closed = await readWork({ end: activeId });
      setClosedDays(closed.shifts);
      setAllowances(closed.allowances);
      setNow(Date.now());
      setFinishOpen(false);
      setNotice(`Dia ${dayName} (${new Date(Date.now()).toLocaleDateString("pt-BR")}) finalizado e salvo neste aparelho.`);
    } catch (cause) { setFinishError(cause instanceof Error ? cause.message : "Não foi possível finalizar o dia. Tente novamente."); }
    finally { setBusy(false); }
  }
  async function downloadBackup() {
    try {
      const backup = await exportBackup();
      const blob = new Blob([JSON.stringify(backup, null, 2)], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = `backup-entregas-${localDateKey(Date.now())}.json`;
      anchor.click();
      URL.revokeObjectURL(url);
      setNotice("Backup exportado. Guarde o arquivo em local seguro.");
    } catch {
      setError("Não foi possível exportar o backup. Tente novamente.");
    }
  }
  async function save(event: FormEvent) {
    event.preventDefault();
    const cents = parseBRL(value);
    if (!platform) { setFormError("Escolha 99Food, iFood ou Entregas da Casa."); return; }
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
    <>
      <a href="#main-content" className="sr-only z-50 rounded-md bg-primary px-4 py-2 text-primary-foreground focus:not-sr-only focus:fixed focus:left-4 focus:top-4">Pular para o conteúdo principal</a>
      <main id="main-content" tabIndex={-1} className="mx-auto min-h-dvh w-full max-w-2xl scroll-mt-4 bg-background px-4 pb-[max(3rem,env(safe-area-inset-bottom))] pt-[max(1.5rem,env(safe-area-inset-top))] text-foreground sm:px-8 sm:pt-10">
      <header className="mb-7 flex items-center gap-4 border-b border-border pb-6 sm:mb-9 sm:pb-8">
        <span className="flex size-12 shrink-0 items-center justify-center rounded-xl bg-food99 text-food99-foreground shadow-md shadow-food99/10 sm:size-14"><Package aria-hidden="true" className="size-6 sm:size-7" /></span>
        <h1 className="max-w-sm text-[1.65rem] font-extrabold leading-[1.08] tracking-tight sm:text-4xl">Confirma ai Motoboy</h1>
      </header>
      <section aria-labelledby="official-heading" className="mb-9 rounded-xl border border-border bg-card p-5 shadow-lg shadow-black/10 sm:p-7">
        <h2 id="official-heading" className="text-xl font-bold tracking-tight">Confirme pedidos da 99Food e do iFood</h2>
        <p className="mb-4 mt-1 text-sm leading-relaxed text-muted-foreground">Abra a plataforma correspondente e informe o número do pedido para fazer a confirmação no site oficial.</p>
        <nav aria-label="Confirmação oficial de entrega" className="flex flex-col gap-3">
          {links.map(l => <Button asChild key={l.name} className={`delivery-btn ${l.cls}`}><a href={l.href} target="_blank" rel="noopener noreferrer" aria-label={`${l.name}: abrir confirmação oficial de entrega em nova aba`}><span aria-hidden="true" className="delivery-badge">{l.emoji}</span><span className="flex min-w-0 flex-1 flex-col"><span className="text-xl leading-tight">{l.name}</span><span className="text-sm font-semibold">Abrir confirmação do {l.name}</span></span><ArrowUpRight aria-hidden="true" className="size-5 shrink-0" /></a></Button>)}
        </nav>
        <p className="mt-3 text-xs text-muted-foreground">A confirmação abre no site oficial em uma nova aba e requer internet.</p>
      </section>
      <section aria-labelledby="today-heading" className="mb-8">
        <div className="mb-1 flex items-center justify-between gap-3"><h2 id="today-heading" className="text-xl font-bold tracking-tight">Seus ganhos e entregas de hoje</h2><span className="text-sm text-muted-foreground">{now ? (() => { const [year, month, day] = localDateKey(now).split("-").map(Number); return new Date(year, month - 1, day).toLocaleDateString("pt-BR", { day: "2-digit", month: "short" }); })() : "Hoje"}</span></div>
        <p className="mb-4 text-xs text-muted-foreground">O dia operacional começa às 03:00. Registros feitos entre 00:00 e 02:59 contam para o dia anterior.</p>
        <div className="rounded-xl border border-border bg-card p-5 sm:p-6" aria-live="polite" aria-busy={!ready}>
          <p className="text-xs font-bold tracking-wide text-muted-foreground">Ganhos de hoje</p>
          <p className="mt-2 break-words text-5xl font-extrabold leading-none tracking-tight tabular-nums sm:text-6xl" data-testid="daily-money">{ready ? money(summary.totalCents) : "—"}</p>
          <dl className="mt-4 space-y-2 text-sm">
            <div className="flex items-center justify-between gap-3"><dt>Minha diária</dt><dd className="tabular-nums" data-testid="allowance-money">{ready ? money(summary.allowanceCents) : "—"}</dd></div>
            <div className="flex items-center justify-between gap-3"><dt className="text-food99">+ Total 99Food</dt><dd className="tabular-nums">{ready ? money(summary.food99Cents) : "—"}</dd></div>
            <div className="flex items-center justify-between gap-3"><dt className="text-ifood-readable">+ Total iFood</dt><dd className="tabular-nums">{ready ? money(summary.ifoodCents) : "—"}</dd></div>
            <div className="flex items-center justify-between gap-3"><dt className="text-house">+ Entregas da Casa</dt><dd className="shrink-0 tabular-nums">{ready ? money(summary.houseCents) : "—"}</dd></div>
          </dl>
          <Button variant="outline" className="mt-3 h-11 w-full" disabled={!ready || busy} onClick={() => { const date = localDateKey(Date.now()); setAllowanceDate(date); setAllowanceValue(((allowances[date] ?? 0) / 100).toFixed(2).replace(".", ",")); setAllowanceError(""); setNewCompany(false); setAllowanceOpen(true); }}>Atualizar diária de hoje</Button>
          <div className="mt-5" role="group" aria-labelledby="counters-heading">
            <h3 id="counters-heading" className="mb-3 text-sm font-semibold text-muted-foreground">Contadores de entregas</h3>
            <div className="grid grid-cols-3 items-stretch gap-2 sm:gap-3">
              <div className="delivery-counter bg-counter-food99">
                <ShoppingBag aria-hidden="true" className="size-7 shrink-0 text-food99" />
                <p className="text-sm font-semibold leading-5 sm:text-base">99Food</p>
                <p className="w-full break-words text-4xl font-extrabold leading-none tabular-nums" data-testid="food99-count">{ready ? totals.food99 : "—"}</p>
              </div>
              <div className="delivery-counter bg-counter-ifood">
                <Utensils aria-hidden="true" className="size-7 shrink-0 text-ifood-readable" />
                <p className="text-sm font-semibold leading-5 sm:text-base">iFood</p>
                <p className="w-full break-words text-4xl font-extrabold leading-none tabular-nums" data-testid="ifood-count">{ready ? totals.ifood : "—"}</p>
              </div>
              <div className="delivery-counter bg-counter-house">
                <House aria-hidden="true" className="size-7 shrink-0 text-counter-house-icon" />
                <p className="text-sm font-semibold leading-5 sm:text-base">Da Casa</p>
                <p className="w-full break-words text-4xl font-extrabold leading-none tabular-nums" data-testid="house-count">{ready ? totals.house : "—"}</p>
              </div>
            </div>
            <p className="mt-3 flex items-center justify-center gap-2 text-sm text-muted-foreground">Total de entregas <span className="font-bold tabular-nums text-foreground" data-testid="total-count">{ready ? totals.count : "—"}</span></p>
          </div>
        </div>
        <Button className="mt-4 h-14 w-full text-base font-bold active:scale-[0.98]" disabled={!ready || busy} onClick={() => { setPlatform(null); setValue(""); setFormError(""); setRegisterOpen(true); }}><Plus aria-hidden="true" />Adicionar entrega aos ganhos de hoje</Button>
        <p role="status" className="mt-2 text-sm text-muted-foreground">{notice}</p>
        {error && <p role="alert" className="mt-2 text-sm text-ifood-readable">{error}</p>}
      </section>
      <section aria-labelledby="weekly-heading" className="mb-7 rounded-xl border border-border bg-card/50 p-5 sm:p-6">
        <div className="mb-3 flex flex-wrap items-start justify-between gap-2"><div><h2 id="weekly-heading" className="text-lg font-bold">Ganhos registrados nesta semana</h2><p className="mt-1 text-xs text-muted-foreground">{company.trim() ? `${company} · ` : ""}{weekLabel}</p></div><span className="text-xs text-muted-foreground">7 dias</span></div>
        <p className="text-xs font-semibold text-muted-foreground">TOTAL DA SEMANA</p><p className="mt-1 text-3xl font-extrabold tabular-nums" data-testid="weekly-total">{ready ? money(weekly.totalCents) : "—"}</p>
        <dl className="mt-3 space-y-2 text-sm"><div className="flex justify-between gap-3"><dt>Diárias registradas</dt><dd className="tabular-nums">{ready ? money(weekly.allowanceCents) : "—"}</dd></div><div className="flex justify-between gap-3"><dt className="text-food99">99Food</dt><dd className="tabular-nums">{ready ? money(weekly.food99Cents) : "—"}</dd></div><div className="flex justify-between gap-3"><dt className="text-ifood-readable">iFood</dt><dd className="tabular-nums">{ready ? money(weekly.ifoodCents) : "—"}</dd></div><div className="flex justify-between gap-3"><dt className="text-house">Entregas da Casa</dt><dd className="tabular-nums">{ready ? money(weekly.houseCents) : "—"}</dd></div></dl>
        <p className="mt-3 text-xs text-muted-foreground">Cada diária conta apenas no dia em que você a cadastrou.</p>
      </section>
      <section aria-label="Fechamento do dia" className="mb-8 rounded-xl border border-border bg-muted/20 p-5 sm:p-6">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div><h2 className="font-bold">Feche os ganhos de hoje</h2><p className="mt-1 text-sm text-muted-foreground">Confira as entregas e a diária antes de salvar o resumo do dia neste aparelho.</p></div>
          <Button variant={todayClosed ? "outline" : "default"} className="h-12 w-full shrink-0 text-base font-bold active:scale-[0.98] sm:w-auto sm:min-w-52" disabled={!ready || busy || todayClosed} onClick={openFinishDay}><CalendarCheck aria-hidden="true" />{todayClosed ? "Dia fechado" : "Salvar fechamento do dia"}</Button>
        </div>
        {todayClosed && <p className="mt-3 flex items-center gap-2 text-sm text-muted-foreground"><Clock3 aria-hidden="true" className="size-4" />Fechado em {now ? new Date(closedDays.find(shift => localDateKey(shift.endedAt) === localDateKey(now))?.endedAt ?? now).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" }) : "—"}</p>}
        {todayClosed && <p className="mt-3 rounded-md border border-border bg-background p-3 text-center text-xs leading-relaxed text-muted-foreground">O fechamento é um retrato do momento. Se você registrar uma entrega depois, ela continuará no total e no histórico, mas não altera o fechamento já salvo; exporte um novo backup se precisar guardar a atualização.</p>}
      </section>
      <section aria-labelledby="history-heading" className="mt-8">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2"><h2 id="history-heading" className="text-lg font-bold">Histórico de entregas</h2><span className="text-xs text-muted-foreground">Registros dos últimos 10 dias</span></div>
        {!ready ? <p className="py-5 text-sm text-muted-foreground">Carregando registros…</p> : <div className="border-t border-border"><PlatformHistory platform="99Food" records={records} now={now ?? 0} todayCents={summary.food99Cents} onRemove={setRemoving} /><PlatformHistory platform="iFood" records={records} now={now ?? 0} todayCents={summary.ifoodCents} onRemove={setRemoving} /><PlatformHistory platform="Entregas da Casa" records={records} now={now ?? 0} todayCents={summary.houseCents} onRemove={setRemoving} /></div>}
      </section>
      <footer className="mt-6 border-t border-border pt-4 text-center text-xs leading-relaxed text-muted-foreground"><p className="flex items-center justify-center gap-2"><ShieldCheck aria-hidden="true" className="size-4 shrink-0" />Dados salvos somente neste aparelho.</p><Button variant="outline" className="mt-3 h-11 w-full" disabled={!ready || busy} onClick={() => void downloadBackup()}><Download aria-hidden="true" className="size-4" />Exportar backup dos dados</Button><p className="mt-2">O arquivo inclui registros, diárias, configurações e fechamentos. Guarde-o fora deste aparelho.</p><p className="mt-2">Pensado e Editado por Tonildo Alves</p></footer>
      <Dialog open={allowanceOpen} onOpenChange={open => { if (!busy) setAllowanceOpen(open); }}>
        <DialogContent className="max-h-[90dvh] w-[calc(100%-2rem)] max-w-md overflow-y-auto rounded-lg"><DialogTitle>Minha diária e semana</DialogTitle><DialogDescription>Informe sua diária de hoje, a empresa e o dia em que começa seu ciclo semanal de 7 dias.</DialogDescription><form onSubmit={saveAllowance} className="space-y-4"><div><label htmlFor="allowance-value" className="mb-2 block text-sm font-semibold">Valor da diária (R$)</label><input id="allowance-value" name="allowanceValue" type="text" inputMode="decimal" autoComplete="off" required placeholder="Ex.: 80,00" value={allowanceValue} onChange={event => setAllowanceValue(event.target.value)} aria-invalid={Boolean(allowanceError)} aria-describedby={allowanceError ? "allowance-error" : undefined} className="h-14 w-full rounded-md border border-input bg-background px-4 text-xl tabular-nums focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring" /></div><div><label htmlFor="company-name" className="mb-2 block text-sm font-semibold">Empresa</label>{companies.length > 0 && !newCompany ? <div className="flex gap-2"><select id="company-name" name="company" autoComplete="off" value={company} onChange={event => setCompany(event.target.value)} className="h-12 min-w-0 flex-1 rounded-md border border-input bg-background px-4 text-base focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"><option value="">Selecione uma empresa</option>{companies.map(name => <option key={name} value={name}>{name}</option>)}</select><Button type="button" variant="outline" className="h-12 shrink-0" aria-label="Excluir empresa selecionada" title="Excluir empresa selecionada" disabled={!company} onClick={async () => { if (!company || !window.confirm(`Excluir a empresa "${company}" da lista salva neste aparelho?`)) return; try { await deleteSavedCompany(company); setCompanies(current => current.filter(name => name !== company)); setCompany(""); setNotice("Empresa removida da lista deste aparelho."); } catch { setAllowanceError("Não foi possível excluir a empresa."); } }}><Trash2 className="size-4" /></Button></div> : <input id="company-name" name="company" type="text" maxLength={80} autoComplete="off" required placeholder="Ex.: Minha empresa" value={company} onChange={event => setCompany(event.target.value)} className="h-12 w-full rounded-md border border-input bg-background px-4 text-base focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring" />}{companies.length > 0 && <Button type="button" variant="link" className="mt-1 h-auto px-0" onClick={() => { setNewCompany(value => !value); setCompany(""); }}>{newCompany ? "Escolher empresa já cadastrada" : "Cadastrar outra empresa"}</Button>}</div><div><label htmlFor="week-start" className="mb-2 block text-sm font-semibold">Minha semana começa na</label><select id="week-start" name="weekStartsOn" autoComplete="off" value={weekStartsOn} onChange={event => setWeekStartsOn(event.target.value)} className="h-12 w-full rounded-md border border-input bg-background px-4 text-base focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">{["Domingo","Segunda-feira","Terça-feira","Quarta-feira","Quinta-feira","Sexta-feira","Sábado"].map((day,index) => <option key={day} value={index}>{day}</option>)}</select><p className="mt-1 text-xs text-muted-foreground">O período semanal terá 7 dias, terminando na véspera do próximo início.</p></div>{allowanceError && <p id="allowance-error" role="alert" className="text-sm text-ifood-readable">{allowanceError}</p>}<Button type="submit" disabled={busy || !preferencesReady} className="h-14 w-full text-base font-bold">{busy ? "Salvando…" : "Salvar diária e configurações"}</Button></form></DialogContent>
      </Dialog>
      <Dialog open={finishOpen} onOpenChange={open => { if (!busy) setFinishOpen(open); }}>
        <DialogContent className="max-h-[90dvh] w-[calc(100%-2rem)] max-w-md overflow-y-auto rounded-lg">
          <DialogTitle>Finalizar o dia · {dayName}</DialogTitle>
          <DialogDescription>Confira a data e os valores deste dia. Você pode ajustar a diária antes de confirmar; o fechamento ficará salvo neste aparelho.</DialogDescription>
          <form onSubmit={finishDay} className="space-y-4">
            <div className="rounded-lg border border-border bg-muted/30 p-4">
              <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Data do fechamento</p>
              <p className="mt-1 text-lg font-bold">{now ? new Date(now).toLocaleDateString("pt-BR", { weekday: "long", day: "2-digit", month: "long", year: "numeric" }) : "—"}</p>
            </div>
            <dl className="space-y-2 rounded-lg border border-border p-4 text-sm">
              <div className="flex justify-between gap-3"><dt>Entregas 99Food</dt><dd className="font-semibold tabular-nums">{money(summary.food99Cents)}</dd></div>
              <div className="flex justify-between gap-3"><dt>Entregas iFood</dt><dd className="font-semibold tabular-nums">{money(summary.ifoodCents)}</dd></div>
              <div className="flex justify-between gap-3"><dt>Entregas da Casa</dt><dd className="font-semibold tabular-nums">{money(summary.houseCents)}</dd></div>
              <div className="flex justify-between gap-3 border-t border-border pt-2"><dt>Entregas do dia</dt><dd className="font-semibold tabular-nums">{totals.count}</dd></div>
            </dl>
            <div><label htmlFor="finish-allowance" className="mb-2 block text-sm font-semibold">Diária deste dia (R$) · editável</label><input id="finish-allowance" name="finishAllowance" type="text" inputMode="decimal" autoComplete="off" required placeholder="Ex.: 80,00" value={allowanceValue} onChange={event => setAllowanceValue(event.target.value)} aria-invalid={Boolean(finishError)} aria-describedby={finishError ? "finish-error" : undefined} className="h-14 w-full rounded-md border border-input bg-background px-4 text-xl tabular-nums focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring" /></div>
            <p className="flex items-center justify-between border-t border-border pt-3 text-base font-bold"><span>Total do dia</span><span className="tabular-nums">{money((parseBRL(allowanceValue) ?? 0) + summary.food99Cents + summary.ifoodCents + summary.houseCents)}</span></p>
            {finishError && <p id="finish-error" role="alert" className="text-sm text-ifood-readable">{finishError}</p>}
            <div className="grid grid-cols-2 gap-3"><Button type="button" variant="outline" className="h-12" disabled={busy} onClick={() => setFinishOpen(false)}>Voltar</Button><Button type="submit" className="h-12 font-bold" disabled={busy || todayClosed}>{busy ? "Finalizando…" : "Confirmar e finalizar"}</Button></div>
          </form>
        </DialogContent>
      </Dialog>
      <Dialog open={registerOpen} onOpenChange={open => { if (!busy) setRegisterOpen(open); }}>
        <DialogContent className="max-h-[90dvh] w-[calc(100%-2rem)] max-w-md overflow-y-auto rounded-lg">
          <DialogTitle>Adicionar entrega</DialogTitle><DialogDescription>Informe o valor e a plataforma. O registro será salvo neste aparelho com data e horário automáticos.</DialogDescription>
          <form onSubmit={save} className="space-y-5">
            <fieldset><legend className="mb-2 text-sm font-semibold">Plataforma</legend><div className="grid grid-cols-2 gap-3 sm:grid-cols-3">{(["99Food", "iFood", "Entregas da Casa"] as const).map(item => <Button key={item} type="button" variant="outline" aria-pressed={platform === item} className={`h-auto min-h-14 whitespace-normal px-2 py-3 text-base font-bold ${item === "Entregas da Casa" ? "col-span-2 sm:col-span-1" : ""} ${platform === item ? (item === "99Food" ? "border-food99 bg-food99 text-food99-foreground hover:bg-food99/90 hover:text-food99-foreground" : item === "iFood" ? "border-ifood bg-ifood text-ifood-foreground hover:bg-ifood/90 hover:text-ifood-foreground" : "border-house bg-house text-house-foreground hover:bg-house/90 hover:text-house-foreground") : ""}`} onClick={() => setPlatform(item)}>{item === "Entregas da Casa" && <House aria-hidden="true" className="size-5 shrink-0" />}{item}</Button>)}</div></fieldset>
            <div><label htmlFor="delivery-value" className="mb-2 block text-sm font-semibold">Valor recebido (R$) <span className="text-muted-foreground">· obrigatório</span></label><input id="delivery-value" name="deliveryValue" type="text" inputMode="decimal" autoComplete="off" required placeholder="Ex.: 12,50" value={value} onChange={event => setValue(event.target.value)} aria-invalid={Boolean(formError)} aria-describedby={formError ? "delivery-error" : undefined} className="h-14 w-full rounded-md border border-input bg-background px-4 text-xl tabular-nums focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring" /></div>
            {formError && <p id="delivery-error" role="alert" className="text-sm text-ifood-readable">{formError}</p>}
            <Button type="submit" className="h-14 w-full text-base font-bold" disabled={busy}>{busy ? "Salvando…" : "Adicionar entrega"}</Button>
          </form>
        </DialogContent>
      </Dialog>
      <Dialog open={Boolean(removing)} onOpenChange={open => { if (!open && !busy) setRemoving(null); }}>
        <DialogContent className="w-[calc(100%-2rem)] max-w-md rounded-lg"><DialogTitle>Excluir este registro?</DialogTitle><DialogDescription>{removing ? `${removing.platform} · ${money(removing.cents)}. O registro será removido do histórico e dos totais. Esta ação não pode ser desfeita.` : ""}</DialogDescription><div className="grid grid-cols-2 gap-3"><Button variant="outline" className="h-12" disabled={busy} onClick={() => setRemoving(null)}>Cancelar</Button><Button variant="destructive" className="h-12" disabled={busy} onClick={() => void remove()}>{busy ? "Excluindo…" : "Excluir registro"}</Button></div></DialogContent>
      </Dialog>
      </main>
    </>
  );
}
