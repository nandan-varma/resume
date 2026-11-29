import { LogOut, Monitor, Moon, Settings, Sun } from "lucide-react";
import { AnimatePresence, domAnimation, LazyMotion, m } from "motion/react";
import { useEffect, useRef, useState } from "react";
import { cn } from "@/lib/cn";
import { applyTheme, savedTheme, type ThemeChoice } from "@/lib/theme";

const THEMES = [
  { value: "system", label: "Auto", Icon: Monitor },
  { value: "light", label: "Light", Icon: Sun },
  { value: "dark", label: "Dark", Icon: Moon },
] as const;

/** The one account control: settings, theme and sign out behind your initial. */
export default function UserMenu({
  name,
  email,
  current,
}: {
  name: string;
  email: string;
  /** On the settings page, so the button reads as "you are here". */
  current: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [theme, setTheme] = useState<ThemeChoice>("system");
  const root = useRef<HTMLDivElement>(null);
  const initial = (name || email).charAt(0).toUpperCase();

  useEffect(() => setTheme(savedTheme()), []);

  useEffect(() => {
    if (!open) {
      return;
    }
    const away = (e: Event) => {
      if (!root.current?.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpen(false);
        root.current?.querySelector("button")?.focus();
      }
    };
    const close = () => setOpen(false);
    document.addEventListener("pointerdown", away, true);
    document.addEventListener("keydown", key);
    document.addEventListener("astro:before-preparation", close);
    return () => {
      document.removeEventListener("pointerdown", away, true);
      document.removeEventListener("keydown", key);
      document.removeEventListener("astro:before-preparation", close);
    };
  }, [open]);

  const signOut = async () => {
    const { authClient } = await import("@/lib/auth-client");
    await authClient.signOut();
    window.location.assign("/");
  };

  return (
    <LazyMotion features={domAnimation}>
      <div ref={root} className="relative">
        <button
          type="button"
          aria-label="Account"
          aria-haspopup="menu"
          aria-expanded={open}
          onClick={() => setOpen((o) => !o)}
          className={cn(
            "press flex size-9 items-center justify-center rounded-full bg-muted text-sm font-semibold transition-shadow hover:ring-2 hover:ring-border",
            (open || current) && "ring-2 ring-primary/50",
          )}
        >
          {initial}
        </button>
        <AnimatePresence>
          {open && (
            <m.div
              role="menu"
              aria-label="Account"
              initial={{ opacity: 0, scale: 0.96, y: -4 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.98, transition: { duration: 0.08 } }}
              transition={{ duration: 0.14, ease: [0.2, 0.7, 0.2, 1] }}
              style={{ transformOrigin: "top right" }}
              className="absolute top-[calc(100%+8px)] right-0 z-50 w-64 rounded-xl bg-popover p-1.5 text-popover-foreground shadow-[var(--shadow-pop)]"
            >
              <div className="px-2.5 py-2">
                <p className="truncate font-medium">{name || email}</p>
                {name && (
                  <p className="truncate text-muted-foreground">{email}</p>
                )}
              </div>
              <hr className="my-1 border-border" />
              <a
                href="/settings"
                role="menuitem"
                className="flex items-center gap-2.5 rounded-md px-2.5 py-2 transition-colors hover:bg-accent [@media(pointer:coarse)]:py-3"
              >
                <Settings className="size-4 text-muted-foreground" /> Settings
              </a>
              <fieldset className="my-1 grid grid-cols-3 gap-1 rounded-lg border-0 bg-muted p-1">
                <legend className="sr-only">Theme</legend>
                {THEMES.map(({ value, label, Icon }) => (
                  <button
                    key={value}
                    type="button"
                    role="menuitemradio"
                    aria-checked={theme === value}
                    aria-label={label}
                    title={label}
                    onClick={() => {
                      setTheme(value);
                      applyTheme(value);
                    }}
                    className={cn(
                      "flex h-8 items-center justify-center rounded-md text-muted-foreground transition-colors [@media(pointer:coarse)]:h-10",
                      theme === value
                        ? "bg-card text-foreground shadow-sm"
                        : "hover:text-foreground",
                    )}
                  >
                    <Icon className="size-4" />
                  </button>
                ))}
              </fieldset>
              <button
                type="button"
                role="menuitem"
                onClick={signOut}
                className="flex w-full items-center gap-2.5 rounded-md px-2.5 py-2 text-left transition-colors hover:bg-accent [@media(pointer:coarse)]:py-3"
              >
                <LogOut className="size-4 text-muted-foreground" /> Sign out
              </button>
            </m.div>
          )}
        </AnimatePresence>
      </div>
    </LazyMotion>
  );
}
