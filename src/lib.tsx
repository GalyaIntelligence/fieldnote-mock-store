import { createContext, useContext, useEffect, useState } from "react";
import type { Doc } from "../convex/_generated/dataModel";

export type Product = Doc<"products">;
/** Mirrors convex/ranking.ts. "personalized" is reserved for an integration to return. */
export type Ranked = { products: Product[]; source: "store" | "personalized" };

export const DEPARTMENTS = ["Dresses", "Tops", "Bottoms", "Jumpsuits", "Outerwear", "Bags", "Jewelry"] as const;

const PERSONAS: Record<string, string> = {
  BohoChic: "Boho chic",
  CasualLaidBack: "Casual",
  ClassicPreppy: "Classic",
  Eclectic: "Eclectic",
  Edgy: "Edgy",
  FeminineRomantic: "Romantic",
  Minimalist: "Minimalist",
};
export const persona = (p: string) => PERSONAS[p] ?? p;

const CATEGORIES: Record<string, string> = {
  CasualDresses: "Day dresses",
  CocktailDresses: "Cocktail dresses",
  Gowns: "Gowns",
  JeansDenim: "Denim",
};
export const category = (c: string) => CATEGORIES[c] ?? c.replace(/([a-z])([A-Z])/g, "$1 $2");

export const occasion = (o: string) => {
  const s = o.replace(/([a-z])([A-Z])/g, "$1 $2").toLowerCase();
  return s.charAt(0).toUpperCase() + s.slice(1);
};

export const money = (c: number) =>
  "$" + (c / 100).toLocaleString("en-US", { minimumFractionDigits: c % 100 ? 2 : 0, maximumFractionDigits: 2 });

/* ---------- shopper id (anonymous, browser only) ---------- */
const SHOPPER_KEY = "fieldnote_shopper_id";
function newShopperId() {
  const bytes = crypto.getRandomValues(new Uint8Array(12));
  return "shp_" + Array.from(bytes, (b) => (b % 36).toString(36)).join("");
}
export function useShopperState(): [string, () => void, (id: string) => void] {
  const [id, setId] = useState(() => {
    const existing = localStorage.getItem(SHOPPER_KEY);
    if (existing) return existing;
    const fresh = newShopperId();
    localStorage.setItem(SHOPPER_KEY, fresh);
    return fresh;
  });
  const reset = () => {
    const fresh = newShopperId();
    localStorage.setItem(SHOPPER_KEY, fresh);
    setId(fresh);
  };
  const set = (next: string) => {
    localStorage.setItem(SHOPPER_KEY, next);
    setId(next);
  };
  return [id, reset, set];
}

/* ---------- hash router ---------- */
export type Route =
  | { name: "home" }
  | { name: "department"; department: string }
  | { name: "product"; sku: string }
  | { name: "search"; q: string }
  | { name: "favorites" }
  | { name: "checkout" }
  | { name: "order"; number: string }
  | { name: "admin" };

export function parseRoute(hash: string): Route {
  const [path, qs] = hash.replace(/^#/, "").split("?");
  const parts = path.split("/").filter(Boolean).map(decodeURIComponent);
  const params = new URLSearchParams(qs ?? "");
  switch (parts[0]) {
    case "d": return { name: "department", department: parts[1] ?? "Dresses" };
    case "p": return { name: "product", sku: parts[1] ?? "" };
    case "search": return { name: "search", q: params.get("q") ?? "" };
    case "favorites": return { name: "favorites" };
    case "checkout": return { name: "checkout" };
    case "order": return { name: "order", number: parts[1] ?? "" };
    case "admin": return { name: "admin" };
    default: return { name: "home" };
  }
}
export function useRoute(): Route {
  const [route, setRoute] = useState(() => parseRoute(location.hash));
  useEffect(() => {
    const on = () => {
      setRoute(parseRoute(location.hash));
      window.scrollTo(0, 0);
    };
    window.addEventListener("hashchange", on);
    return () => window.removeEventListener("hashchange", on);
  }, []);
  return route;
}
export const href = {
  home: () => "#/",
  department: (d: string) => `#/d/${encodeURIComponent(d)}`,
  product: (sku: string) => `#/p/${encodeURIComponent(sku)}`,
  search: (q: string) => `#/search?q=${encodeURIComponent(q)}`,
  favorites: () => "#/favorites",
  checkout: () => "#/checkout",
  order: (n: string) => `#/order/${encodeURIComponent(n)}`,
  admin: () => "#/admin",
};

/* ---------- app context ---------- */
type Ctx = { shopperId: string; resetShopper: () => void; setShopper: (id: string) => void; openBag: () => void; signalVersion: number };
export const AppCtx = createContext<Ctx>(null as unknown as Ctx);
export const useApp = () => useContext(AppCtx);
