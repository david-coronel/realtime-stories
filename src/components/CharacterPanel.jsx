function CharacterCard({ character, active }) {
  return (
    <article
      className={`flex flex-col gap-2 rounded-2xl border px-4 py-3 transition ${
        active
          ? 'border-accent/70 bg-accent/15 text-accent shadow-glow'
          : 'border-white/5 bg-slate-800/40 text-slate-200 hover:border-white/20'
      }`}
    >
      <div className="flex items-center justify-between gap-4">
        <div>
          <h4 className="font-display text-lg text-white">{character.name}</h4>
          <p className="text-xs uppercase tracking-[0.25rem] text-slate-400/70">
            {character.role ?? 'Companion'} · {character.race ?? 'Unknown'}
          </p>
        </div>
        <div
          className={`flex h-10 w-10 items-center justify-center rounded-full border text-sm font-semibold ${
            active ? 'border-accent/60 bg-accent/20 text-accent' : 'border-white/10 bg-slate-900/70'
          }`}
        >
          {character.name?.[0] ?? '?'}
        </div>
      </div>
      <p className="text-sm text-slate-300/80">
        {character.description ?? 'Traveling companion on the road to Erebor.'}
      </p>
    </article>
  );
}

export default function CharacterPanel({ characters, activeCharacterIds, loading }) {
  return (
    <section className="flex-1 overflow-hidden rounded-2xl border border-white/10 bg-slate-900/40">
      <header className="border-b border-white/5 px-4 py-3">
        <h3 className="font-display text-lg text-white">Companions</h3>
        <p className="text-xs uppercase tracking-[0.3rem] text-slate-400/60">
          Company of Thorin Oakenshield
        </p>
      </header>

      <div className="max-h-[320px] space-y-3 overflow-y-auto px-4 py-3">
        {loading ? (
          <p className="text-sm text-slate-300/70">Gathering the Company...</p>
        ) : (
          characters.map((character) => (
            <CharacterCard
              key={character.id}
              character={character}
              active={activeCharacterIds.has(character.id)}
            />
          ))
        )}
      </div>
    </section>
  );
}
