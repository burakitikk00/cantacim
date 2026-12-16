export default function Loading() {
    return (
        <main aria-busy="true" className="max-w-[1440px] w-full mx-auto px-2 sm:px-3 md:px-6 lg:px-12 pt-24 md:pt-28 pb-20 md:pb-24 relative">
            <p role="status" className="sr-only">Koleksiyon yükleniyor…</p>
            <div aria-hidden="true">
            {/* Header Skeleton */}
            <div className="flex flex-col md:flex-row justify-between items-start md:items-end mb-8 md:mb-12 gap-4 md:gap-6">
                <div className="space-y-2 md:space-y-4 w-full">
                    <div className="flex items-center gap-2">
                        <div className="h-3 w-16 bg-gray-200 rounded"></div>
                        <div className="h-3 w-4 bg-gray-200 rounded"></div>
                        <div className="h-3 w-20 bg-gray-200 rounded"></div>
                    </div>
                    <div className="h-8 md:h-10 w-3/4 max-w-sm bg-gray-200 rounded"></div>
                    <div className="h-4 w-32 bg-gray-200 rounded"></div>
                </div>

                <div className="flex items-center gap-2 sm:gap-4 w-full">
                    <div className="h-11 flex-1 md:flex-none md:w-28 bg-gray-200 rounded"></div>
                    <div className="h-11 flex-1 md:flex-none md:w-48 bg-gray-200 rounded"></div>
                </div>
            </div>

            {/* Grid Skeleton */}
            <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-4 gap-x-2 sm:gap-x-3 md:gap-x-6 gap-y-6 sm:gap-y-8 md:gap-y-12">
                {Array.from({ length: 12 }).map((_, i) => (
                    <div key={i} className="flex flex-col overflow-hidden rounded-[8px] sm:rounded-xl bg-white shadow-sm ring-1 ring-primary/5">
                        <div className="relative aspect-[4/5] bg-gray-100"></div>
                        <div className="flex flex-1 flex-col p-2 sm:p-2.5 md:p-4">
                            <div className="mb-2 space-y-2">
                                <div className="h-3 w-16 bg-gray-200 rounded"></div>
                                <div className="h-4 w-3/4 bg-gray-200 rounded"></div>
                            </div>
                            <div className="mt-auto pt-4 border-t border-primary/5 flex items-center justify-between">
                                <div className="h-5 w-20 bg-gray-200 rounded"></div>
                                <div className="h-4 w-12 bg-gray-200 rounded"></div>
                            </div>
                        </div>
                    </div>
                ))}
            </div>
            </div>
        </main>
    );
}
