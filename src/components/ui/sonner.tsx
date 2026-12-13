import type * as React from "react";
import { Toaster as Sonner, type ToasterProps } from "sonner";

function Toaster(props: ToasterProps) {
  return (
    <Sonner
      theme="dark"
      position="bottom-right"
      style={
        {
          "--normal-bg": "oklch(0.18 0.022 295 / 0.92)",
          "--normal-text": "var(--foreground)",
          "--normal-border": "oklch(1 0 0 / 0.1)",
          "--border-radius": "0.875rem",
        } as React.CSSProperties
      }
      toastOptions={{ className: "font-sans backdrop-blur-xl" }}
      {...props}
    />
  );
}

export { Toaster };
