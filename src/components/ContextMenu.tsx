import { navigate } from "astro:transitions/client";
import {
  ClipboardPaste,
  Copy,
  ExternalLink,
  FileText,
  Link2,
  Moon,
  Scissors,
  Search,
  Settings,
  SquareDashedMousePointer,
  Sun,
  UserRound,
} from "lucide-react";
import { AnimatePresence, domAnimation, LazyMotion, m } from "motion/react";
import {
  type ReactNode,
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { createPortal } from "react-dom";
import { toast } from "sonner";
import { cn } from "@/lib/cn";
import { type MenuItem, providedMenuItems } from "@/lib/context-menu";
import { applyTheme } from "@/lib/theme";

const mac = () => /Mac|iPhone|iPad/.test(navigator.userAgent);
const key = (letter: string) => (mac() ? `⌘${letter}` : `Ctrl+${letter}`);
const icon = (I: typeof Copy) => <I aria-hidden="true" />;

const EDITABLE =
  'input:not([type=checkbox]):not([type=radio]):not([type=file]):not([type=button]):not([type=submit]),textarea,[contenteditable]:not([contenteditable="false"])';

type Open = {
  id: number;
  x: number;
  y: number;
  items: MenuItem[];
  footer?: ReactNode;
};

/**
 * One right-click menu for the whole app, in place of the browser's. It offers
 * what is useful where you click: edit actions on text, link actions on links,
 * the resume's own actions on a bullet or entry, and a few quick jumps on the
 * empty page. Hold Shift to get the browser's menu (for spelling help), and
 * touch screens keep their own long-press.
 */
export default function ContextMenu({ signedIn }: { signedIn: boolean }) {
  const [menu, setMenu] = useState<Open | null>(null);
  const close = useCallback(() => setMenu(null), []);

  useEffect(() => {
    const onContext = (e: MouseEvent) => {
      const target = e.target;
      if (!(target instanceof Element)) {
        return;
      }
      // Our own menu: never the browser's on top of it.
      if (target.closest(".rs-menu")) {
        e.preventDefault();
        return;
      }
      // Touch has no right-click: the "more" buttons ask for this menu themselves.
      const asked = target.closest("[data-menu-button]") !== null;
      if (!asked && (e.shiftKey || !matchMedia("(pointer: fine)").matches)) {
        return;
      }

      const own = providedMenuItems(e);
      const field = target.closest<HTMLElement>(EDITABLE);
      const link = target.closest<HTMLAnchorElement>("a[href]");
      const selection = getSelection();
      const text = selection?.toString() ?? "";
      const range =
        selection && selection.rangeCount > 0
          ? selection.getRangeAt(0).cloneRange()
          : null;

      const groups: MenuItem[][] = [own];

      if (field) {
        const isInput =
          field instanceof HTMLInputElement ||
          field instanceof HTMLTextAreaElement;
        const chosen = isInput
          ? field.value.slice(
              field.selectionStart ?? 0,
              field.selectionEnd ?? 0,
            )
          : text;
        // Put the cursor and selection back where they were before a menu button took focus.
        const restore = () => {
          field.focus({ preventScroll: true });
          if (!isInput && range) {
            const s = getSelection();
            s?.removeAllRanges();
            s?.addRange(range);
          }
        };
        const copy = () => navigator.clipboard.writeText(chosen);
        groups.push([
          {
            label: "Cut",
            icon: icon(Scissors),
            shortcut: key("X"),
            disabled: chosen === "",
            run: async () => {
              await copy();
              restore();
              document.execCommand("delete");
            },
          },
          {
            label: "Copy",
            icon: icon(Copy),
            shortcut: key("C"),
            disabled: chosen === "",
            run: async () => {
              await copy();
            },
          },
          {
            label: "Paste",
            icon: icon(ClipboardPaste),
            shortcut: key("V"),
            run: async () => {
              let pasted = "";
              try {
                pasted = await navigator.clipboard.readText();
              } catch {
                toast.error(
                  `Your browser did not allow pasting from here. Use ${key("V")} instead.`,
                );
                return;
              }
              restore();
              document.execCommand("insertText", false, pasted);
            },
          },
          {
            label: "Select all",
            icon: icon(SquareDashedMousePointer),
            shortcut: key("A"),
            run: () => {
              field.focus({ preventScroll: true });
              if (isInput) {
                field.select();
              } else {
                const r = document.createRange();
                r.selectNodeContents(field);
                const s = getSelection();
                s?.removeAllRanges();
                s?.addRange(r);
              }
            },
          },
        ]);
      } else if (text !== "") {
        groups.push([
          {
            label: "Copy",
            icon: icon(Copy),
            shortcut: key("C"),
            run: async () => {
              await navigator.clipboard.writeText(text);
            },
          },
        ]);
      }

      if (link && !link.closest(".rs-print-link")) {
        const href = link.href;
        const sameSite = new URL(href).origin === location.origin;
        groups.push([
          {
            label: "Open link",
            icon: icon(ExternalLink),
            run: () => (sameSite ? navigate(href) : location.assign(href)),
          },
          {
            label: "Open in new tab",
            icon: icon(ExternalLink),
            run: () => {
              window.open(href, "_blank", "noopener,noreferrer");
            },
          },
          {
            label: "Copy link address",
            icon: icon(Link2),
            run: async () => {
              await navigator.clipboard.writeText(href);
            },
          },
        ]);
      }

      // On the plain page (no text, link or resume item), a few places to go.
      if (own.length === 0 && !field && !link && text === "") {
        const dark = document.documentElement.dataset.theme === "dark";
        groups.push([
          { label: "Jobs", icon: icon(Search), run: () => navigate("/") },
          ...(signedIn
            ? ([
                {
                  label: "Resumes",
                  icon: icon(FileText),
                  run: () => navigate("/resumes"),
                },
                {
                  label: "Profile",
                  icon: icon(UserRound),
                  run: () => navigate("/profile"),
                },
                {
                  label: "Settings",
                  icon: icon(Settings),
                  run: () => navigate("/settings"),
                },
              ] satisfies MenuItem[])
            : []),
          {
            label: dark ? "Light theme" : "Dark theme",
            icon: icon(dark ? Sun : Moon),
            run: () => applyTheme(dark ? "light" : "dark"),
          },
          {
            label: "Search",
            icon: icon(Search),
            shortcut: key("K"),
            run: () => {
              dispatchEvent(new Event("open-palette"));
            },
          },
        ]);
      }

      const items = groups
        .filter((g) => g.length > 0)
        .flatMap((g, i) => (i === 0 ? g : (["separator", ...g] as MenuItem[])));
      if (items.length === 0) {
        return;
      }
      e.preventDefault();
      setMenu({
        id: Date.now(),
        x: e.clientX,
        y: e.clientY,
        items,
        footer: field ? "Shift + right-click: spelling" : undefined,
      });
    };
    document.addEventListener("contextmenu", onContext);
    return () => document.removeEventListener("contextmenu", onContext);
  }, [signedIn]);

  return (
    <LazyMotion features={domAnimation}>
      <AnimatePresence>
        {menu && <Menu key={menu.id} {...menu} onClose={close} />}
      </AnimatePresence>
    </LazyMotion>
  );
}

function Menu({
  x,
  y,
  items,
  footer,
  onClose,
}: Open & { onClose: () => void }) {
  const root = useRef<HTMLDivElement>(null);

  // Keep the menu on screen, then move focus into it.
  useLayoutEffect(() => {
    const el = root.current;
    if (!el) {
      return;
    }
    const { width, height } = el.getBoundingClientRect();
    el.style.left = `${Math.max(8, Math.min(x, innerWidth - width - 8))}px`;
    el.style.top = `${Math.max(8, Math.min(y, innerHeight - height - 8))}px`;
    el.querySelector<HTMLElement>("button:not(:disabled)")?.focus({
      preventScroll: true,
    });
  }, [x, y]);

  useEffect(() => {
    const away = (e: Event) => {
      if (!root.current?.contains(e.target as Node)) {
        onClose();
      }
    };
    document.addEventListener("pointerdown", away, true);
    document.addEventListener("wheel", onClose, {
      capture: true,
      passive: true,
    });
    document.addEventListener("touchmove", onClose, {
      capture: true,
      passive: true,
    });
    document.addEventListener("astro:before-preparation", onClose);
    addEventListener("resize", onClose);
    addEventListener("blur", onClose);
    return () => {
      document.removeEventListener("pointerdown", away, true);
      document.removeEventListener("wheel", onClose, true);
      document.removeEventListener("touchmove", onClose, true);
      document.removeEventListener("astro:before-preparation", onClose);
      removeEventListener("resize", onClose);
      removeEventListener("blur", onClose);
    };
  }, [onClose]);

  const onKeyDown = (e: React.KeyboardEvent) => {
    const buttons = [
      ...(root.current?.querySelectorAll<HTMLButtonElement>(
        "button:not(:disabled)",
      ) ?? []),
    ];
    const at = buttons.indexOf(document.activeElement as HTMLButtonElement);
    if (e.key === "Escape" || e.key === "Tab") {
      e.preventDefault();
      onClose();
    } else if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      const step = e.key === "ArrowDown" ? 1 : -1;
      buttons[(at + step + buttons.length) % buttons.length]?.focus();
    } else if (e.key === "Home" || e.key === "End") {
      e.preventDefault();
      buttons[e.key === "Home" ? 0 : buttons.length - 1]?.focus();
    }
  };

  return createPortal(
    <m.div
      ref={root}
      role="menu"
      initial={{ opacity: 0, scale: 0.96 }}
      animate={{ opacity: 1, scale: 1 }}
      exit={{ opacity: 0, scale: 0.98, transition: { duration: 0.08 } }}
      transition={{ duration: 0.12, ease: [0.2, 0.7, 0.2, 1] }}
      aria-label="Actions"
      onKeyDown={onKeyDown}
      className="rs-menu"
      style={{ left: x, top: y }}
    >
      {items.map((item, i) =>
        item === "separator" ? (
          // biome-ignore lint/suspicious/noArrayIndexKey: separators have no identity
          <hr key={i} className="rs-menu-sep" />
        ) : (
          <button
            key={item.label}
            type="button"
            role="menuitem"
            disabled={item.disabled}
            className={cn("rs-menu-item", item.danger && "rs-menu-danger")}
            onClick={() => {
              onClose();
              Promise.resolve(item.run()).catch((error) =>
                toast.error(
                  error instanceof Error && error.message
                    ? error.message
                    : "That didn't work. Please try again.",
                ),
              );
            }}
          >
            {item.icon}
            <span className="flex-1">{item.label}</span>
            {item.shortcut && (
              <kbd className="rs-menu-kbd">{item.shortcut}</kbd>
            )}
          </button>
        ),
      )}
      {footer && <p className="rs-menu-foot">{footer}</p>}
    </m.div>,
    document.body,
  );
}
