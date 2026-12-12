-- Study sample, read-only, from the served first-party view only
-- (public.disclosure_api_v1_rows: House Clerk and Senate eFD rows Veridion
-- collected itself; commercial-feed rows are excluded by the view).
--
-- Two cohorts:
--   stratified  130 House + 35 Senate periodic transaction reports per filing
--               year, 2015-01-01 .. 2026-12-10, ordered within each year by
--               md5(source:document_id:seed) so anyone with the same rows
--               draws the same filings.
--   census      every remaining report filed 2026-07-01 .. 2026-12-10, so the
--               after-cutoff group is the whole population, not a sample.
-- Only reports with a single filing date are used.
-- The served view is read once (materialized) and every later step works on
-- that copy. Measured 2026-12-11: 1,980 stratified reports / 25,022 lines and
-- 200 census reports / 2,713 lines.
with served as materialized (
  select source_system, document_id, filed_date, member_id, full_name, chamber, party, state, district, ticker,
         asset_name, asset_description, asset_type, transaction_type, amount_range, owner_label,
         source_line_number, receipt_url, first_observed_at
  from public.disclosure_api_v1_rows
  where source_system in ('house_clerk', 'senate_efd')
    and filed_date >= date '2015-01-01' and filed_date <= date '2026-12-10'
    and document_id is not null
), docs as (
  select source_system, document_id, min(filed_date) as filed_date, count(distinct filed_date) as n_dates
  from served
  group by source_system, document_id
), ranked as (
  select *, row_number() over (
           partition by source_system, extract(year from filed_date)
           order by md5(source_system || ':' || document_id || ':vtib-20261211')) as rk
  from docs
  where n_dates = 1
), picked as (
  select source_system, document_id, filed_date,
         case when (source_system = 'house_clerk' and rk <= 130) or (source_system = 'senate_efd' and rk <= 35)
              then 'stratified' else 'census' end as cohort
  from ranked
  where (source_system = 'house_clerk' and rk <= 130)
     or (source_system = 'senate_efd' and rk <= 35)
     or filed_date >= date '2026-07-01'
)
select p.cohort, p.source_system, p.document_id, p.filed_date::text as filed_date,
       s.member_id, s.full_name, s.chamber, s.party, s.state, s.district, s.ticker,
       s.asset_name, s.asset_description, s.asset_type, s.transaction_type, s.amount_range,
       s.owner_label, s.source_line_number, s.receipt_url,
       s.first_observed_at::text as first_observed_at
from picked p
join served s
  on s.source_system = p.source_system and s.document_id = p.document_id
order by p.source_system, p.filed_date, p.document_id, s.source_line_number nulls last;
