import { lazy, Suspense, type ComponentType, type ReactNode } from "react";

type DynamicOptions = {
  ssr?: boolean;
  loading?: () => ReactNode;
};

/** Browser shim for `next/dynamic` supporting direct component or `{ default }` loaders. */
export default function dynamic<P extends object>(
  loader: () => Promise<ComponentType<P> | { default: ComponentType<P> }>,
  opts?: DynamicOptions,
): ComponentType<P> {
  const Lazy = lazy(async () => {
    const mod = await loader();
    return typeof mod === "function" ? { default: mod } : mod;
  });

  return function DynamicComponent(props: P) {
    const fallback = opts?.loading ? opts.loading() : null;
    return (
      <Suspense fallback={fallback}>
        <Lazy {...props} />
      </Suspense>
    );
  };
}
