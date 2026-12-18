import { useTranslation, hindiLabel } from "../i18n/locale";
import { useEffect, useId, useRef, useState, type ComponentProps, type ReactNode } from "react";
import {
  ArrowDownUp,
  Check,
  ChevronLeft,
  ChevronRight,
  CircleAlert,
  Inbox,
  LoaderCircle,
  Search,
  X,
  type LucideIcon,
} from "lucide-react";

type Tone = "success" | "warning" | "danger" | "info" | "neutral";
type Content = { children: ReactNode };
export function Button({
  variant = "primary",
  busy = false,
  className = "",
  children,
  ...props
}: ComponentProps<"button"> & {
  variant?: "primary" | "secondary" | "ghost" | "danger";
  busy?: boolean;
}) {
  return (
    <button
      type="button"
      {...props}
      disabled={busy || props.disabled}
      aria-busy={busy}
      className={["btn", variant, className].join(" ")}
    >
      {busy && <LoaderCircle className="animate-spin" aria-hidden />}
      {children}
    </button>
  );
}
export function Input({
  label,
  error,
  icon: Icon,
  suffix,
  ...props
}: ComponentProps<"input"> & { label: string; error?: string; icon?: LucideIcon; suffix?: ReactNode }) {
  const id = useId();
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <div className="control">
        {Icon && <Icon aria-hidden />}
        <input
          {...props}
          id={id}
          aria-invalid={!!error}
          aria-describedby={error ? id + "-error" : props["aria-describedby"]}
        />
        {suffix}
      </div>
      {error && (
        <span role="alert" className="field-error" id={id + "-error"}>
          {error}
        </span>
      )}
    </div>
  );
}
export function Select({ label, children, ...props }: ComponentProps<"select"> & { label: string }) {
  return (
    <label className="field">
      {label}
      <select {...props}>{children}</select>
    </label>
  );
}
export function Card({ className = "", ...props }: ComponentProps<"section">) {
  return <section {...props} className={"card " + className} />;
}
export function Badge({ tone = "neutral", children }: Content & { tone?: Tone }) {
  return <span className={"badge " + tone}>{children}</span>;
}
export function Tabs<T extends string>({
  options,
  value,
  onChange,
  label,
  disabled,
}: {
  options: readonly (readonly [T, string])[];
  value: T;
  onChange: (v: T) => void;
  label: string;
  disabled?: boolean;
}) {
  return (
    <div className="switch-tabs" role="group" aria-label={label}>
      {options.map(([v, text]) => (
        <button
          type="button"
          key={v}
          disabled={disabled}
          onClick={() => onChange(v)}
          aria-pressed={v === value}
        >
          {text}
        </button>
      ))}
    </div>
  );
}
export function Stepper({ steps, current }: { steps: string[]; current: number }) {
  return (
    <ol className="steps">
      {steps.map((s, i) => (
        <li
          key={s}
          aria-current={i === current ? "step" : undefined}
          className={i <= current ? "done" : ""}
        >
          <span>{i < current ? <Check size={14} /> : i + 1}</span>
          {s}
        </li>
      ))}
    </ol>
  );
}
export function Stat({
  label,
  value,
  icon: Icon,
  tone = "success",
  hint,
}: {
  label: string;
  value: ReactNode;
  icon: LucideIcon;
  tone?: Tone;
  hint?: string;
}) {
  return (
    <div className="card stat">
      <div className={"stamp " + tone}>
        <Icon aria-hidden />
      </div>
      <span>{label}</span>
      <strong>{value}</strong>
      {hint && <small>{hint}</small>}
    </div>
  );
}
export function EmptyState({
  title,
  children,
  icon: Icon = Inbox,
}: Content & { title: string; icon?: LucideIcon }) {
  return (
    <div className="empty">
      <Icon aria-hidden />
      <strong>{title}</strong>
      <div>{children}</div>
    </div>
  );
}
export function Skeleton() {
  const translate = useTranslation();
  return (
    <div role="status" className="skeleton" aria-label={translate("Loading", "लोड हो रहा है")}>
      <span />
      <span />
      <span />
    </div>
  );
}
export function Toast({
  children,
  tone = "success",
  onClose,
}: Content & { tone?: Tone; onClose?: () => void }) {
  const translate = useTranslation();
  const Icon = tone === "success" ? Check : CircleAlert;
  return (
    <div
      className={"notice " + tone + (onClose ? " floating" : "")}
      role={tone === "danger" ? "alert" : "status"}
    >
      <Icon size={18} aria-hidden />
      <div>{children}</div>
      {onClose && (
        <button type="button" aria-label={translate("Dismiss", "हटाएँ")} onClick={onClose}>
          <X size={18} />
        </button>
      )}
    </div>
  );
}
type DialogProps = Content & { title: string; onClose: () => void; drawer?: boolean };
export function Modal({ children, title, onClose, drawer }: DialogProps) {
  const translate = useTranslation();
  const ref = useRef<HTMLDialogElement>(null),
    id = useId();
  useEffect(() => {
    const d = ref.current!;
    d.showModal();
    return () => d.close();
  }, []);
  return (
    <dialog
      ref={ref}
      className={drawer ? "drawer" : ""}
      aria-labelledby={id}
      onCancel={onClose}
      onClick={(e) => {
        if (e.target === ref.current) onClose();
      }}
    >
      <div className="dialog-body">
        <div className="row">
          <h2 id={id}>{title}</h2>
          <Button variant="ghost" aria-label={translate("Close", "बंद करें")} onClick={onClose}>
            <X />
          </Button>
        </div>
        {children}
      </div>
    </dialog>
  );
}
export function Drawer(props: DialogProps) {
  return <Modal {...props} drawer />;
}
export function Confirm({
  children,
  title,
  detail,
  onConfirm,
  variant = "danger",
  disabled,
}: Content & {
  title: string;
  detail: string;
  onConfirm: () => void;
  variant?: ComponentProps<typeof Button>["variant"];
  disabled?: boolean;
}) {
  const translate = useTranslation();
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button disabled={disabled} variant={variant} onClick={() => setOpen(true)}>
        {children}
      </Button>
      {open && (
        <Modal title={title} onClose={() => setOpen(false)}>
          <p>{detail}</p>
          <div className="row">
            <Button variant="secondary" onClick={() => setOpen(false)}>
              {translate("Cancel", "रद्द करें")}
            </Button>
            <Button
              variant={variant}
              onClick={() => {
                setOpen(false);
                onConfirm();
              }}
            >
              {translate("Confirm", "पुष्टि करें")}
            </Button>
          </div>
        </Modal>
      )}
    </>
  );
}
export function Chart({ title, entries }: { title: string; entries: [string, number][] }) {
  const max = Math.max(1, ...entries.map(([, n]) => n));
  return (
    <figure className="chart">
      <figcaption>{title}</figcaption>
      {entries.map(([label, n]) => (
        <div key={label}>
          <span>{label}</span>
          <div>
            <i style={{ width: (n / max) * 100 + "%" }} />
          </div>
          <b>{n.toLocaleString("en-IN")}</b>
        </div>
      ))}
    </figure>
  );
}
export function Table<T extends { id: string }>({
  rows,
  columns,
  filter,
  empty,
  title,
}: {
  rows: T[];
  columns: { label: string; value: (item: T) => string | number; render?: (item: T) => ReactNode }[];
  filter?: (item: T) => string;
  empty: string;
  title: string;
}) {
  const translate = useTranslation();
  const [q, setQ] = useState(""),
    [category, setCategory] = useState(""),
    [sort, setSort] = useState(-1),
    [asc, setAsc] = useState(true),
    [page, setPage] = useState(0);
  const result = rows.filter(
    (item) =>
      (!category || filter?.(item) === category) &&
      columns.some((c) => String(c.value(item)).toLowerCase().includes(q.toLowerCase().trim())),
  );
  if (sort >= 0)
    result.sort(
      (a, b) =>
        String(columns[sort].value(a)).localeCompare(String(columns[sort].value(b)), undefined, {
          numeric: true,
        }) * (asc ? 1 : -1),
    );
  const last = Math.max(0, Math.ceil(result.length / 6) - 1),
    current = Math.min(page, last);
  function order(i: number) {
    setAsc(sort !== i || !asc);
    setSort(i);
    setPage(0);
  }
  return (
    <div className="records">
      <div className="table-tools">
        <label className="control">
          <Search aria-hidden />
          <input
            type="search"
            aria-label={translate("Search", "खोजें") + " " + title}
            placeholder={translate("Search", "खोजें") + " " + title}
            value={q}
            onChange={(e) => {
              setQ(e.target.value);
              setPage(0);
            }}
          />
        </label>
        {filter && (
          <select
            aria-label={translate("Filter", "फ़िल्टर") + " " + title}
            value={category}
            onChange={(e) => {
              setCategory(e.target.value);
              setPage(0);
            }}
          >
            <option value="">{translate("All statuses", "सभी स्थितियाँ")}</option>
            {[...new Set(rows.map(filter))].map((x) => (
              <option key={x} value={x}>{translate(x,hindiLabel(x))}</option>
            ))}
          </select>
        )}
        <select
          className="mobile-sort"
          aria-label={translate("Sort results", "क्रम बदलें")}
          value={sort < 0 ? "" : sort + ":" + asc}
          onChange={(e) => {
            const [i, d] = e.target.value.split(":");
            setSort(+i);
            setAsc(d === "true");
            setPage(0);
          }}
        >
          <option disabled value="">
            {translate("Sort by", "क्रम चुनें")}
          </option>
          {columns.slice(0, -1).map((c, i) => (
            <optgroup label={c.label} key={i}>
              <option value={i + ":true"}>{c.label} ↑</option>
              <option value={i + ":false"}>{c.label} ↓</option>
            </optgroup>
          ))}
        </select>
      </div>
      {result.length ? (
        <>
          <table aria-label={title}>
            <thead>
              <tr>
                {columns.map((c, i) => (
                  <th key={c.label} aria-sort={i !== sort ? "none" : asc ? "ascending" : "descending"}>
                    {i === columns.length - 1 ? (
                      c.label
                    ) : (
                      <button onClick={() => order(i)}>
                        {c.label}
                        <ArrowDownUp size={14} />
                      </button>
                    )}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {result.slice(current * 6, current * 6 + 6).map((item) => (
                <tr key={item.id}>
                  {columns.map((c) => (
                    <td key={c.label} data-label={c.label}>
                      {c.render ? c.render(item) : c.value(item)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
          <div className="row">
            <small aria-live="polite">
              {current * 6 + 1}–{Math.min(result.length, current * 6 + 6)} {translate("of", "में से")} {result.length}
            </small>
            <div className="actions">
              <Button
                variant="secondary"
                aria-label={translate("Previous page", "पिछला पृष्ठ")}
                disabled={!current}
                onClick={() => setPage(current - 1)}
              >
                <ChevronLeft />
              </Button>
              <Button
                variant="secondary"
                aria-label={translate("Next page", "अगला पृष्ठ")}
                disabled={current === last}
                onClick={() => setPage(current + 1)}
              >
                <ChevronRight />
              </Button>
            </div>
          </div>
        </>
      ) : (
        <EmptyState title={rows.length ? translate("No matches", "कोई परिणाम नहीं") : translate("No " + title, title + " उपलब्ध नहीं")}>
          {rows.length ? translate("Try a different search or filter.", "खोज या फ़िल्टर बदलें।") : empty}
        </EmptyState>
      )}
    </div>
  );
}
