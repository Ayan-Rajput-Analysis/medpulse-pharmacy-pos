import type { HTMLAttributes, ReactNode } from "react";

export type GlassVariant = "panel" | "card" | "subtle";
export type GlassPadding = "none" | "sm" | "md" | "lg";
export type GlassElement =
  | "div"
  | "section"
  | "aside"
  | "header"
  | "article"
  | "nav"
  | "main";

export interface GlassSurfaceProps extends HTMLAttributes<HTMLElement> {
  variant?: GlassVariant;
  padding?: GlassPadding;
  as?: GlassElement;
  interactive?: boolean;
  children: ReactNode;
}

const VARIANT_CLASSES: Record<GlassVariant, string> = {
  panel: "glass-panel rounded-[var(--radius-xl)]",
  card: "glass-card rounded-[var(--radius-lg)]",
  subtle: "glass-pill rounded-[var(--radius-md)]",
};

const PADDING_CLASSES: Record<GlassPadding, string> = {
  none: "",
  sm: "p-3",
  md: "p-4 sm:p-5",
  lg: "p-5 sm:p-6",
};

export function GlassSurface({
  variant = "card",
  padding = "none",
  as: Component = "div",
  interactive = false,
  className = "",
  children,
  ...rest
}: GlassSurfaceProps) {
  const classes = [
    VARIANT_CLASSES[variant],
    PADDING_CLASSES[padding],
    interactive
      ? "transition-[transform,box-shadow,border-color,background-color] duration-200 ease-[var(--ease-out)] hover:-translate-y-0.5"
      : "",
    className,
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <Component className={classes} {...rest}>
      {children}
    </Component>
  );
}
