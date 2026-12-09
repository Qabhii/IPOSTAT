# IPO Guru contract fixtures (test only)

These JSON files follow the response structure of the IPO Guru v2 API
(`success`, `plan`, `data`, nested `timeline`/`issue`/`listing`/`gmp` blocks) so the
adapter's validation and normalization can be tested.

**Provenance.** All company names, slugs, symbols and codes are fictional and were
authored for this repository ("Fixture ... Test Ltd"). URLs use the provider's host
name only because the adapter validates it; their paths point at fictional slugs.
No provider response is stored here. Numeric values are arbitrary test values.

They are used only by the adapter contract tests and must never be loaded by
application code.
