/** One part of the Settings page: a card with a heading, what it's for, then its settings. */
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
    // min-w-0: without it the card grows to fit the inputs' default width and the page
    // scrolls sideways on narrow phones.
    <section className="card min-w-0 space-y-4 p-5">
      <div>
        <h2 className="font-display text-2xl tracking-wide text-gold">{title}</h2>
        {about && <p className="text-sm text-muted">{about}</p>}
      </div>
      {children}
    </section>
  );
}
