import { type ReactNode, useEffect, useLayoutEffect, useRef } from "react";
import { createPortal } from "react-dom";
import { cn } from "@/lib/cn";

export type MenuItem = {
  label: string;
  icon: ReactNode;
  run: () => void;
  danger?: boolean;
};

type Props = {
  x: number;
  y: number;
  /** What the menu is about, read out by screen readers. */
  label: string;
  items: MenuItem[];
  onClose: () => void;
};

/**
 * The right-click menu for a bullet or an entry. It only opens on the empty page
 * around the text, so the browser's own menu (spelling, copy, paste) stays on
 * the words. Arrow keys move, Enter picks, Escape closes.
 */
export default function ResumeMenu({ x, y, label, items, onClose }: Props) {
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
    el.querySelector<HTMLElement>("button")?.focus();
  }, [x, y]);

  useEffect(() => {
    const away = (e: Event) => {
      if (!root.current?.contains(e.target as Node)) {
        onClose();
      }
    };
    document.addEventListener("pointerdown", away, true);
    document.addEventListener("scroll", onClose, true);
    addEventListener("resize", onClose);
    addEventListener("blur", onClose);
    return () => {
      document.removeEventListener("pointerdown", away, true);
      document.removeEventListener("scroll", onClose, true);
      removeEventListener("resize", onClose);
      removeEventListener("blur", onClose);
    };
  }, [onClose]);

  const onKeyDown = (e: React.KeyboardEvent) => {
    const buttons = [...(root.current?.querySelectorAll("button") ?? [])];
    const at = buttons.indexOf(document.activeElement as HTMLButtonElement);
    if (e.key === "Escape") {
      e.preventDefault();
      onClose();
    } else if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      const step = e.key === "ArrowDown" ? 1 : -1;
      buttons[(at + step + buttons.length) % buttons.length]?.focus();
    } else if (e.key === "Tab") {
      e.preventDefault();
      onClose();
    }
  };

  return createPortal(
    <div
      ref={root}
      role="menu"
      aria-label={label}
      onKeyDown={onKeyDown}
      className="rs-menu"
      style={{ left: x, top: y }}
    >
      {items.map((item) => (
        <button
          key={item.label}
          type="button"
          role="menuitem"
          className={cn("rs-menu-item", item.danger && "rs-menu-danger")}
          onClick={() => {
            onClose();
            item.run();
          }}
        >
          {item.icon}
          {item.label}
        </button>
      ))}
    </div>,
    document.body,
  );
}
