/** Three red lights, then green: the race is off. `lit` is how many are on; 4 is GO. */
export function StartingLights({ lit }: { lit: number }) {
  const go = lit > 3;
  return (
    <div aria-live="polite" className="flex items-center gap-3">
      {[1, 2, 3].map((i) => (
        <span
          key={i}
          className={`h-6 w-6 rounded-full border border-black/50 transition duration-150 sm:h-8 sm:w-8 ${
            go
              ? "bg-emerald-400 shadow-[0_0_18px_rgba(52,211,153,0.9)]"
              : lit >= i
                ? "bg-marquee shadow-[0_0_18px_rgba(255,77,94,0.9)]"
                : "bg-surface-2"
          }`}
        />
      ))}
      {go && (
        <span className="slam-in font-display text-3xl tracking-widest text-emerald-400">GO!</span>
      )}
    </div>
  );
}
