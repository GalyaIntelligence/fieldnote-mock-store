import { useState } from "react";
import { useAction, useMutation, useQuery } from "convex/react";
import { api } from "../convex/_generated/api";
import { href, useApp } from "./lib";

/** Store admin: data counts, recent behavior events, simulated shoppers. */
export function Admin() {
  const stats = useQuery(api.stats.summary);
  const events = useQuery(api.events.recent, { limit: 40 }) ?? [];
  return (
    <div className="console">
      <div className="console-intro">
        <h1>Store admin</h1>
        <p className="muted">What the store holds and what shoppers are doing. Shopper ids are anonymous; no personal data is stored.</p>
      </div>

      <section className="status">
        <h3>Data</h3>
        {stats && (
          <table>
            <tbody>
              <tr><td>Products</td><td>{stats.products}</td></tr>
              <tr><td>Shoppers</td><td>{stats.shoppers.toLocaleString()} ({stats.simulatedShoppers.toLocaleString()} simulated)</td></tr>
              <tr><td>Events</td><td>{stats.events.toLocaleString()} · {Object.entries(stats.eventsByType).map(([k, n]) => `${k} ${n.toLocaleString()}`).join(", ")}</td></tr>
              <tr><td>Orders</td><td>{stats.orders.toLocaleString()}</td></tr>
            </tbody>
          </table>
        )}
      </section>

      <SimPanel />

      <section>
        <h3>Latest events</h3>
        <table className="log">
          <thead><tr><th>Time</th><th>Shopper</th><th>Event</th><th>Product</th></tr></thead>
          <tbody>
            {events.map((e) => (
              <tr key={e._id}>
                <td>{new Date(e.at).toLocaleString()}</td>
                <td><code>{e.shopperId}</code></td>
                <td>{e.type}</td>
                <td><a className="link" href={href.product(e.sku)}>{e.sku}</a></td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
    </div>
  );
}

function SimPanel() {
  const { shopperId, setShopper } = useApp();
  const data = useQuery(api.simulate.list, { limit: 50 });
  const run = useMutation(api.simulate.run);
  const runMany = useAction(api.simulate.runMany);
  const again = useMutation(api.simulate.returnVisit);
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);
  const fmt = (o: Record<string, number>) => Object.entries(o).map(([k, n]) => `${k} ${n}`).join(", ");
  const go = async (label: string, fn: () => Promise<string>) => {
    setBusy(true);
    setMsg(label + "…");
    try {
      setMsg(await fn());
    } catch (e) {
      setMsg(String(e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <section>
      <h3>Simulated shoppers</h3>
      <p className="muted">
        Each simulated shopper leans toward one style persona. <strong>Live</strong> shoppers browse now through the same code path as a real
        click. <strong>History</strong> shoppers get 1 to 3 sessions backdated over the last 30 days. Ongoing live traffic every 2 minutes:{" "}
        <strong>{data?.trafficOn ? "on" : "off"}</strong> (<code>npx convex env set SIMULATE_TRAFFIC on</code>).
      </p>
      <div className="actions">
        <button disabled={busy} onClick={() => go("Simulating", async () => { const r = await run({}); return `Live: ${r.created} shoppers, ${r.events} events.`; })}>
          Simulate 7 live shoppers
        </button>
        <button disabled={busy} onClick={() => go("Generating history", async () => { const r = await runMany({ count: 100 }); return `History: ${r.shoppers} shoppers, ${r.events} events, ${r.orders} orders.`; })}>
          Add 100 history shoppers
        </button>
        {msg && <span className="muted">{msg}</span>}
      </div>
      {data && data.shoppers.length > 0 && (
        <table className="log">
          <thead><tr><th>Shopper</th><th>Id</th><th>Persona</th><th>First seen</th><th>Events</th><th></th></tr></thead>
          <tbody>
            {data.shoppers.map((s) => (
              <tr key={s.shopperId} className={s.shopperId === shopperId ? "current" : ""}>
                <td>{s.label}</td>
                <td><code>{s.shopperId}</code></td>
                <td>{s.persona}</td>
                <td>{new Date(s.createdAt).toLocaleDateString()}</td>
                <td>{s.events} ({fmt(s.byType)})</td>
                <td className="row-actions">
                  <button onClick={() => { setShopper(s.shopperId); location.hash = href.home(); }}>Shop as</button>
                  <button onClick={() => again({ shopperId: s.shopperId })}>Return visit</button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </section>
  );
}
