/** The markup of a SEBI filing list, for invented issuers. */
export function row(date: string, title: string, slug: string, abridged?: string): string {
  const nested = abridged
    ? `<br /> ( <a href='https://www.sebi.gov.in/docs/${slug}.pdf' target='_blank' title='${abridged}'>${abridged}</a> )`
    : "";
  return `<tr role='row' class='odd'><td>${date}</td><td><a href="https://www.sebi.gov.in/filings/${slug}.html" target="_blank" title="${title}" class="points">${title}${nested}</a></td></tr>`;
}

export function listPage(rows: string[]): string {
  return `<html><p>1 to ${rows.length} of ${rows.length} records</p><table><tbody>${rows.join("\n")}</tbody></table></html>`;
}
