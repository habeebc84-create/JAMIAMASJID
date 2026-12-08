import { MosqueMark } from "@/components/icons";

export default function Loading() {
  return (
    <div role="status" className="mx-auto flex min-h-[calc(100svh-4.5rem)] flex-col items-center justify-center gap-4 px-4 py-12 text-center text-heading">
      <div className="page-loading-mark relative grid size-24 place-items-center rounded-full bg-surface">
        <MosqueMark size={48} />
      </div>
      <p className="page-loading-label m-0 text-sm font-semibold">
        <span lang="en">Loading…</span>
        <span lang="te">లోడ్ అవుతోంది…</span>
        <span lang="ur">لوڈ ہو رہا ہے…</span>
        <span lang="ar">جارٍ التحميل…</span>
      </p>
    </div>
  );
}
