import type { ReactNode } from "react";

export type MenuItem =
  | {
      label: string;
      icon?: ReactNode;
      /** Shown on the right, e.g. "⌘C". */
      shortcut?: string;
      run: () => void | Promise<void>;
      danger?: boolean;
      disabled?: boolean;
    }
  | "separator";

const provided = new WeakMap<Event, MenuItem[]>();

/**
 * A part of the page adds its own items to the right-click that is happening.
 * The app-wide menu (ContextMenu) reads them, adds the common ones for text,
 * links and the page, and shows the lot.
 */
export const provideMenuItems = (event: Event, items: MenuItem[]) => {
  provided.set(event, [...(provided.get(event) ?? []), ...items]);
};

export const providedMenuItems = (event: Event) => provided.get(event) ?? [];
