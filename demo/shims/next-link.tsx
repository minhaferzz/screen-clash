import type { AnchorHTMLAttributes } from "react";

type LinkProps = AnchorHTMLAttributes<HTMLAnchorElement> & { href: string };

/** Browser shim for `next/link` in the static games demo. */
export default function Link({ href, ...rest }: LinkProps) {
  return <a href={href} {...rest} />;
}
