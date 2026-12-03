import clsx from "clsx";

const WIDTHS = { narrow: "max-w-md", normal: "max-w-5xl", wide: "max-w-[1440px]" } as const;

/** The page container: centred, with the standard side gutter (16 px on phones) and top/bottom space. */
export function Page({
  width = "normal",
  className,
  ...props
}: React.HTMLAttributes<HTMLDivElement> & { width?: keyof typeof WIDTHS }) {
  return <div className={clsx("mx-auto w-full px-4 py-8 sm:px-6", WIDTHS[width], className)} {...props} />;
}
