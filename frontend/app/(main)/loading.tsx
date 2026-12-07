export default function MainLoading() {
  return (
    <div className="space-y-6">
      <div className="h-10 w-64 animate-pulse rounded-xl bg-subtle" />
      <div className="h-24 animate-pulse rounded-2xl bg-subtle" />
      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        <div className="h-48 animate-pulse rounded-2xl bg-subtle" />
        <div className="h-48 animate-pulse rounded-2xl bg-subtle" />
        <div className="h-48 animate-pulse rounded-2xl bg-subtle" />
      </div>
    </div>
  )
}
