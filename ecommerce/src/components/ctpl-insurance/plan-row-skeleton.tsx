export function PlanRowSkeleton() {
  return (
    <div
      aria-hidden="true"
      className="animate-pulse rounded-lg border border-[#dfe7df] bg-white p-5 dark:border-[#3d4140] dark:bg-[#262828]"
    >
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3">
          <div className="h-10 w-24 rounded-md bg-[#f1f2f0] dark:bg-[#303232]" />
          <div className="space-y-2">
            <div className="h-5 w-40 rounded bg-[#f1f2f0] dark:bg-[#303232]" />
            <div className="h-4 w-28 rounded bg-[#f1f2f0] dark:bg-[#303232]" />
          </div>
        </div>
        <div className="flex items-center justify-between gap-4 sm:justify-end">
          <div className="h-7 w-24 rounded bg-[#f1f2f0] dark:bg-[#303232]" />
          <div className="h-11 w-32 rounded-md bg-[#f1f2f0] dark:bg-[#303232]" />
        </div>
      </div>
      <div className="mt-4 grid grid-cols-1 gap-2 sm:grid-cols-3">
        <div className="h-4 w-full rounded bg-[#f1f2f0] dark:bg-[#303232]" />
        <div className="h-4 w-full rounded bg-[#f1f2f0] dark:bg-[#303232]" />
        <div className="h-4 w-3/4 rounded bg-[#f1f2f0] dark:bg-[#303232]" />
      </div>
    </div>
  )
}
