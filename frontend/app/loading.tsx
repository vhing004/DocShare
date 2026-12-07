export default function RootLoading() {
  return (
    <div className="min-h-screen bg-canvas">
      <div className="h-16 border-b border-slate-200 bg-surface dark:border-slate-800" />
      <div className="mx-auto max-w-6xl space-y-6 px-4 py-10">
        <div className="h-48 animate-pulse rounded-3xl bg-subtle" />
        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          <div className="h-44 animate-pulse rounded-2xl bg-subtle" />
          <div className="h-44 animate-pulse rounded-2xl bg-subtle" />
          <div className="h-44 animate-pulse rounded-2xl bg-subtle" />
        </div>
      </div>
    </div>
  )
}
