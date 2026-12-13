import type * as React from "react";
import { Toaster as Sonner, type ToasterProps } from "sonner";

function Toaster(props: ToasterProps) {
  return (
    <Sonner
      theme="dark"
      position="bottom-right"
      style={
        {
          "--normal-bg": "oklch(0.195 0.005 286)",
          "--normal-text": "var(--foreground)",
          "--normal-border": "oklch(1 0 0 / 0.1)",
          "--border-radius": "6px",
        } as React.CSSProperties
      }
      toastOptions={{ className: "font-sans" }}
      {...props}
    />
  );
}

export { Toaster };
