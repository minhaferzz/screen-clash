/** One part of the settings card: a small heading, what it's for, then its settings. */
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
    <section className="space-y-4 border-t border-border pt-5 first:border-t-0 first:pt-0">
      <div>
        <h3 className="text-xs font-semibold uppercase tracking-widest text-foreground">{title}</h3>
        {about && <p className="mt-0.5 text-xs text-muted">{about}</p>}
      </div>
      {children}
    </section>
  );
}
