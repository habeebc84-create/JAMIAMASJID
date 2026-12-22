import { resolveLocale, pageMetadata } from "@/lib/page";
import { getSiteData } from "@/lib/data/repository";
import { pick } from "@/lib/text";
import { PageShell, SectionHeading } from "@/components/Section";
import { IconShield } from "@/components/icons";

export const revalidate = 1800;
export const generateMetadata = ({ params }: PageProps<"/[locale]/donate">) =>
  pageMetadata(params, "/donate", (d) => ({ title: d.donate.pageTitle, description: d.donate.body }));

export default async function DonatePage({ params }: PageProps<"/[locale]/donate">) {
  const { locale, d, htmlLang } = await resolveLocale(params);
  const data = await getSiteData();
  const pay = data.payment;
  const date = new Intl.DateTimeFormat(htmlLang, { dateStyle: "medium", timeZone: "UTC" });
  const money = new Intl.NumberFormat(htmlLang, { style: "currency", currency: "INR" });
  return (
    <PageShell>
      <SectionHeading as="h1" eyebrow={d.nav.donate} title={d.donate.title} />
      <p className="max-w-2xl text-ink-muted">{d.donate.body}</p>
      {pay ? (
        <div className="card mt-6 max-w-xl p-6">
          <dl className="grid gap-2 sm:grid-cols-[auto_1fr]">
            <dt className="font-semibold text-heading">{d.donate.accountName}</dt><dd className="m-0">{pay.accountName}</dd>
            <dt className="font-semibold text-heading">{d.donate.upi}</dt><dd className="m-0 font-mono">{pay.upiId}</dd>
            {pay.bankDetails && (<><dt className="font-semibold text-heading">{d.donate.bank}</dt><dd className="m-0 whitespace-pre-line">{pay.bankDetails}</dd></>)}
            <dt className="font-semibold text-heading">{d.donate.verifiedOn}</dt>
            <dd className="m-0">{new Intl.DateTimeFormat(htmlLang, { dateStyle: "medium", timeZone: "Asia/Kolkata" }).format(new Date(pay.verifiedAt))}</dd>
          </dl>
          {data.donationPurposes.length > 0 && (
            <>
              <h2 className="mt-6 font-display text-2xl text-heading">{d.donate.purpose}</h2>
              <ul className="list-disc ps-5">{data.donationPurposes.map((p) => <li key={p.id}>{pick(p.title, locale)}</li>)}</ul>
            </>
          )}
        </div>
      ) : (
        <div role="status" className="card pattern pattern-fade-left mt-6 flex max-w-3xl gap-4 p-6">
          <IconShield size={40} className="shrink-0 text-accent" />
          <div>
            <h2 className="m-0 font-display text-2xl text-heading">{d.donate.pendingTitle}</h2>
            <p className="m-0 mt-2 text-ink">{d.donate.pending}</p>
          </div>
        </div>
      )}
      <section className="mt-10 max-w-3xl">
        <h2 className="font-display text-2xl text-heading">{d.donate.summaries}</h2>
        {data.financialSummaries.length ? (
          <div className="card overflow-x-auto">
            <table className="w-full text-start text-sm">
              <thead><tr>
                <th scope="col" className="p-3 text-start">{d.donate.period}</th>
                <th scope="col" className="p-3 text-start">{d.donate.donations}</th>
                <th scope="col" className="p-3 text-start">{d.donate.expenses}</th>
              </tr></thead>
              <tbody>
                {data.financialSummaries.map((summary, i) => (
                  <tr key={`${summary.start}-${summary.end}-${i}`} className="border-t border-line">
                    <th scope="row" className="p-3 text-start">{date.formatRange(new Date(summary.start), new Date(summary.end))}</th>
                    <td className="p-3 tabular-nums">{money.format(summary.donationsPaise / 100)}</td>
                    <td className="p-3 tabular-nums">{money.format(summary.expensesPaise / 100)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : <p className="text-ink-muted">{d.donate.summariesPending}</p>}
      </section>
    </PageShell>
  );
}
