import { useEffect, useState } from "react";
import { useMutation, useQuery } from "convex/react";
import { api } from "../convex/_generated/api";
import { AppCtx, DEPARTMENTS, href, money, useApp, useRoute, useShopperState } from "./lib";
import { BagIcon, HeartIcon, SearchIcon } from "./components";
import { CheckoutPage, Department, FavoritesPage, Home, OrderPage, ProductPage, SearchPage } from "./pages";
import { Admin } from "./Admin";

export default function App() {
  const [shopperId, resetShopper, setShopper] = useShopperState();
  const route = useRoute();
  const [bagOpen, setBagOpen] = useState(false);
  const seed = useMutation(api.catalog.seed);
  const ensure = useMutation(api.shoppers.ensure);
  const events = useQuery(api.events.forShopper, { shopperId }) ?? [];
  // Bumps whenever this shopper creates a new signal, so personalized rows re-rank.
  const signalVersion = events[0]?.at ?? 0;

  useEffect(() => setBagOpen(false), [route]);

  useEffect(() => {
    seed({}).then(() => ensure({ shopperId }));
  }, [shopperId, seed, ensure]);

  return (
    <AppCtx.Provider value={{ shopperId, resetShopper, setShopper, openBag: () => setBagOpen(true), signalVersion }}>
      <PromoBar />
      <Header />
      <main className="page">
        {route.name === "home" && <Home />}
        {route.name === "department" && <Department department={route.department} />}
        {route.name === "product" && <ProductPage sku={route.sku} />}
        {route.name === "search" && <SearchPage q={route.q} />}
        {route.name === "favorites" && <FavoritesPage />}
        {route.name === "checkout" && <CheckoutPage />}
        {route.name === "order" && <OrderPage number={route.number} />}
        {route.name === "admin" && <Admin />}
      </main>
      <Footer />
      <BagDrawer open={bagOpen} onClose={() => setBagOpen(false)} />
    </AppCtx.Provider>
  );
}

function PromoBar() {
  return (
    <div className="promo">
      Free shipping and returns on every order. <span className="muted-light">Demo store: no payment is taken.</span>
    </div>
  );
}

function Header() {
  const { shopperId, resetShopper, openBag } = useApp();
  const shopper = useQuery(api.shoppers.get, { shopperId });
  const favs = useQuery(api.favorites.list, { shopperId }) ?? [];
  const cart = useQuery(api.cart.get, { shopperId }) ?? [];
  const [q, setQ] = useState("");
  const bagCount = cart.reduce((s, i) => s + i.qty, 0);
  return (
    <header className="site-header">
      <div className="hdr-row">
        <form
          className="hdr-search"
          onSubmit={(e) => {
            e.preventDefault();
            if (q.trim()) location.hash = href.search(q.trim());
          }}
        >
          <SearchIcon />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search dresses, designers, colors" />
        </form>
        <a className="wordmark" href={href.home()}>FIELDNOTE</a>
        <div className="hdr-icons">
          <span className="shopper" title="Anonymous shopper id">
            {shopper?.label ?? "…"}
            <button className="link small" onClick={resetShopper}>new</button>
          </span>
          <a href={href.favorites()} className="icon-btn" aria-label="Favorites">
            <HeartIcon />{favs.length > 0 && <span className="count">{favs.length}</span>}
          </a>
          <button className="icon-btn" onClick={openBag} aria-label="Bag">
            <BagIcon />{bagCount > 0 && <span className="count">{bagCount}</span>}
          </button>
        </div>
      </div>
      <nav className="hdr-nav">
        <a href={href.home()}>New arrivals</a>
        {DEPARTMENTS.map((d) => (
          <a key={d} href={href.department(d)}>{d}</a>
        ))}
      </nav>
    </header>
  );
}

function BagDrawer({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { shopperId } = useApp();
  const items = useQuery(api.cart.get, { shopperId }) ?? [];
  const all = useQuery(api.catalog.list) ?? [];
  const setQty = useMutation(api.cart.setQty);
  const bySku = new Map(all.map((p) => [p.sku, p]));
  const subtotal = items.reduce((s, i) => s + i.qty * (bySku.get(i.sku)?.priceCents ?? 0), 0);
  return (
    <>
      <div className={"scrim" + (open ? " show" : "")} onClick={onClose} />
      <aside className={"drawer" + (open ? " open" : "")} aria-hidden={!open}>
        <div className="drawer-head">
          <h3>Your bag</h3>
          <button className="link" onClick={onClose}>Close</button>
        </div>
        {items.length === 0 && <p className="muted pad">Your bag is empty.</p>}
        <div className="drawer-lines">
          {items.map((i) => {
            const p = bySku.get(i.sku);
            if (!p) return null;
            return (
              <div key={i.sku + i.size} className="sline">
                <img src={p.images[0]} alt="" />
                <div>
                  <div className="pdesigner">{p.designer}</div>
                  <a href={href.product(p.sku)} onClick={onClose}>{p.name}</a>
                  <div className="muted small">{i.size ?? "One size"}</div>
                  <div className="qty">
                    <button onClick={() => setQty({ shopperId, sku: i.sku, size: i.size, qty: i.qty - 1 })}>−</button>
                    <span>{i.qty}</span>
                    <button onClick={() => setQty({ shopperId, sku: i.sku, size: i.size, qty: i.qty + 1 })}>+</button>
                  </div>
                </div>
                <div>{money(p.priceCents * i.qty)}</div>
              </div>
            );
          })}
        </div>
        {items.length > 0 && (
          <div className="drawer-foot">
            <div className="sline total"><strong>Subtotal</strong><strong>{money(subtotal)}</strong></div>
            <a className="btn dark wide" href={href.checkout()} onClick={onClose}>Checkout</a>
          </div>
        )}
      </aside>
    </>
  );
}

function Footer() {
  return (
    <footer className="site-footer">
      <div className="wordmark small">FIELDNOTE</div>
      <p className="muted">
        Fieldnote is a mock store for integration testing. Product data is a small subset of a public Rent the Runway catalog scrape,
        used for local testing only. No payments, no personal data. <a className="link" href={href.admin()}>Store admin</a>
      </p>
    </footer>
  );
}
