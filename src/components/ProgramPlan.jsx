import { useMemo, useState } from "react";
import { useAdminRead } from "./useAdminRead";

// Plan prac: pozycje planu roboczego (sejf) połączone z programem UI. Dane czyta uwierzytelniony
// endpoint administratora GET /v1/admin/program-plan; nic z planu nie wchodzi do paczki JS.
export const planStatuses = {
  zamkniete: "zamknięte",
  w_toku: "w toku",
  gotowe: "gotowe do startu",
  zaplanowane: "zaplanowane",
  zablokowane: "zablokowane",
  czeka_decyzja: "czeka na decyzję",
  odroczone: "odroczone",
};
const statusOrder = ["zamkniete", "w_toku", "gotowe", "zaplanowane", "czeka_decyzja", "zablokowane", "odroczone"];
const dimensions = { stage: "Etapów", family: "Rodzin" };

const text = (value) => typeof value === "string";
const list = (value, check) => Array.isArray(value) && value.every(check);
const record = (value) => typeof value === "object" && value !== null && !Array.isArray(value);
const idList = (value) => list(value, text);
// Zgodne z kształtem dokumentu serwera (patternly-backend/src/modules/admin/programPlan.ts).
export const validProgramPlan = (data) => record(data) && text(data.updated) && text(data.source) && text(data.note)
  && list(data.stages, (s) => record(s) && text(s.id) && text(s.name) && Number.isFinite(s.order) && text(s.desc))
  && list(data.families, (f) => record(f) && text(f.id) && text(f.name) && text(f.desc))
  && list(data.items, (i) => record(i) && text(i.id) && text(i.title) && text(i.family) && text(i.stage) && Object.hasOwn(planStatuses, i.status)
    && text(i.blocker) && idList(i.depends_on) && text(i.note) && text(i.ref)
    && (i.priority === undefined || text(i.priority)) && (i.size === undefined || text(i.size)) && (i.points === undefined || Number.isFinite(i.points))
    && (i.group === undefined || text(i.group)) && (i.wave === undefined || i.wave === null || Number.isFinite(i.wave)) && (i.flags === undefined || idList(i.flags)))
  && list(data.decisions, (d) => record(d) && text(d.id) && text(d.question) && text(d.blocks) && text(d.status) && text(d.rec) && text(d.source))
  && list(data.blockers, (b) => record(b) && text(b.id) && text(b.text) && text(b.blocks) && text(b.who) && text(b.status) && text(b.source))
  && list(data.portions, (p) => record(p) && text(p.id) && text(p.name) && Number.isFinite(p.wave) && Number.isFinite(p.thread) && idList(p.depends_on) && text(p.goal))
  && list(data.log, (l) => record(l) && text(l.date) && text(l.text));

const count = (items, status) => items.filter((item) => item.status === status).length;
const percentClosed = (items) => (items.length ? Math.round((count(items, "zamkniete") / items.length) * 100) : 0);

function StatusBar({ items }) {
  const total = items.length || 1;
  return <div className="plan-bar" role="img" aria-label={statusOrder.filter((s) => count(items, s)).map((s) => `${planStatuses[s]}: ${count(items, s)}`).join(", ") || "brak pozycji"}>
    {statusOrder.map((status) => count(items, status) ? <i key={status} className={`plan-seg plan-seg-${status}`} style={{ width: `${(count(items, status) / total) * 100}%` }} /> : null)}
  </div>;
}

function StatusPill({ status }) {
  return <span className={`plan-pill plan-pill-${status}`}>{planStatuses[status]}</span>;
}

function GroupCard({ title, description, items, active, onSelect, meta }) {
  return <button type="button" className="plan-card" aria-pressed={active} onClick={onSelect}>
    <strong>{title}</strong>
    {meta && <small>{meta}</small>}
    <span className="plan-card-count">{count(items, "zamkniete")}/{items.length} zamkniętych · {percentClosed(items)}%</span>
    <StatusBar items={items} />
    <small>{description}</small>
  </button>;
}

export function ProgramPlan({ user }) {
  const state = useAdminRead(user, "program-plan", validProgramPlan);
  if (state.loading) return <section aria-label="Plan prac"><p className="admin-status" role="status">Pobieranie danych…</p></section>;
  if (state.error) return <section aria-label="Plan prac"><div className="admin-empty" role="alert"><h3>Dane niedostępne</h3><p>{state.error}</p>
    <button type="button" className="button button-secondary" onClick={state.refresh}>Spróbuj ponownie</button></div></section>;
  if (state.unpublished || !state.data) return <section aria-label="Plan prac"><div className="admin-empty"><h3>Plan nie został jeszcze opublikowany</h3>
    <p>Opublikuj plan z sejfu na serwerze administracyjnym, a następnie odśwież widok.</p>
    <button type="button" className="button button-secondary" onClick={state.refresh}>Odśwież dane</button></div></section>;
  return <ProgramPlanView data={state.data} />;
}

function ProgramPlanView({ data }) {
  const stages = data?.stages ?? [];
  const families = data?.families ?? [];
  const items = data?.items ?? [];
  const [stage, setStage] = useState("");
  const [family, setFamily] = useState("");
  const [status, setStatus] = useState("");
  const [query, setQuery] = useState("");
  const [hideClosed, setHideClosed] = useState(false);
  const [groupBy, setGroupBy] = useState("stage");
  const stageName = useMemo(() => Object.fromEntries(stages.map((s) => [s.id, s.name])), [stages]);
  const familyName = useMemo(() => Object.fromEntries(families.map((f) => [f.id, f.name])), [families]);
  const needle = query.trim().toLowerCase();
  const visible = items.filter((item) => (!stage || item.stage === stage) && (!family || item.family === family) && (!status || item.status === status)
    && (!hideClosed || item.status !== "zamkniete") && (!needle || `${item.id} ${item.title} ${item.note ?? ""}`.toLowerCase().includes(needle)));
  const groups = (groupBy === "stage" ? stages : families).map((group) => ({
    group, rows: visible.filter((item) => item[groupBy] === group.id),
  })).filter((entry) => entry.rows.length);
  const openDecisions = (data?.decisions ?? []).filter((d) => d.status !== "podjeta");
  const openBlockers = (data?.blockers ?? []).filter((b) => b.status !== "zdjety");
  const ui = items.filter((item) => item.family === "UI");
  const rest = items.filter((item) => item.family !== "UI");
  const reset = () => { setStage(""); setFamily(""); setStatus(""); setQuery(""); setHideClosed(false); };
  const metrics = [
    ["Pozycje planu (poza UI)", `${count(rest, "zamkniete")}/${rest.length}`, "zamkniętych"],
    ["Zadania programu UI", `${count(ui, "zamkniete")}/${ui.length}`, `${count(ui, "w_toku")} w toku`],
    ["Gotowe do startu", String(count(items, "gotowe")), "bez blokera"],
    ["Zablokowane", String(count(items, "zablokowane")), `${openBlockers.length} otwartych blokerów`],
    ["Czeka na decyzję", String(openDecisions.length), `${count(items, "czeka_decyzja")} pozycji`],
  ];
  return <section aria-label="Plan prac">
    <div className="admin-view-heading"><div><h2>Plan prac</h2><p>Stan planu roboczego i programu UI. Stan na {data?.updated ?? "—"}. Źródło prawdy to plan w sejfie; ta strona jest jego widokiem.</p></div></div>
    <div className="admin-metrics plan-metrics">{metrics.map(([label, value, hint]) => <div className="admin-metric" key={label}><span>{label}</span><strong>{value}</strong><small>{hint}</small></div>)}</div>

    <div className="admin-panel"><div className="admin-panel-heading"><h3>Etapy</h3><span>kliknij, aby filtrować</span></div>
      <div className="plan-cards">{stages.map((s) => <GroupCard key={s.id} title={s.name} description={s.desc} items={items.filter((i) => i.stage === s.id)} active={stage === s.id} onSelect={() => setStage(stage === s.id ? "" : s.id)} />)}</div></div>

    <div className="admin-panel"><div className="admin-panel-heading"><h3>Rodziny</h3><span>kliknij, aby filtrować</span></div>
      <div className="plan-cards">{families.map((f) => <GroupCard key={f.id} title={f.name} description={f.desc} items={items.filter((i) => i.family === f.id)} active={family === f.id} onSelect={() => setFamily(family === f.id ? "" : f.id)} />)}</div></div>

    <div className="admin-panel"><div className="admin-panel-heading"><h3>Pozycje</h3><span>{visible.length} z {items.length}</span></div>
      <div className="plan-filters admin-filters">
        <input type="search" aria-label="Szukaj pozycji" placeholder="Szukaj (ID, tytuł, uwagi)" value={query} onChange={(e) => setQuery(e.target.value)} />
        <select aria-label="Status" value={status} onChange={(e) => setStatus(e.target.value)}><option value="">Status: wszystkie</option>{statusOrder.map((s) => <option key={s} value={s}>{planStatuses[s]}</option>)}</select>
        <select aria-label="Grupowanie" value={groupBy} onChange={(e) => setGroupBy(e.target.value)}>{Object.entries(dimensions).map(([key, label]) => <option key={key} value={key}>Grupuj wg: {label.toLowerCase()}</option>)}</select>
        <label className="plan-check"><input type="checkbox" checked={hideClosed} onChange={(e) => setHideClosed(e.target.checked)} /> Ukryj zamknięte</label>
        {(stage || family || status || query || hideClosed) && <button type="button" className="button button-secondary" onClick={reset}>Wyczyść filtry</button>}
      </div>
      {groups.length ? <div className="admin-table-scroll" role="region" aria-label="Tabela pozycji planu" tabIndex={0}><table className="admin-table plan-table">
        <thead><tr><th scope="col">ID</th><th scope="col">Pozycja</th><th scope="col">{groupBy === "stage" ? "Rodzina" : "Etap"}</th><th scope="col">Status</th><th scope="col">Bloker / zależności</th></tr></thead>
        {groups.map(({ group, rows }) => <tbody key={group.id}>
          <tr className="admin-progress-section"><th scope="rowgroup" colSpan={5}>{group.name} <small className="plan-group-count">{count(rows, "zamkniete")}/{rows.length}</small></th></tr>
          {rows.map((item) => <tr key={item.id} className={item.status === "zamkniete" ? "plan-row-done" : undefined}>
            <th scope="row" className="plan-id">{item.id}</th>
            <td>{item.title}{item.priority && <span className={`plan-prio plan-prio-${item.priority}`}>{item.priority}</span>}
              {(item.flags ?? []).map((flag) => <span className="plan-flag" key={flag}>{flag}</span>)}
              {item.group && <small>{item.group}</small>}
              {item.note && <small>{item.note}</small>}</td>
            <td>{groupBy === "stage" ? familyName[item.family] : stageName[item.stage]}</td>
            <td><StatusPill status={item.status} /></td>
            <td>{item.blocker || (item.depends_on?.length ? "po: " + item.depends_on.map((d) => d).join(", ") : "—")}
              {item.blocker && item.depends_on?.length ? <small>po: {item.depends_on.join(", ")}</small> : null}</td>
          </tr>)}
        </tbody>)}
      </table></div> : <div className="admin-empty"><h3>Brak pozycji</h3><p>Zmień filtry, aby zobaczyć pozycje planu.</p></div>}
    </div>

    <div className="plan-columns">
      <div className="admin-panel"><div className="admin-panel-heading"><h3>Decyzje właściciela</h3><span>{openDecisions.length} otwartych</span></div>
        <ul className="plan-list">{openDecisions.map((d) => <li key={d.id}><strong>{d.id}</strong> {d.question}<small>{d.source === "UI" ? "program UI" : "plan"} · dotyczy: {d.blocks}{d.rec ? ` · rekomendacja: ${d.rec}` : ""}</small></li>)}</ul></div>
      <div className="admin-panel"><div className="admin-panel-heading"><h3>Blokery</h3><span>{openBlockers.length} otwartych</span></div>
        <ul className="plan-list">{openBlockers.map((b) => <li key={b.id}><strong>{b.id}</strong> {b.text}<small>blokuje: {b.blocks} · zdejmuje: {b.who}</small></li>)}</ul></div>
    </div>

    <div className="admin-panel"><div className="admin-panel-heading"><h3>Fale programu UI</h3><span>maks. 2 wątki równolegle</span></div>
      <ul className="plan-list">{[1, 2, 3, 4].map((wave) => <li key={wave}><strong>Fala {wave}</strong> {(data?.portions ?? []).filter((p) => p.wave === wave).map((p) => `porcja ${p.id} (${p.name})`).join(" ‖ ")}
        <small>{(data?.portions ?? []).filter((p) => p.wave === wave).map((p) => `${p.id}: ${p.goal}`).join(" · ")}</small></li>)}</ul></div>

    <div className="admin-panel"><div className="admin-panel-heading"><h3>Dziennik</h3><span>ostatnie wpisy</span></div>
      <ul className="plan-list">{(data?.log ?? []).map((entry, index) => <li key={`${entry.date}-${index}`}><strong>{entry.date}</strong> {entry.text}</li>)}</ul></div>
    <p className="admin-status">Zmiany statusów zapisuje się w sejfie (plan, Stan prac, Stan UI) i eksportuje skryptem; panel niczego nie modyfikuje.</p>
  </section>;
}
