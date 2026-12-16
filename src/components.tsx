import { useEffect, useState } from "react";
import { useMutation, useQuery } from "convex/react";
import { api } from "../convex/_generated/api";
import { href, money, Product, Ranked, useApp } from "./lib";

/* ---------- icons ---------- */
const svg = { width: 20, height: 20, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 1.5, strokeLinecap: "round" as const, strokeLinejoin: "round" as const };
export const HeartIcon = ({ filled = false }: { filled?: boolean }) => (
  <svg {...svg} fill={filled ? "currentColor" : "none"}><path d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1-1.1a5.5 5.5 0 0 0-7.8 7.8l1 1.1L12 21l7.8-7.5 1-1.1a5.5 5.5 0 0 0 0-7.8z" /></svg>
);
export const BagIcon = () => (
  <svg {...svg}><path d="M6 7h12l1 14H5L6 7z" /><path d="M9 7a3 3 0 0 1 6 0" /></svg>
);
export const SearchIcon = () => (
  <svg {...svg}><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></svg>
);

/* ---------- heart button ---------- */
export function HeartButton({ sku, className = "heart" }: { sku: string; className?: string }) {
  const { shopperId } = useApp();
  const favorites = useQuery(api.favorites.list, { shopperId }) ?? [];
  const toggle = useMutation(api.favorites.toggle);
  const on = favorites.some((f) => f.sku === sku);
  return (
    <button
      className={className + (on ? " on" : "")}
      aria-label={on ? "Remove from favorites" : "Add to favorites"}
      onClick={(e) => {
        e.preventDefault();
        e.stopPropagation();
        toggle({ shopperId, sku });
      }}
    >
      <HeartIcon filled={on} />
    </button>
  );
}

/* ---------- product card ---------- */
export function ProductCard({ p }: { p: Product }) {
  return (
    <a className="pcard" href={href.product(p.sku)}>
      <div className="pimg">
        <img src={p.images[0]} alt={`${p.designer} ${p.name}`} loading="lazy" />
        {p.images[1] && <img className="alt" src={p.images[1]} alt="" loading="lazy" />}
        <HeartButton sku={p.sku} />
      </div>
      <div className="pdesigner">{p.designer}</div>
      <div className="pname">{p.name}</div>
      <div className="pprice">{money(p.priceCents)}</div>
    </a>
  );
}

export function ProductGrid({ products }: { products: Product[] }) {
  return (
    <div className="pgrid">
      {products.map((p) => (
        <ProductCard key={p.sku} p={p} />
      ))}
    </div>
  );
}

export function Rail({ title, subtitle, products, badge, action }: { title: string; subtitle?: string; products: Product[]; badge?: React.ReactNode; action?: React.ReactNode }) {
  return (
    <section className="rail">
      <div className="rail-head">
        <div>
          <h2>{title}</h2>
          {subtitle && <p className="muted">{subtitle}</p>}
        </div>
        <div className="rail-meta">{badge}{action}</div>
      </div>
      <div className="rail-track">
        {products.map((p) => (
          <ProductCard key={p.sku} p={p} />
        ))}
      </div>
    </section>
  );
}

/** Shown only when a ranking action returns source "personalized". The store itself never does. */
export function SourceBadge({ r, loading }: { r: Ranked | null; loading?: boolean }) {
  if (!r || r.source !== "personalized") return null;
  return (
    <span className="gbadge on">
      <span className="dot" /> Personalized for you{loading ? " · updating" : ""}
    </span>
  );
}

/** Runs a ranking action and re-runs it when its inputs or the shopper's signals change. */
export function useRanked(run: () => Promise<Ranked>, deps: unknown[]): [Ranked | null, boolean] {
  const [r, setR] = useState<Ranked | null>(null);
  const [loading, setLoading] = useState(false);
  useEffect(() => {
    let live = true;
    setLoading(true);
    run()
      .then((x) => live && setR(x))
      .finally(() => live && setLoading(false));
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
  return [r, loading];
}
