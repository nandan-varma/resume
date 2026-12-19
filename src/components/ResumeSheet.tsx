import {
  ArrowDown,
  ArrowUp,
  ChevronDown,
  ChevronUp,
  Globe,
  Mail,
  MapPin,
  MoreHorizontal,
  Phone,
  Plus,
  RotateCcw,
  Trash2,
  Wrench,
  X,
} from "lucide-react";
import {
  type ReactNode,
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { cn } from "@/lib/cn";
import { type MenuItem, provideMenuItems } from "@/lib/context-menu";
import { type Pages, type Paper, printZoom } from "@/lib/layout";
import { hrefFor } from "@/lib/links";
import { Resume } from "@/lib/resume";
import { isReworded, originalProject, originalWork } from "@/lib/resume-diff";
import { caretOffset, Editable, setCaret } from "./Editable";

export type Edit = (key: string, change: (draft: Resume) => void) => void;

type Props = {
  resume: Resume;
  edit: Edit;
  /** "page" is one page of paper; "flow" grows with the content (the master resume). */
  mode: "page" | "flow";
  paper: Paper;
  /** How many pages the resume may use. */
  pages?: Pages;
  /** The master resume. When given, reworded jobs and projects are marked and can be restored. */
  master?: Resume;
  /** Called after each change with how many lines are spare (negative: over the page). */
  onFit?: (spareLines: number) => void;
};

const blank = {
  work: () => Resume.parse({ work: [{}] }).work[0],
  project: () => Resume.parse({ projects: [{}] }).projects[0],
  skill: () => Resume.parse({ skills: [{}] }).skills[0],
  education: () => Resume.parse({ education: [{}] }).education[0],
  leadership: () => Resume.parse({ leadership: [{}] }).leadership[0],
};

/** Fields that are simply left out of the printed line when empty. */
const OPTIONAL =
  /\.(email|phone|location|start|end|year|url|stack|dates|details)$/;

const stamp = (what: string) => `${what}:${Date.now()}`;

const GithubGlyph = () => (
  <svg
    viewBox="0 0 24 24"
    fill="currentColor"
    aria-hidden="true"
    focusable="false"
    className="rs-ico"
  >
    <path d="M12 .5a11.5 11.5 0 0 0-3.64 22.41c.58.1.79-.25.79-.56v-2c-3.2.7-3.88-1.37-3.88-1.37-.52-1.33-1.28-1.69-1.28-1.69-1.05-.72.08-.7.08-.7 1.15.08 1.76 1.19 1.76 1.19 1.03 1.76 2.7 1.25 3.36.96.1-.75.4-1.25.73-1.54-2.55-.29-5.24-1.28-5.24-5.69 0-1.26.45-2.28 1.19-3.09-.12-.29-.52-1.46.11-3.05 0 0 .97-.31 3.17 1.18a11 11 0 0 1 5.78 0c2.2-1.49 3.17-1.18 3.17-1.18.63 1.59.23 2.76.11 3.05.74.81 1.19 1.83 1.19 3.09 0 4.42-2.7 5.4-5.27 5.68.41.36.78 1.06.78 2.14v3.17c0 .31.21.67.8.56A11.5 11.5 0 0 0 12 .5Z" />
  </svg>
);
const LinkedinGlyph = () => (
  <svg
    viewBox="0 0 24 24"
    fill="currentColor"
    aria-hidden="true"
    focusable="false"
    className="rs-ico"
  >
    <path d="M20.447 20.452h-3.554v-5.569c0-1.328-.027-3.037-1.852-3.037-1.853 0-2.136 1.445-2.136 2.939v5.667H9.351V9h3.414v1.561h.046c.477-.9 1.637-1.85 3.37-1.85 3.601 0 4.267 2.37 4.267 5.455v6.286zM5.337 7.433a2.062 2.062 0 1 1 0-4.125 2.062 2.062 0 0 1 0 4.125zm1.782 13.019H3.555V9h3.564v11.452zM22.225 0H1.771C.792 0 0 .774 0 1.729v20.542C0 23.227.792 24 1.771 24h20.451C23.2 24 24 23.227 24 22.271V1.729C24 .774 23.2 0 22.222 0z" />
  </svg>
);

/**
 * A small drawn icon before a contact detail. It adds no text, so software
 * reading the PDF sees exactly the same words; the icon only helps the eye.
 */
const iconFor = (kind: "email" | "phone" | "place" | "link", url = "") => {
  if (kind === "link") {
    if (/github\.com/i.test(url)) {
      return <GithubGlyph />;
    }
    if (/linkedin\.com/i.test(url)) {
      return <LinkedinGlyph />;
    }
    return <Globe className="rs-ico" aria-hidden="true" />;
  }
  const Icon = { email: Mail, phone: Phone, place: MapPin }[kind];
  return <Icon className="rs-ico" aria-hidden="true" />;
};

/** The icon and the field as one unit, with the icon only once there is text. */
const withIcon = (icon: ReactNode, value: string, node: ReactNode) =>
  value.trim() === "" ? (
    node
  ) : (
    <span className="rs-ci">
      {icon}
      {node}
    </span>
  );

const move = (items: unknown[], from: number, by: number) => {
  const to = from + by;
  if (to >= 0 && to < items.length) {
    [items[from], items[to]] = [items[to], items[from]];
  }
};

/** Text pieces on one line; a separator shows between pieces that have text (always on screen, only when needed in print). */
function Join({
  parts,
}: {
  parts: { value: string; node: ReactNode; sep?: string }[];
}) {
  // A separator belongs to the piece before it, so a wrapped line never starts with one.
  let seen = false;
  const needed = parts.map((p) => {
    const need = seen && p.value.trim() !== "";
    seen ||= p.value.trim() !== "";
    return need;
  });
  return (
    <>
      {parts.map((p, i) => {
        const next = parts[i + 1];
        return (
          // biome-ignore lint/suspicious/noArrayIndexKey: parts are a fixed list
          <span key={i}>
            {p.node}
            {next?.sep && (
              <span className={cn("rs-sep", !needed[i + 1] && "rs-ghost")}>
                {next.sep}
              </span>
            )}
          </span>
        );
      })}
    </>
  );
}

type ToolProps = {
  onUp?: () => void;
  onDown?: () => void;
  onAdd?: () => void;
  addLabel?: string;
  onRestore?: () => void;
  onExtra?: () => void;
  extraLabel?: string;
  onDelete: () => void;
};

/** Small buttons in the page margin, shown while you point at or edit an item. */
function Tools({
  onUp,
  onDown,
  onAdd,
  addLabel,
  onRestore,
  onExtra,
  extraLabel,
  onDelete,
}: ToolProps) {
  const btn = (
    label: string,
    run: (() => void) | undefined,
    icon: ReactNode,
    danger = false,
  ) =>
    run && (
      <button
        type="button"
        aria-label={label}
        title={label}
        onClick={run}
        className={cn("rs-tool", danger && "rs-tool-danger")}
      >
        {icon}
      </button>
    );
  return (
    <div className="rs-tools rs-np">
      <button
        type="button"
        aria-label="Actions"
        title="Actions"
        data-menu-button
        className="rs-tool rs-more"
        onClick={(e) => {
          // Opens the same menu a right-click does (touch has no right-click).
          const box = e.currentTarget.getBoundingClientRect();
          e.currentTarget.dispatchEvent(
            new MouseEvent("contextmenu", {
              bubbles: true,
              cancelable: true,
              clientX: box.left,
              clientY: box.bottom + 4,
            }),
          );
        }}
      >
        <MoreHorizontal />
      </button>
      {btn("Move up", onUp, <ChevronUp />)}
      {btn("Move down", onDown, <ChevronDown />)}
      {btn(addLabel ?? "Add", onAdd, <Plus />)}
      {btn("Use my original wording", onRestore, <RotateCcw />)}
      {btn(extraLabel ?? "More", onExtra, <Wrench />)}
      {btn("Remove", onDelete, <X />, true)}
    </div>
  );
}

function Section({
  title,
  addLabel,
  onAdd,
  children,
}: {
  title: string;
  addLabel: string;
  onAdd: () => void;
  children: ReactNode;
}) {
  return (
    <section className="rs-section">
      <h2>
        {title}
        <button type="button" onClick={onAdd} className="rs-add rs-np">
          <Plus /> {addLabel}
        </button>
      </h2>
      {children}
    </section>
  );
}

export default function ResumeSheet({
  resume,
  edit,
  mode,
  paper,
  pages = 1,
  master,
  onFit,
}: Props) {
  const { basics, work, education, projects, skills, leadership } = resume;
  const root = useRef<HTMLDivElement>(null);
  // Once the summary is on the page it stays there while you edit it, even if you clear it.
  const [summaryOpen, setSummaryOpen] = useState(basics.summary !== "");
  const showSummary = summaryOpen || basics.summary !== "";
  const focusNext = useRef<{ key: string; at: number | "end" } | null>(null);
  // Lines that take a whole row (headline, project tools) only appear once there is text or you ask for them.
  const [open, setOpen] = useState<Set<string>>(new Set());
  const reveal = (key: string, on: boolean, value = "") => {
    if (key !== "basics.headline" && !/\.stack$/.test(key)) {
      return;
    }
    if (on === open.has(key) || (!on && value !== "")) {
      return;
    }
    setOpen((s) => {
      const next = new Set(s);
      if (on) {
        next.add(key);
      } else {
        next.delete(key);
      }
      return next;
    });
  };
  const showLine = (key: string, value: string) =>
    value !== "" || open.has(key);
  const askFor = (key: string) => {
    focusNext.current = { key, at: "end" };
    setOpen((s) => new Set(s).add(key));
  };

  // After a row is added or changed, put the cursor where it belongs.
  useEffect(() => {
    const target = focusNext.current;
    if (!target) {
      return;
    }
    focusNext.current = null;
    const el = root.current?.querySelector<HTMLElement>(
      `[data-fk="${target.key}"]`,
    );
    if (el) {
      el.focus();
      setCaret(el, target.at);
    }
  });

  const add = (
    what: string,
    key: string,
    change: (r: Resume) => void,
    at: number | "end" = "end",
  ) => {
    focusNext.current = { key, at };
    edit(stamp(what), change);
  };

  type Kind = "work" | "projects";
  const moveBullet = (ref: string, by: number) => {
    const [kind, a, b] = ref.split(".");
    const i = Number(a);
    const j = Number(b);
    const list = resume[kind as Kind][i]?.highlights;
    if (!list || j + by < 0 || j + by >= list.length) {
      return;
    }
    add("move", `${kind}.${i}.h.${j + by}`, (r) =>
      move(r[kind as Kind][i].highlights, j, by),
    );
  };

  /**
   * Right-click on a bullet or an entry adds that item's own actions to the
   * app-wide menu (which adds Cut, Copy, Paste and the rest where they apply).
   */
  const onContext = (e: React.MouseEvent) => {
    const target = e.target as HTMLElement;
    if (
      !target.closest("[data-menu-button]") &&
      target.closest("button, .rs-np")
    ) {
      return;
    }
    const bullet = target.closest<HTMLElement>("[data-bullet]");
    const entry = target.closest<HTMLElement>("[data-entry]");
    const icon = (I: typeof ArrowUp) => <I aria-hidden="true" />;
    const items: MenuItem[] = [];
    if (bullet?.dataset.bullet) {
      const ref = bullet.dataset.bullet;
      const [kind, a, b] = ref.split(".");
      const i = Number(a);
      const j = Number(b);
      const count = resume[kind as Kind][i]?.highlights.length ?? 0;
      items.push(
        {
          label: "Move bullet up",
          icon: icon(ArrowUp),
          shortcut: "Alt+↑",
          disabled: j === 0,
          run: () => moveBullet(ref, -1),
        },
        {
          label: "Move bullet down",
          icon: icon(ArrowDown),
          shortcut: "Alt+↓",
          disabled: j >= count - 1,
          run: () => moveBullet(ref, 1),
        },
        {
          label: "Add a bullet below",
          icon: icon(Plus),
          run: () =>
            add("bullet", `${kind}.${i}.h.${j + 1}`, (r) => {
              r[kind as Kind][i].highlights.splice(j + 1, 0, "");
            }),
        },
        {
          label: "Remove bullet",
          icon: icon(Trash2),
          danger: true,
          run: () =>
            edit(stamp("bullet-remove"), (r) => {
              r[kind as Kind][i].highlights.splice(j, 1);
            }),
        },
      );
    }
    if (entry?.dataset.entry) {
      const [list, a] = entry.dataset.entry.split(".");
      const i = Number(a);
      const name = list as
        | "work"
        | "projects"
        | "education"
        | "leadership"
        | "skills";
      const label = {
        work: "job",
        projects: "project",
        education: "school",
        leadership: "role",
        skills: "group",
      }[name];
      if (items.length > 0) {
        items.push("separator");
      }
      if (name === "work" || name === "projects") {
        items.push({
          label: "Add a bullet",
          icon: icon(Plus),
          run: addBullet(name, i),
        });
      }
      const first = {
        work: "position",
        projects: "name",
        education: "school",
        leadership: "role",
        skills: "group",
      }[name];
      items.push({
        label: `Add ${label} below`,
        icon: icon(Plus),
        run: () =>
          add("add", `${name}.${i + 1}.${first}`, (r) => {
            const fresh =
              blank[
                {
                  work: "work",
                  projects: "project",
                  education: "education",
                  leadership: "leadership",
                  skills: "skill",
                }[name] as keyof typeof blank
              ]();
            (r[name] as unknown[]).splice(i + 1, 0, fresh);
          }),
      });
      items.push(
        {
          label: `Move ${label} up`,
          icon: icon(ArrowUp),
          disabled: i === 0,
          run: () => edit(stamp("move"), (r) => move(r[name], i, -1)),
        },
        {
          label: `Move ${label} down`,
          icon: icon(ArrowDown),
          disabled: i >= resume[name].length - 1,
          run: () => edit(stamp("move"), (r) => move(r[name], i, 1)),
        },
      );
      if (name === "work" || name === "projects") {
        const original =
          master &&
          (name === "work"
            ? originalWork(master, resume.work[i])
            : originalProject(master, resume.projects[i]));
        if (isReworded(original, resume[name][i])) {
          items.push({
            label: "Use my original wording",
            icon: icon(RotateCcw),
            run: () =>
              edit(stamp("restore"), (r) => {
                r[name][i].highlights = [...(original?.highlights ?? [])];
              }),
          });
        }
      }
      items.push({
        label: `Remove ${label}`,
        icon: icon(Trash2),
        danger: true,
        run: () => edit(stamp("remove"), (r) => r[name].splice(i, 1)),
      });
    }
    provideMenuItems(e.nativeEvent, items);
  };

  // Arrow keys move between lines when the cursor is at the very start or end of one.
  const onArrow = (e: React.KeyboardEvent<HTMLDivElement>) => {
    // Alt with up or down moves the bullet you are in.
    if (
      e.altKey &&
      !(e.shiftKey || e.metaKey || e.ctrlKey) &&
      (e.key === "ArrowUp" || e.key === "ArrowDown")
    ) {
      const ref = (e.target as HTMLElement).closest<HTMLElement>(
        "[data-bullet]",
      )?.dataset.bullet;
      if (ref) {
        e.preventDefault();
        moveBullet(ref, e.key === "ArrowUp" ? -1 : 1);
        return;
      }
    }
    const el = (e.target as HTMLElement).closest<HTMLElement>(".rs-ed");
    if (
      !el ||
      e.shiftKey ||
      e.metaKey ||
      e.ctrlKey ||
      e.altKey ||
      e.nativeEvent.isComposing
    ) {
      return;
    }
    const up = e.key === "ArrowUp";
    if (!(up || e.key === "ArrowDown")) {
      return;
    }
    const caret = caretOffset(el);
    const length = (el.textContent ?? "").length;
    if (caret === null || (up ? caret !== 0 : caret !== length)) {
      return;
    }
    const fields = [
      ...(root.current?.querySelectorAll<HTMLElement>(".rs-ed") ?? []),
    ].filter((f) => f.offsetWidth > 0 || f.offsetHeight > 0);
    const next = fields[fields.indexOf(el) + (up ? -1 : 1)];
    if (next) {
      e.preventDefault();
      next.focus();
      setCaret(next, up ? "end" : 0);
    }
  };

  /**
   * A text field wired to one place in the resume. With `linkify`, an email,
   * phone number or web address also becomes a link in the PDF: the editable
   * text is what you see and edit, and a plain link takes its place in print.
   */
  const field = (
    key: string,
    value: string,
    set: (r: Resume, v: string) => void,
    label: string,
    className?: string,
    linkify = false,
  ) => {
    const href = linkify ? hrefFor(value) : undefined;
    return (
      <>
        <Editable
          fk={key}
          label={label}
          className={cn(className, href && "rs-link-source")}
          value={value}
          optional={OPTIONAL.test(key)}
          onChange={(v) => edit(key, (r) => set(r, v))}
          onFocus={() => reveal(key, true)}
          onBlur={() => reveal(key, false, value)}
        />
        {href && (
          <a className="rs-print-link" href={href} tabIndex={-1}>
            {value.trim()}
          </a>
        )}
      </>
    );
  };

  const bullets = (kind: "work" | "projects", i: number, lines: string[]) => (
    <ul>
      {lines.map((line, j) => (
        // biome-ignore lint/suspicious/noArrayIndexKey: bullets have no id; the editor syncs text by position
        <li key={j} data-bullet={`${kind}.${i}.${j}`}>
          <Editable
            fk={`${kind}.${i}.h.${j}`}
            label="Describe what you achieved"
            value={line}
            onChange={(v) =>
              edit(`${kind}.${i}.h.${j}`, (r) => {
                r[kind][i].highlights[j] = v;
              })
            }
            // Enter splits the bullet at the cursor.
            onEnter={(caret) =>
              add(
                "bullet",
                `${kind}.${i}.h.${j + 1}`,
                (r) => {
                  const lines = r[kind][i].highlights;
                  const text = lines[j] ?? "";
                  lines[j] = text.slice(0, caret).trimEnd();
                  lines.splice(j + 1, 0, text.slice(caret).trimStart());
                },
                0,
              )
            }
            // Backspace at the start joins this bullet onto the one above (or removes an empty one).
            onBackspaceAtStart={(empty) => {
              if (j === 0 && !empty) {
                return;
              }
              const before = lines[j - 1] ?? "";
              add(
                "bullet-join",
                `${kind}.${i}.h.${Math.max(j - 1, 0)}`,
                (r) => {
                  const list = r[kind][i].highlights;
                  if (j > 0) {
                    list[j - 1] = [before, list[j]].filter(Boolean).join(" ");
                  }
                  list.splice(j, 1);
                },
                j > 0 ? before.length : "end",
              );
            }}
          />
          <button
            type="button"
            aria-label="Remove this bullet"
            title="Remove this bullet"
            className="rs-x rs-bx rs-np"
            onClick={() =>
              edit(stamp("bullet-remove"), (r) => {
                r[kind][i].highlights.splice(j, 1);
              })
            }
          >
            <X />
          </button>
        </li>
      ))}
    </ul>
  );

  const itemTools = (
    list: "work" | "projects" | "education" | "leadership" | "skills",
    i: number,
    extra: Partial<ToolProps> = {},
  ) => (
    <Tools
      onUp={
        i > 0
          ? () => edit(stamp("move"), (r) => move(r[list], i, -1))
          : undefined
      }
      onDown={
        i < resume[list].length - 1
          ? () => edit(stamp("move"), (r) => move(r[list], i, 1))
          : undefined
      }
      onDelete={() => edit(stamp("remove"), (r) => r[list].splice(i, 1))}
      {...extra}
    />
  );

  const addBullet = (kind: "work" | "projects", i: number) => () =>
    add(
      "bullet",
      `${kind}.${i}.h.${resume[kind][i].highlights.length}`,
      (r) => {
        r[kind][i].highlights.push("");
      },
    );

  const missing = [
    !showSummary && "Summary",
    work.length === 0 && "Experience",
    projects.length === 0 && "Projects",
    skills.length === 0 && "Skills",
    leadership.length === 0 && "Leadership",
    education.length === 0 && "Education",
  ].filter(Boolean) as string[];

  const addSection = (name: string) => {
    switch (name) {
      case "Summary":
        focusNext.current = { key: "basics.summary", at: "end" };
        return setSummaryOpen(true);
      case "Experience":
        return add("section", "work.0.position", (r) =>
          r.work.push(blank.work()),
        );
      case "Projects":
        return add("section", "projects.0.name", (r) =>
          r.projects.push(blank.project()),
        );
      case "Skills":
        return add("section", "skills.0.group", (r) =>
          r.skills.push(blank.skill()),
        );
      case "Leadership":
        return add("section", "leadership.0.role", (r) =>
          r.leadership.push(blank.leadership()),
        );
      default:
        return add("section", "education.0.school", (r) =>
          r.education.push(blank.education()),
        );
    }
  };

  return (
    <Frame
      mode={mode}
      paper={paper}
      pages={pages}
      resume={resume}
      onFit={onFit}
    >
      {/* biome-ignore lint/a11y/noStaticElementInteractions: arrow keys bubble up from the editable fields inside */}
      <div
        ref={root}
        id="resume-content"
        onKeyDown={onArrow}
        onContextMenu={onContext}
        role="presentation"
      >
        <header className="rs-head">
          <div className="rs-header-add rs-np">
            {(
              [
                [
                  "basics.headline",
                  "Headline",
                  basics.headline === "" && !open.has("basics.headline"),
                ],
                ["basics.email", "Email", basics.email === ""],
                ["basics.phone", "Phone", basics.phone === ""],
                ["basics.location", "Location", basics.location === ""],
              ] as const
            )
              .filter(([, , missing]) => missing)
              .map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => {
                    if (key === "basics.headline") {
                      askFor(key);
                    } else {
                      root.current
                        ?.querySelector<HTMLElement>(`[data-fk="${key}"]`)
                        ?.focus();
                    }
                  }}
                >
                  <Plus /> {label}
                </button>
              ))}
            <button
              type="button"
              onClick={() =>
                add("link", `basics.links.${basics.links.length}`, (r) => {
                  r.basics.links.push({ label: "", url: "" });
                })
              }
            >
              <Plus /> Link
            </button>
          </div>
          <h1>
            {field(
              "basics.name",
              basics.name,
              (r, v) => (r.basics.name = v),
              "Your name",
            )}
          </h1>
          {showLine("basics.headline", basics.headline) && (
            <p className={cn("rs-headline", !basics.headline && "rs-np")}>
              {field(
                "basics.headline",
                basics.headline,
                (r, v) => (r.basics.headline = v),
                "Headline, e.g. Backend engineer",
              )}
            </p>
          )}
          <p className="rs-contact">
            <Join
              parts={[
                {
                  value: basics.email,
                  node: withIcon(
                    iconFor("email"),
                    basics.email,
                    field(
                      "basics.email",
                      basics.email,
                      (r, v) => (r.basics.email = v),
                      "Email",
                      undefined,
                      true,
                    ),
                  ),
                },
                {
                  value: basics.phone,
                  sep: " · ",
                  node: withIcon(
                    iconFor("phone"),
                    basics.phone,
                    field(
                      "basics.phone",
                      basics.phone,
                      (r, v) => (r.basics.phone = v),
                      "Phone",
                      undefined,
                      true,
                    ),
                  ),
                },
                {
                  value: basics.location,
                  sep: " · ",
                  node: withIcon(
                    iconFor("place"),
                    basics.location,
                    field(
                      "basics.location",
                      basics.location,
                      (r, v) => (r.basics.location = v),
                      "City, State",
                    ),
                  ),
                },
                ...basics.links.map((l, i) => ({
                  value: l.url,
                  sep: " · ",
                  node: (
                    <span className="rs-link">
                      {l.url.trim() !== "" && iconFor("link", l.url)}
                      {field(
                        `basics.links.${i}`,
                        l.url,
                        (r, v) => (r.basics.links[i].url = v),
                        "Link, e.g. github.com/you",
                        undefined,
                        true,
                      )}
                      <button
                        type="button"
                        aria-label="Remove link"
                        title="Remove link"
                        className="rs-x rs-np"
                        onClick={() =>
                          edit(stamp("remove"), (r) =>
                            r.basics.links.splice(i, 1),
                          )
                        }
                      >
                        <X />
                      </button>
                    </span>
                  ),
                })),
              ]}
            />
          </p>
        </header>

        {showSummary && (
          <section className={cn("rs-section", !basics.summary && "rs-np")}>
            <h2>Summary</h2>
            <p>
              {field(
                "basics.summary",
                basics.summary,
                (r, v) => (r.basics.summary = v),
                "Two or three lines about you",
              )}
            </p>
          </section>
        )}

        {work.length > 0 && (
          <Section
            title="Experience"
            addLabel="Add job"
            onAdd={() =>
              add("job", `work.${work.length}.position`, (r) =>
                r.work.push(blank.work()),
              )
            }
          >
            {work.map((job, i) => {
              const original = master && originalWork(master, job);
              const changed = isReworded(original, job);
              return (
                <article
                  // biome-ignore lint/suspicious/noArrayIndexKey: rows have no id
                  key={i}
                  data-entry={`work.${i}`}
                >
                  {itemTools("work", i, {
                    onAdd: addBullet("work", i),
                    addLabel: "Add a bullet",
                    onRestore:
                      changed && original
                        ? () =>
                            edit(
                              stamp("restore"),
                              (r) =>
                                (r.work[i].highlights = [
                                  ...original.highlights,
                                ]),
                            )
                        : undefined,
                  })}
                  <div className="row">
                    <p>
                      <Join
                        parts={[
                          {
                            value: job.position,
                            node: (
                              <strong>
                                {field(
                                  `work.${i}.position`,
                                  job.position,
                                  (r, v) => (r.work[i].position = v),
                                  "Job title",
                                )}
                              </strong>
                            ),
                          },
                          {
                            value: job.company,
                            sep: ", ",
                            node: field(
                              `work.${i}.company`,
                              job.company,
                              (r, v) => (r.work[i].company = v),
                              "Company",
                            ),
                          },
                          {
                            value: job.location,
                            sep: " · ",
                            node: (
                              <span className="muted">
                                {field(
                                  `work.${i}.location`,
                                  job.location,
                                  (r, v) => (r.work[i].location = v),
                                  "Location",
                                )}
                              </span>
                            ),
                          },
                        ]}
                      />
                    </p>
                    <span className="date">
                      <Join
                        parts={[
                          {
                            value: job.start,
                            node: field(
                              `work.${i}.start`,
                              job.start,
                              (r, v) => (r.work[i].start = v),
                              "Start",
                            ),
                          },
                          {
                            value: job.end,
                            sep: " - ",
                            node: field(
                              `work.${i}.end`,
                              job.end,
                              (r, v) => (r.work[i].end = v),
                              "End",
                            ),
                          },
                        ]}
                      />
                    </span>
                  </div>
                  {bullets("work", i, job.highlights)}
                </article>
              );
            })}
          </Section>
        )}

        {projects.length > 0 && (
          <Section
            title="Projects"
            addLabel="Add project"
            onAdd={() =>
              add("project", `projects.${projects.length}.name`, (r) =>
                r.projects.push(blank.project()),
              )
            }
          >
            {projects.map((p, i) => {
              const original = master && originalProject(master, p);
              const changed = isReworded(original, p);
              return (
                <article
                  // biome-ignore lint/suspicious/noArrayIndexKey: rows have no id
                  key={i}
                  data-entry={`projects.${i}`}
                >
                  {itemTools("projects", i, {
                    onAdd: addBullet("projects", i),
                    addLabel: "Add a bullet",
                    onExtra: showLine(`projects.${i}.stack`, p.stack)
                      ? undefined
                      : () => askFor(`projects.${i}.stack`),
                    extraLabel: "Add tools used",
                    onRestore:
                      changed && original
                        ? () =>
                            edit(
                              stamp("restore"),
                              (r) =>
                                (r.projects[i].highlights = [
                                  ...original.highlights,
                                ]),
                            )
                        : undefined,
                  })}
                  <div className="row">
                    <p>
                      <Join
                        parts={[
                          {
                            value: p.name,
                            node: (
                              <strong>
                                {field(
                                  `projects.${i}.name`,
                                  p.name,
                                  (r, v) => (r.projects[i].name = v),
                                  "Project name",
                                )}
                              </strong>
                            ),
                          },
                          {
                            value: p.url,
                            sep: " · ",
                            node: (
                              <span className="muted">
                                {field(
                                  `projects.${i}.url`,
                                  p.url,
                                  (r, v) => (r.projects[i].url = v),
                                  "Link",
                                  undefined,
                                  true,
                                )}
                              </span>
                            ),
                          },
                        ]}
                      />
                    </p>
                    <span className="date">
                      {field(
                        `projects.${i}.year`,
                        p.year,
                        (r, v) => (r.projects[i].year = v),
                        "Year",
                      )}
                    </span>
                  </div>
                  {showLine(`projects.${i}.stack`, p.stack) && (
                    <p className={cn("stack", !p.stack && "rs-np")}>
                      {field(
                        `projects.${i}.stack`,
                        p.stack,
                        (r, v) => (r.projects[i].stack = v),
                        "Tools used, e.g. Rust, Postgres",
                      )}
                    </p>
                  )}
                  {bullets("projects", i, p.highlights)}
                  {mode === "flow" && (
                    <p className="rs-meta rs-np">
                      <span>
                        Priority{" "}
                        {field(
                          `projects.${i}.tier`,
                          p.tier,
                          (r, v) => (r.projects[i].tier = v),
                          "T1, T2 or T3",
                        )}
                      </span>
                      <span>
                        Status{" "}
                        {field(
                          `projects.${i}.status`,
                          p.status,
                          (r, v) => (r.projects[i].status = v),
                          "Complete or WIP",
                        )}
                      </span>
                      <span>
                        Best for{" "}
                        {field(
                          `projects.${i}.roleFit`,
                          p.roleFit,
                          (r, v) => (r.projects[i].roleFit = v),
                          "e.g. Backend, AI/ML",
                        )}
                      </span>
                    </p>
                  )}
                </article>
              );
            })}
          </Section>
        )}

        {skills.length > 0 && (
          <Section
            title="Skills"
            addLabel="Add group"
            onAdd={() =>
              add("skill", `skills.${skills.length}.group`, (r) =>
                r.skills.push(blank.skill()),
              )
            }
          >
            <dl className="skills">
              {skills.map((s, i) => (
                // biome-ignore lint/suspicious/noArrayIndexKey: rows have no id
                <div key={i} className="skill-row" data-entry={`skills.${i}`}>
                  <dt>
                    {field(
                      `skills.${i}.group`,
                      s.group,
                      (r, v) => (r.skills[i].group = v),
                      "Group, e.g. Languages",
                    )}
                  </dt>
                  <dd>
                    {field(
                      `skills.${i}.items`,
                      s.items,
                      (r, v) => (r.skills[i].items = v),
                      "Skills, separated by commas",
                    )}
                    {itemTools("skills", i)}
                  </dd>
                </div>
              ))}
            </dl>
          </Section>
        )}

        {leadership.length > 0 && (
          <Section
            title="Leadership"
            addLabel="Add role"
            onAdd={() =>
              add("lead", `leadership.${leadership.length}.role`, (r) =>
                r.leadership.push(blank.leadership()),
              )
            }
          >
            {leadership.map((l, i) => (
              <div
                // biome-ignore lint/suspicious/noArrayIndexKey: rows have no id
                key={i}
                className="lead rs-item"
                data-entry={`leadership.${i}`}
              >
                {itemTools("leadership", i)}
                <Join
                  parts={[
                    {
                      value: l.role,
                      node: (
                        <strong>
                          {field(
                            `leadership.${i}.role`,
                            l.role,
                            (r, v) => (r.leadership[i].role = v),
                            "Role",
                          )}
                        </strong>
                      ),
                    },
                    {
                      value: l.org,
                      sep: ", ",
                      node: field(
                        `leadership.${i}.org`,
                        l.org,
                        (r, v) => (r.leadership[i].org = v),
                        "Organization",
                      ),
                    },
                    {
                      value: l.dates,
                      sep: " · ",
                      node: (
                        <span className="muted">
                          {field(
                            `leadership.${i}.dates`,
                            l.dates,
                            (r, v) => (r.leadership[i].dates = v),
                            "Dates",
                          )}
                        </span>
                      ),
                    },
                    {
                      value: l.details,
                      sep: ". ",
                      node: field(
                        `leadership.${i}.details`,
                        l.details,
                        (r, v) => (r.leadership[i].details = v),
                        "What you did",
                      ),
                    },
                  ]}
                />
              </div>
            ))}
          </Section>
        )}

        {education.length > 0 && (
          <Section
            title="Education"
            addLabel="Add school"
            onAdd={() =>
              add("school", `education.${education.length}.school`, (r) =>
                r.education.push(blank.education()),
              )
            }
          >
            {education.map((e, i) => (
              // biome-ignore lint/suspicious/noArrayIndexKey: rows have no id
              <article key={i} data-entry={`education.${i}`}>
                {itemTools("education", i)}
                <div className="row">
                  <p>
                    <strong>
                      {field(
                        `education.${i}.school`,
                        e.school,
                        (r, v) => (r.education[i].school = v),
                        "School",
                      )}
                    </strong>
                  </p>
                  <span className="date">
                    {field(
                      `education.${i}.end`,
                      e.end,
                      (r, v) => (r.education[i].end = v),
                      "Year",
                    )}
                  </span>
                </div>
                <p>
                  <Join
                    parts={[
                      {
                        value: e.degree,
                        node: field(
                          `education.${i}.degree`,
                          e.degree,
                          (r, v) => (r.education[i].degree = v),
                          "Degree",
                        ),
                      },
                      {
                        value: e.details,
                        sep: " · ",
                        node: field(
                          `education.${i}.details`,
                          e.details,
                          (r, v) => (r.education[i].details = v),
                          "GPA, honors",
                        ),
                      },
                    ]}
                  />
                </p>
              </article>
            ))}
          </Section>
        )}

        {missing.length > 0 && (
          <div className="rs-sections rs-np">
            <span>Add a section:</span>
            {missing.map((name) => (
              <button key={name} type="button" onClick={() => addSection(name)}>
                <Plus /> {name}
              </button>
            ))}
          </div>
        )}
      </div>
    </Frame>
  );
}

/**
 * The paper. Keeps its real size and is scaled to fit the column; measures how
 * much room is left on a US Letter page as if it were printed.
 */
function Frame({
  mode,
  paper: size,
  pages,
  resume,
  onFit,
  children,
}: {
  mode: "page" | "flow";
  paper: Paper;
  pages: Pages;
  resume: Resume;
  onFit?: (spareLines: number) => void;
  children: ReactNode;
}) {
  const wrap = useRef<HTMLDivElement>(null);
  const sheet = useRef<HTMLDivElement>(null);
  const [fit, setFit] = useState({ scale: 1, host: 0, width: 0, height: 0 });
  // On a phone the whole page is a small preview; editing zooms it to a readable size.
  const [zoomed, setZoomed] = useState(false);

  useLayoutEffect(() => {
    const el = wrap.current;
    const paper = sheet.current;
    // The nearest ancestor that has a real box (wrappers like <astro-island> have none).
    let host = el?.parentElement ?? null;
    while (host && getComputedStyle(host).display === "contents") {
      host = host.parentElement;
    }
    if (!(el && paper && host)) {
      return;
    }
    // The frame hugs the paper (no empty white bands), centred in the space it has.
    const resize = () => {
      setFit({
        scale: Math.min(
          Math.max(host.clientWidth / paper.offsetWidth, 0.3),
          1.15,
        ),
        host: host.clientWidth,
        width: paper.offsetWidth,
        height: paper.offsetHeight,
      });
    };
    const observer = new ResizeObserver(resize);
    observer.observe(host);
    observer.observe(paper);
    resize();
    return () => observer.disconnect();
  }, []);

  const narrow = fit.host > 0 && fit.host < 640;
  const scale = narrow && zoomed ? Math.max(fit.scale, 0.8) : fit.scale;
  const view = {
    scale,
    width: Math.min(
      fit.width * scale,
      narrow ? fit.host : Number.POSITIVE_INFINITY,
    ),
    height: fit.height * scale,
  };

  /** Room on the page(s) and the height the content takes, with the editing aids hidden, as the printed page would be. */
  const measure = useCallback(() => {
    const paper = sheet.current;
    const content = paper?.querySelector<HTMLElement>("#resume-content");
    if (!(paper && content)) {
      return null;
    }
    paper.classList.add("rs-measure");
    const style = getComputedStyle(paper);
    const line = Number.parseFloat(style.lineHeight) || 16;
    // Each page keeps its own margins; a second page loses a few lines to entries that do not split.
    const room =
      pages *
        (paper.clientHeight / pages -
          Number.parseFloat(style.paddingTop) -
          Number.parseFloat(style.paddingBottom)) -
      (pages - 1) * 3 * line;
    const used = content.offsetHeight;
    paper.classList.remove("rs-measure");
    return { room, used, line };
  }, [pages]);

  // Measure after every edit.
  // biome-ignore lint/correctness/useExhaustiveDependencies: re-measure whenever the resume changes
  useLayoutEffect(() => {
    const m = onFit && measure();
    if (m) {
      onFit(Math.floor((m.room - m.used) / m.line));
    }
  }, [resume, onFit, measure]);

  // The PDF must never spill onto an extra page: just before printing, shrink the sheet as
  // little as it takes to fit (usually not at all), and put it back afterwards.
  useEffect(() => {
    if (mode !== "page") {
      return;
    }
    const before = () => {
      const m = measure();
      const zoom = m ? printZoom(m.used, m.room) : 1;
      sheet.current?.style.setProperty("--print-zoom", String(zoom));
    };
    const after = () => sheet.current?.style.removeProperty("--print-zoom");
    addEventListener("beforeprint", before);
    addEventListener("afterprint", after);
    return () => {
      removeEventListener("beforeprint", before);
      removeEventListener("afterprint", after);
    };
  }, [mode, measure]);

  return (
    <div
      ref={wrap}
      className="sheet-wrap"
      data-zoomed={narrow && zoomed ? "" : undefined}
      onFocusCapture={(e) => {
        // Only editing text zooms; tapping a button must not move it from under the finger.
        if ((e.target as HTMLElement).closest(".rs-ed")) {
          setZoomed(true);
        }
      }}
      onBlurCapture={(e) => {
        if (!wrap.current?.contains(e.relatedTarget as Node | null)) {
          setZoomed(false);
        }
      }}
      style={
        {
          width: view.width || undefined,
          height: view.height || undefined,
          // Touch controls use this to keep a constant size on screen however far the page is zoomed out.
          "--sheet-scale": view.scale,
        } as React.CSSProperties
      }
    >
      {/* A printed page-mode sheet always gets its own paper size. */}
      {mode === "page" && (
        <style>{`@page { size: ${size === "a4" ? "A4" : "letter"} }`}</style>
      )}
      <div
        ref={sheet}
        id="resume-sheet"
        data-mode={mode}
        data-paper={size}
        data-pages={pages}
        className="resume-sheet"
        style={{ transform: `scale(${view.scale})` }}
      >
        {children}
      </div>
    </div>
  );
}
