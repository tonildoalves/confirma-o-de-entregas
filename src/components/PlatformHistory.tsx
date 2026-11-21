import { useState } from "react";
import { ChevronDown, House, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { dailyTotals, money, platformHistory, type Delivery, type Platform } from "@/lib/deliveries";

type Props = { platform: Platform; records: Delivery[]; now: number; todayCents: number; onRemove: (record: Delivery) => void };

export function PlatformHistory({ platform, records, now, todayCents, onRemove }: Props) {
  const [expanded, setExpanded] = useState(false);
  const id = platform === "99Food" ? "history-99food" : platform === "iFood" ? "history-ifood" : "history-house";
  const totals = dailyTotals(records, now);
  const count = platform === "99Food" ? totals.food99 : platform === "iFood" ? totals.ifood : totals.house;
  const groups = platformHistory(records, platform);
  return (
    <div className="border-b border-border">
      <Button variant="ghost" className="h-auto min-h-16 w-full justify-between gap-3 rounded-none px-1 py-3 text-left whitespace-normal" id={`${id}-button`} aria-expanded={expanded} aria-controls={id} onClick={() => setExpanded(current => !current)}>
        <span className="min-w-0"><span className={`flex items-center gap-2 text-base font-bold ${platform === "99Food" ? "text-food99" : platform === "iFood" ? "text-ifood-readable" : "text-house"}`}>{platform === "Entregas da Casa" && <House aria-hidden="true" className="size-5 shrink-0" />}{platform}</span><span className="block text-xs text-muted-foreground">Hoje · {count} {count === 1 ? "entrega" : "entregas"}</span></span>
        <span className="ml-auto font-bold tabular-nums">{money(todayCents)}</span><ChevronDown aria-hidden="true" className={`shrink-0 transition-transform motion-reduce:transition-none ${expanded ? "rotate-180" : ""}`} />
      </Button>
      <div id={id} role="region" aria-labelledby={`${id}-button`} hidden={!expanded} className="pb-3">
        {groups.length === 0 ? <p className="py-3 text-sm text-muted-foreground">Nenhuma entrega {platform} nos últimos 10 dias.</p> : groups.map(group => (
          <section key={group.date} aria-label={`${platform} em ${group.date}`}>
            <h3 className="bg-muted/40 px-2 py-2 text-xs font-semibold text-muted-foreground">{new Date(group.records[0]?.createdAt ?? now).toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit", year: "numeric" })}</h3>
            <ul className="divide-y divide-border">{group.records.map(record => <li key={record.id} className="flex items-center gap-2 py-2 pl-2"><div className="min-w-0 flex-1"><p className="text-sm font-semibold">{record.platform}</p><time dateTime={new Date(record.createdAt).toISOString()} className="text-xs text-muted-foreground">{new Date(record.createdAt).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" })}</time></div><span className="font-bold tabular-nums">{money(record.cents)}</span><Button variant="ghost" size="icon" className="size-11 shrink-0 text-muted-foreground" title="Excluir registro" aria-label={`Excluir registro ${record.platform} de ${money(record.cents)}`} onClick={() => onRemove(record)}><Trash2 aria-hidden="true" /></Button></li>)}</ul>
          </section>
        ))}
      </div>
    </div>
  );
}