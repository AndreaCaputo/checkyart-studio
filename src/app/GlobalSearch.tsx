import {
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
} from "react";
import { createPortal } from "react-dom";
import { useNavigate } from "react-router-dom";
import { useLiveQuery } from "dexie-react-hooks";
import { Search, X } from "lucide-react";
import { db } from "@/db/db";
import { useT } from "@/i18n";
import { flattenGroups, searchAll, type SearchInput } from "@/lib/search";
import { useDismiss } from "./useDismiss";

async function loadSearchData(): Promise<SearchInput> {
  const [orders, clients, assets, services] = await Promise.all([
    db.orders.toArray(),
    db.clients.toArray(),
    db.catalogItems.toArray(),
    db.services.toArray(),
  ]);
  return { orders, clients, assets, services };
}

/**
 * Global search combobox. `variant="overlay"` is the full-width mobile version
 * (results always inline, autofocus, Esc calls onClose).
 */
export function GlobalSearch({
  variant = "bar",
  onClose,
}: {
  variant?: "bar" | "overlay";
  onClose?: () => void;
}) {
  const { t } = useT();
  const overlay = variant === "overlay";
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const navigate = useNavigate();
  const ref = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const listId = useId();

  // Data loads only while searching; live updates keep results fresh.
  const enabled = query.trim().length > 0;
  const data = useLiveQuery(
    () => (enabled ? loadSearchData() : undefined),
    [enabled],
  );
  const groups = useMemo(
    () => (data ? searchAll(query, data) : []),
    [query, data],
  );
  const flat = useMemo(() => flattenGroups(groups), [groups]);
  const showResults = (open || overlay) && enabled;

  useEffect(() => setActive(0), [query]);
  useEffect(() => {
    if (overlay) inputRef.current?.focus();
  }, [overlay]);

  const close = useCallback(() => setOpen(false), []);
  useDismiss(ref, open && !overlay, close);

  function go(href: string) {
    setQuery("");
    setOpen(false);
    inputRef.current?.blur();
    navigate(href);
    onClose?.();
  }

  function onKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setOpen(true);
      if (flat.length) setActive((a) => (a + 1) % flat.length);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      if (flat.length) setActive((a) => (a - 1 + flat.length) % flat.length);
    } else if (e.key === "Enter") {
      const r = flat[active];
      if (r) {
        e.preventDefault();
        go(r.href);
      }
    } else if (e.key === "Escape") {
      e.preventDefault();
      e.stopPropagation();
      if (overlay) onClose?.();
      else if (open && query) setOpen(false);
      else {
        setQuery("");
        inputRef.current?.blur();
      }
    }
  }

  const optionId = (i: number) => `${listId}-opt-${i}`;
  let index = -1;

  return (
    <div ref={ref} className={`relative w-full ${overlay ? "" : "max-w-md"}`}>
      <label className="relative block">
        <span className="sr-only">{t("app.search.label")}</span>
        <Search
          className="pointer-events-none absolute left-4 top-1/2 size-4 -translate-y-1/2 text-ink-soft"
          aria-hidden
        />
        <input
          ref={inputRef}
          type="search"
          role="combobox"
          aria-expanded={showResults}
          aria-controls={listId}
          aria-autocomplete="list"
          aria-activedescendant={
            showResults && flat[active] ? optionId(active) : undefined
          }
          autoComplete="off"
          spellCheck={false}
          value={query}
          placeholder={t("app.search.placeholder")}
          onChange={(e) => {
            setQuery(e.target.value);
            setOpen(true);
          }}
          onFocus={() => setOpen(true)}
          onKeyDown={onKeyDown}
          className="w-full min-h-11 rounded-full border border-line bg-surface pl-10 pr-10 text-sm text-ink placeholder:text-ink-soft/80 focus:border-soft-purple focus:outline-none focus-visible:outline-2 focus-visible:outline-deep-purple [&::-webkit-search-cancel-button]:hidden"
        />
        {query && (
          <button
            type="button"
            onClick={() => {
              setQuery("");
              inputRef.current?.focus();
            }}
            aria-label={t("app.search.clear")}
            className="absolute right-1 top-1/2 -translate-y-1/2 grid place-items-center size-9 rounded-full text-ink-soft hover:bg-lavender-light"
          >
            <X className="size-4" />
          </button>
        )}
      </label>

      {showResults && (
        <div
          id={listId}
          role="listbox"
          aria-label={t("app.search.results")}
          className={
            overlay
              ? "mt-3 max-h-[calc(100dvh-7rem)] overflow-y-auto"
              : "card absolute left-0 right-0 top-full mt-2 max-h-[70vh] overflow-y-auto p-2 z-40"
          }
        >
          {!data ? (
            <p className="px-3 py-3 text-sm text-ink-soft">{t("app.search.searching")}</p>
          ) : groups.length === 0 ? (
            <p className="px-3 py-3 text-sm text-ink-soft">
              {t("app.search.noResults", { query: query.trim() })}
            </p>
          ) : (
            groups.map((g) => (
              <div
                key={g.key}
                role="group"
                aria-label={g.label}
                className="py-1"
              >
                <p className="px-3 pt-1 pb-1 text-[11px] font-bold uppercase tracking-wider text-ink-soft">
                  {g.label}
                </p>
                {g.results.map((r) => {
                  index += 1;
                  const i = index;
                  const isActive = i === active;
                  return (
                    <div
                      key={`${g.key}-${r.id}`}
                      id={optionId(i)}
                      role="option"
                      aria-selected={isActive}
                      onPointerDown={(e) => e.preventDefault()}
                      onPointerMove={() => setActive(i)}
                      onClick={() => go(r.href)}
                      className={`flex min-h-11 cursor-pointer flex-col justify-center rounded-xl px-3 py-1.5 ${
                        isActive ? "bg-lavender-light" : ""
                      }`}
                    >
                      <span className="text-sm font-semibold text-ink truncate">
                        {r.title}
                      </span>
                      {r.subtitle && (
                        <span className="text-xs text-ink-soft truncate">
                          {r.subtitle}
                        </span>
                      )}
                    </div>
                  );
                })}
              </div>
            ))
          )}
        </div>
      )}
    </div>
  );
}

/** <768px: icon button that opens the search as a full-width overlay. */
export function MobileSearchButton() {
  const { t } = useT();
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label={t("app.search.label")}
        className="grid place-items-center size-11 rounded-full text-ink-soft hover:bg-lavender-light hover:text-ink"
      >
        <Search className="size-5" />
      </button>
      {open &&
        // Portal: the header's backdrop-filter would otherwise trap this fixed overlay.
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-label={t("app.search.label")}
            className="fixed inset-0 z-50 bg-canvas backdrop-blur-md px-4 pt-3"
          >
            <div className="flex items-center gap-2">
              <div className="min-w-0 flex-1">
                <GlobalSearch
                  variant="overlay"
                  onClose={() => setOpen(false)}
                />
              </div>
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label={t("app.search.close")}
                className="grid place-items-center size-11 shrink-0 rounded-full text-ink-soft hover:bg-lavender-light"
              >
                <X className="size-5" />
              </button>
            </div>
          </div>,
          document.body,
        )}
    </>
  );
}
