import { Toaster as Sonner } from "sonner";

/** Messages and background work stack on the right (above the tab bar on a phone). */
export const Toaster = () => (
  <Sonner
    position="bottom-right"
    offset={20}
    mobileOffset={{ bottom: 84, left: 12, right: 12 }}
    visibleToasts={5}
    gap={10}
    toastOptions={{
      style: {
        background: "var(--popover)",
        color: "var(--popover-foreground)",
        border: "none",
        boxShadow: "var(--shadow-pop)",
        borderRadius: "12px",
        fontSize: "14px",
      },
    }}
  />
);
