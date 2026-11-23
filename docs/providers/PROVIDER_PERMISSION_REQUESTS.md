# Provider permission requests and the IPO Guru API evaluation (A07, Track C)

Status: drafts for the owner to send. **Nothing has been sent, and no account, key, plan or terms has been taken up.** Publicly accessible JSON is not treated as a grant of commercial rights.

## 1. Request to XDQ Labs (Xflot) — draft

> **To:** XDQ Labs Private Limited, through the contact route published at https://www.xflot.com/contact
> **Subject:** Permission request: commercial use of the Xflot public market API by IPO STAT
>
> Hello,
>
> We are building IPO STAT, an IPO research website for Indian Mainboard and SME offerings. We have read your API documentation (https://www.xflot.com/api-docs) and your Terms (https://www.xflot.com/terms, effective 23 September 2026). Section 5 permits use "for your own information and your own investing", so we are asking before we use the data in our product.
>
> We plan to call `GET /api/public/market/ipos` and `GET /api/public/market/ipos/:slug` from our server only. We would poll no more than once a minute, credit Xflot with a link, and keep your disclaimer and the `gmpDisputed` flag with the data. Could you confirm in writing whether IPO STAT may:
>
> 1. **Display** Xflot IPO facts, subscription figures and GMP on a commercial website, including one with paid features?
> 2. **Store or cache** the data in our own PostgreSQL database? If so, for how long?
> 3. **Display historical observations and derived analytics**, such as day-by-day GMP history, charts, and comparisons of GMP with listing outcomes?
> 4. **Serve the data through restricted internal research APIs** that only our own frontend consumes? These are not public, and we do not resell raw data.
> 5. **Keep historical observations** we have already stored after our access ends? If not, what deletion do you require?
>
> It would also help to know:
>
> - whether a paid or contractual tier exists for this use;
> - the exact attribution wording you require;
> - any rate limit beyond "once a minute";
> - whether the upstream sources behind the GMP history (for example the `source` field) carry their own restrictions.
>
> Thank you,
> [Name], [Role], IPO STAT
> [Contact details]

## 2. IPO Guru developer API — does the paid Standard plan give a clearer contractual path?

Source: https://www.ipoguru.in/ipo-gmp-details-developer-api, read 2026-11-23. Statements marked "verbatim" were checked against the page HTML.

**Answer: yes, it is clearer than Xflot on commercial use, but it is not complete.**

| Question | IPO Guru API, Standard plan | Xflot |
| --- | --- | --- |
| Commercial use | Verbatim FAQ: "Can I use the IPO API for commercial projects? Yes, on any paid plan." The free tier is "for evaluation and non-commercial use only". | Not granted. The terms allow personal use only |
| Redistribution | Verbatim: "Raw responses may not be resold, redistributed, or republished as a competing data feed." A website that displays the data is allowed. | Not addressed for free data |
| Attribution | Verbatim: a readable "Data by IPO Guru" link wherever the data appears, on every plan. A key may be paused if the credit is missing. | "Attribute Xflot with a link back" |
| Advice framing | Verbatim: presenting GMP "as a prediction of listing gains is both against these terms and a regulatory problem for you". | A disclaimer must accompany the data |
| Data in the Standard plan | IPO facts, price band, lot size, dates, live GMP, **day-by-day GMP history**, **subscription by category**, anchor allocations. 1,000 requests a day, 20 a minute | Similar fields. Subscription was empty in our probe |
| Price | ₹299 a month or ₹2,990 a year | Free |
| Storage, caching and history in our own database | Only "cache on your side … 5–15 minutes" (verbatim best practice). **No stated right to keep data long term** | Not addressed |
| On termination | Not stated | Not stated |
| Written agreement | None for Standard. Only Enterprise mentions "a signed contract" | None |
| Conflicting document | The site-wide Terms license material "for your own personal use" and forbid redistribution, with no carve-out for the API | The Terms give personal use only |
| How to get access | A key is issued by email or through the developer login, after paying for a plan | No key needed |

**Recommendation:** IPO Guru Standard is the more likely route.

- Before paying, ask IPO Guru (by email or through https://www.ipoguru.in/contact-us) to confirm in writing the same five points as in §1, especially storage and retention of history.
- In the same message, ask for written confirmation that commercial use of the **widget** is allowed, given the personal-use wording in its Terms.
- Buying a plan and creating a developer account are owner decisions, because they involve spending money and accepting terms.

### IPO Guru confirmation — draft

> **Subject:** Licence confirmation before subscribing to the IPO Guru API (Standard) and embedding the GMP widget
>
> Hello,
>
> We intend to subscribe to your Standard API plan for IPO STAT, a commercial IPO research website, and to embed your GMP widget. Your API page says commercial use is allowed on any paid plan, while your site Terms (https://www.ipoguru.in/terms-conditions) refer to personal use only. Could you confirm in writing that, on a paid plan, we may:
>
> 1. display API data on a commercial website, with the required credit;
> 2. store API responses in our own database beyond a short-term cache, and for how long;
> 3. display historical GMP and subscription observations and derived analytics (for example charts and GMP compared with listing outcomes);
> 4. serve the data through internal APIs that only our own frontend consumes (not resold, and not offered as a feed);
> 5. keep stored historical observations after the subscription ends, or tell us what deletion you require;
>
> and that the free GMP widget may be embedded unchanged on a commercial website.
>
> Thank you,
> [Name], [Role], IPO STAT
