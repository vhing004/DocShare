export default function ExamDetailLoading() {
  return (
    <div className="mx-auto max-w-5xl space-y-6 px-4 py-8">
      <div className="h-5 w-32 animate-pulse rounded bg-subtle" />
      <div className="h-48 animate-pulse rounded-2xl bg-subtle" />
      <div className="grid gap-4 md:grid-cols-2">
        <div className="h-44 animate-pulse rounded-2xl bg-subtle" />
        <div className="h-44 animate-pulse rounded-2xl bg-subtle" />
      </div>
    </div>
  )
}
