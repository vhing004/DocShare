export default function ExamsLibraryLoading() {
  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-4">
        <div className="space-y-2">
          <div className="h-8 w-64 animate-pulse rounded-xl bg-subtle" />
          <div className="h-4 w-96 max-w-full animate-pulse rounded-lg bg-subtle" />
        </div>
        <div className="h-10 w-32 animate-pulse rounded-xl bg-subtle" />
      </div>

      <div className="h-32 animate-pulse rounded-2xl bg-subtle" />

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
        {Array.from({ length: 6 }).map((_, i) => (
          <div key={i} className="h-52 animate-pulse rounded-2xl bg-subtle" />
        ))}
      </div>
    </div>
  )
}
