/**
 * One part of the Settings page: a card with a heading, what it's for, then its settings.
 * On wide screens the heading sits on the left with the settings beside it; on phones it
 * stacks above them.
 */
export function SettingsSection({
  title,
  about,
  children,
}: {
  title: string;
  about?: string;
  children: React.ReactNode;
}) {
  return (
    // min-w-0 (here and on the settings column): without it the card grows to fit the
    // inputs' default width and the page scrolls sideways on narrow phones.
    <section className="card min-w-0 space-y-4 p-5 md:grid md:grid-cols-[14rem_minmax(0,1fr)] md:gap-x-10 md:space-y-0 md:p-6">
      <div>
        <h2 className="font-display text-2xl tracking-wide text-gold">{title}</h2>
        {about && <p className="text-sm text-muted md:mt-1">{about}</p>}
      </div>
      <div className="min-w-0 space-y-4">{children}</div>
    </section>
  );
}
