import { useEffect, useMemo, useState } from "react";
import { useAction, useMutation, useQuery } from "convex/react";
import { api } from "../convex/_generated/api";
import { category, DEPARTMENTS, href, money, occasion, persona, Product, useApp } from "./lib";
import { HeartButton, ProductGrid, Rail, SourceBadge, useRanked } from "./components";

/* ================= Home ================= */
export function Home() {
  const { shopperId, signalVersion } = useApp();
  const homeFeed = useAction(api.ranking.homeFeed);
  const all = useQuery(api.catalog.list) ?? [];
  const events = useQuery(api.events.forShopper, { shopperId }) ?? [];
  const [picked, loading] = useRanked(() => homeFeed({ shopperId }), [shopperId, signalVersion]);

  const bySku = new Map(all.map((p) => [p.sku, p]));
  const recentlyViewed = [...new Set(events.filter((e) => e.type === "view").map((e) => e.sku))]
    .map((s) => bySku.get(s))
    .filter(Boolean) as Product[];
  const heroes = ["Dresses", "Outerwear", "Bags"].map((d) => all.find((p) => p.department === d)).filter(Boolean) as Product[];
  const personalized = picked?.source === "personalized";

  return (
    <>
      <section className="hero">
        <div className="hero-copy">
          <p className="eyebrow">The winter edit</p>
          <h1>Dressed for every invitation on the calendar.</h1>
          <p className="muted">Seventy-two pieces from the designers we keep coming back to. Cocktail dresses, sharp outerwear, and the accessories that finish them.</p>
          <div className="hero-cta">
            <a className="btn dark" href={href.department("Dresses")}>Shop dresses</a>
            <a className="btn" href={href.department("Outerwear")}>Shop outerwear</a>
          </div>
        </div>
        <div className="hero-art">
          {heroes.map((p, i) => (
            <a key={p.sku} href={href.product(p.sku)} className={`hero-img h${i}`}>
              <img src={p.images[0]} alt={p.name} />
            </a>
          ))}
        </div>
      </section>

      <Rail
        title={personalized ? "Picked for you" : "Our edit"}
        subtitle={personalized ? "Based on what you have viewed, saved and bagged." : "A piece from every department."}
        products={(picked?.products ?? all).slice(0, 16)}
        badge={<SourceBadge r={picked} loading={loading} />}
      />

      <section className="tiles">
        {DEPARTMENTS.map((d) => {
          const p = all.find((x) => x.department === d);
          return (
            <a key={d} className="tile" href={href.department(d)}>
              {p && <img src={p.images[0]} alt="" loading="lazy" />}
              <span>{d}</span>
            </a>
          );
        })}
      </section>

      {recentlyViewed.length > 0 && <Rail title="Recently viewed" products={recentlyViewed.slice(0, 12)} />}

      <Rail title="New in dresses" subtitle="Just landed for party season." products={all.filter((p) => p.department === "Dresses").slice(0, 12)} action={<a className="link" href={href.department("Dresses")}>Shop all</a>} />

      <section className="values">
        <div><strong>Free shipping and returns</strong><span>On every order, every time.</span></div>
        <div><strong>Designer edit</strong><span>A tight edit of contemporary labels.</span></div>
        <div><strong>Easy exchanges</strong><span>Swap a size within 30 days.</span></div>
      </section>

      <Rail title="Finish the look" subtitle="Bags and jewelry." products={all.filter((p) => p.department === "Bags" || p.department === "Jewelry")} />
    </>
  );
}

/* ================= Department ================= */
type Sort = "recommended" | "price_asc" | "price_desc" | "newest";
export function Department({ department }: { department: string }) {
  const { shopperId, signalVersion } = useApp();
  const rankDept = useAction(api.ranking.department);
  const [ranked, loading] = useRanked(() => rankDept({ shopperId, department }), [shopperId, department, signalVersion]);
  const [sort, setSort] = useState<Sort>("recommended");
  const [cats, setCats] = useState<string[]>([]);
  const [styles, setStyles] = useState<string[]>([]);
  const [colors, setColors] = useState<string[]>([]);
  useEffect(() => {
    setCats([]);
    setStyles([]);
    setColors([]);
  }, [department]);

  const base = ranked?.products ?? [];
  const facets = useMemo(() => {
    const count = (vals: string[]) => vals.reduce<Record<string, number>>((a, k) => ((a[k] = (a[k] ?? 0) + 1), a), {});
    return {
      cats: count(base.map((p) => p.category)),
      styles: count(base.flatMap((p) => p.personas)),
      colors: count(base.flatMap((p) => p.colors)),
    };
  }, [base]);

  let shown = base.filter(
    (p) =>
      (!cats.length || cats.includes(p.category)) &&
      (!styles.length || p.personas.some((s) => styles.includes(s))) &&
      (!colors.length || p.colors.some((c) => colors.includes(c))),
  );
  if (sort === "price_asc") shown = [...shown].sort((a, b) => a.priceCents - b.priceCents);
  if (sort === "price_desc") shown = [...shown].sort((a, b) => b.priceCents - a.priceCents);
  if (sort === "newest") shown = [...shown].sort((a, b) => a.rank - b.rank);

  const toggle = (list: string[], set: (x: string[]) => void, v: string) => set(list.includes(v) ? list.filter((x) => x !== v) : [...list, v]);
  const Facet = ({ title, data, list, set, label = (x: string) => x }: { title: string; data: Record<string, number>; list: string[]; set: (x: string[]) => void; label?: (x: string) => string }) =>
    Object.keys(data).length > 1 ? (
      <div className="facet">
        <h4>{title}</h4>
        {Object.entries(data).sort().map(([k, n]) => (
          <label key={k}>
            <input type="checkbox" checked={list.includes(k)} onChange={() => toggle(list, set, k)} /> {label(k)} <span className="muted">({n})</span>
          </label>
        ))}
      </div>
    ) : null;

  return (
    <div className="plp">
      <div className="crumbs"><a href={href.home()}>Home</a> / {department}</div>
      <div className="plp-head">
        <h1>{department}</h1>
        <div className="plp-tools">
          {sort === "recommended" && <SourceBadge r={ranked} loading={loading} />}
          <span className="muted">{shown.length} items</span>
          <select value={sort} onChange={(e) => setSort(e.target.value as Sort)}>
            <option value="recommended">Sort: Featured</option>
            <option value="newest">Sort: New arrivals</option>
            <option value="price_asc">Sort: Price, low to high</option>
            <option value="price_desc">Sort: Price, high to low</option>
          </select>
        </div>
      </div>
      <div className="plp-body">
        <aside className="filters">
          <Facet title="Category" data={facets.cats} list={cats} set={setCats} label={category} />
          <Facet title="Style" data={facets.styles} list={styles} set={setStyles} label={persona} />
          <Facet title="Color" data={facets.colors} list={colors} set={setColors} />
          {(cats.length > 0 || styles.length > 0 || colors.length > 0) && (
            <button className="link" onClick={() => { setCats([]); setStyles([]); setColors([]); }}>Clear filters</button>
          )}
        </aside>
        <div>{ranked ? <ProductGrid products={shown} /> : <p className="muted">Loading…</p>}</div>
      </div>
    </div>
  );
}

/* ================= Product ================= */
export function ProductPage({ sku }: { sku: string }) {
  const { shopperId, openBag, signalVersion } = useApp();
  const p = useQuery(api.catalog.get, { sku });
  const track = useMutation(api.events.track);
  const addToCart = useMutation(api.cart.add);
  const similarAction = useAction(api.ranking.similar);
  const [img, setImg] = useState(0);
  const [size, setSize] = useState<string | undefined>();
  const [warn, setWarn] = useState("");
  const [similar, loading] = useRanked(() => similarAction({ shopperId, sku }), [shopperId, sku, signalVersion]);

  useEffect(() => {
    setImg(0);
    setSize(undefined);
    setWarn("");
    track({ shopperId, sku, type: "view" }).catch(() => {});
  }, [sku, shopperId, track]);

  if (p === undefined) return <p className="pad muted">Loading…</p>;
  if (p === null) return <p className="pad">Product not found. <a href={href.home()}>Back to home</a></p>;
  const oneSize = p.sizes.length <= 1;

  return (
    <>
      <div className="pdp">
        <div className="crumbs"><a href={href.home()}>Home</a> / <a href={href.department(p.department)}>{p.department}</a> / {p.name}</div>
        <div className="pdp-body">
          <div className="gallery">
            <div className="thumbs">
              {p.images.map((src, i) => (
                <button key={src} className={i === img ? "on" : ""} onClick={() => setImg(i)}>
                  <img src={src} alt="" />
                </button>
              ))}
            </div>
            <div className="main-img"><img src={p.images[img]} alt={`${p.designer} ${p.name}`} /></div>
          </div>
          <div className="buybox">
            <div className="pdesigner big">{p.designer}</div>
            <h1>{p.name}</h1>
            <div className="price">{money(p.priceCents)}</div>
            <div className="chips">
              {p.personas.map((x) => <span key={x} className="chip">{persona(x)}</span>)}
              {p.occasions.map((x) => <span key={x} className="chip">{occasion(x)}</span>)}
            </div>
            {!oneSize && (
              <div className="sizes">
                <div className="label">Size {size && <span className="muted">· {size}</span>}</div>
                <div className="size-grid">
                  {p.sizes.map((s) => (
                    <button key={s} className={size === s ? "on" : ""} onClick={() => { setSize(s); setWarn(""); }}>{s}</button>
                  ))}
                </div>
              </div>
            )}
            {warn && <p className="warn">{warn}</p>}
            <div className="buy-row">
              <button
                className="btn dark wide"
                onClick={async () => {
                  if (!oneSize && !size) return setWarn("Select a size first.");
                  await addToCart({ shopperId, sku: p.sku, size: oneSize ? p.sizes[0] : size });
                  openBag();
                }}
              >
                Add to bag
              </button>
              <HeartButton sku={p.sku} className="btn icon heart-lg" />
            </div>
            <p className="muted small">Free shipping and returns. Demo store: no payment is taken.</p>
            <details open><summary>Stylist notes</summary><p>{p.description}</p></details>
            {p.details && <details><summary>Product details</summary><p>{p.details}</p></details>}
            <details><summary>Shipping and returns</summary><p>Ships in 2 to 4 business days. Free returns within 30 days.</p></details>
          </div>
        </div>
      </div>
      {similar && similar.products.length > 0 && (
        <Rail title="You may also like" products={similar.products} badge={<SourceBadge r={similar} loading={loading} />} />
      )}
    </>
  );
}

/* ================= Search ================= */
export function SearchPage({ q }: { q: string }) {
  const { shopperId, signalVersion } = useApp();
  const search = useAction(api.ranking.search);
  const [r, loading] = useRanked(() => search({ shopperId, q }), [shopperId, q, signalVersion]);
  return (
    <div className="plp">
      <div className="plp-head">
        <h1>Results for “{q}”</h1>
        <div className="plp-tools">
          <SourceBadge r={r} loading={loading} />
          <span className="muted">{r?.products.length ?? 0} items</span>
        </div>
      </div>
      {r && r.products.length === 0 && <p className="muted">No matches. Try “silk”, “blazer”, “gold” or “black”.</p>}
      {r && <ProductGrid products={r.products} />}
    </div>
  );
}

/* ================= Favorites ================= */
export function FavoritesPage() {
  const { shopperId } = useApp();
  const favs = useQuery(api.favorites.list, { shopperId }) ?? [];
  const all = useQuery(api.catalog.list) ?? [];
  const bySku = new Map(all.map((p) => [p.sku, p]));
  const items = favs.map((f) => bySku.get(f.sku)).filter(Boolean) as Product[];
  return (
    <div className="plp">
      <div className="plp-head"><h1>Favorites</h1><span className="muted">{items.length} saved</span></div>
      {items.length === 0 ? <p className="muted">Tap the heart on any piece to save it here.</p> : <ProductGrid products={items} />}
    </div>
  );
}

/* ================= Checkout ================= */
export function CheckoutPage() {
  const { shopperId } = useApp();
  const items = useQuery(api.cart.get, { shopperId }) ?? [];
  const all = useQuery(api.catalog.list) ?? [];
  const checkout = useMutation(api.cart.checkout);
  const [busy, setBusy] = useState(false);
  const bySku = new Map(all.map((p) => [p.sku, p]));
  const subtotal = items.reduce((s, i) => s + i.qty * (bySku.get(i.sku)?.priceCents ?? 0), 0);
  return (
    <div className="checkout">
      <div>
        <h1>Checkout</h1>
        <div className="notice">
          This is a demo checkout. No payment is taken and no name, address or email is collected. Placing the order records
          one <code>purchase</code> event per item.
        </div>
        <h3>Shipping</h3>
        <p className="muted">Standard shipping, free. Arrives in 2 to 4 business days.</p>
      </div>
      <aside className="summary">
        <h3>Order summary</h3>
        {items.map((i) => {
          const p = bySku.get(i.sku);
          return p ? (
            <div key={i.sku + i.size} className="sline">
              <img src={p.images[0]} alt="" />
              <div><div className="pdesigner">{p.designer}</div><div>{p.name}</div><div className="muted small">{i.size ?? "One size"} · Qty {i.qty}</div></div>
              <div>{money(p.priceCents * i.qty)}</div>
            </div>
          ) : null;
        })}
        <div className="sline total"><span>Subtotal</span><span>{money(subtotal)}</span></div>
        <div className="sline"><span>Shipping</span><span>Free</span></div>
        <div className="sline total"><strong>Total</strong><strong>{money(subtotal)}</strong></div>
        <button
          className="btn dark wide"
          disabled={!items.length || busy}
          onClick={async () => {
            setBusy(true);
            try {
              const r = await checkout({ shopperId });
              location.hash = href.order(r.orderNumber);
            } finally {
              setBusy(false);
            }
          }}
        >
          {busy ? "Placing order…" : "Place order"}
        </button>
      </aside>
    </div>
  );
}

export function OrderPage({ number }: { number: string }) {
  return (
    <div className="order-done">
      <p className="eyebrow">Order confirmed</p>
      <h1>Thank you. Order {number} is on its way.</h1>
      <div className="hero-cta">
        <a className="btn dark" href={href.home()}>Keep shopping</a>
      </div>
    </div>
  );
}
