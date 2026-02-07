function LocationDetail({ label, value }) {
  return (
    <div className="flex flex-col">
      <span className="text-xs uppercase tracking-[0.3rem] text-slate-400/70">{label}</span>
      <span className="font-medium text-slate-100">{value ?? 'Unknown'}</span>
    </div>
  );
}

export default function LocationPanel({ location, currentEvent, loading }) {
  const locationName = location?.name ?? 'Unknown location';
  const locationType = location?.type ?? '—';
  const locationRegion = location?.region ?? '—';

  return (
    <section className="rounded-2xl border border-white/10 bg-slate-900/60 p-5">
      <header className="mb-3">
        <h3 className="font-display text-xl text-white">Current Location</h3>
        <p className="text-xs uppercase tracking-[0.25rem] text-slate-400/70">
          {loading ? 'Charting the map...' : 'Following the trail'}
        </p>
      </header>

      {loading ? (
        <div className="space-y-3 text-sm text-slate-300/70">
          <p>Connecting with Shirewaystones...</p>
          <p>Please hold.</p>
        </div>
      ) : (
        <>
          <div className="mb-4">
            <p className="text-sm text-slate-300/80">Scene</p>
            <h4 className="font-display text-2xl text-white">{locationName}</h4>
          </div>
          <div className="mb-4 space-y-2 text-sm text-slate-300/80">
            <p>{location?.description ?? 'Details forthcoming from the Red Book.'}</p>
          </div>
          <div className="grid grid-cols-2 gap-4 text-sm">
            <LocationDetail label="Type" value={locationType} />
            <LocationDetail label="Region" value={locationRegion} />
            <LocationDetail
              label="Event ID"
              value={currentEvent?.id?.toUpperCase() ?? '—'}
            />
            <LocationDetail
              label="Story Beat"
              value={currentEvent?.event ?? '—'}
            />
          </div>
        </>
      )}
    </section>
  );
}
