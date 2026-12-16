-- Only the execution key and a server-defined recipe, never inputs, outputs or provider errors.
create table if not exists pro_model_retry (
  tenant_id text not null, user_id text not null, run_id text not null,
  job text not null, state text not null, method integer, recipe_hash text, skill text,
  created_at timestamptz not null default current_timestamp,
  saved_at timestamptz,
  primary key (tenant_id, user_id, run_id)
);
alter table pro_model_retry add column if not exists saved_at timestamptz;
create index if not exists pro_model_retry_saved_at on pro_model_retry(tenant_id,user_id,job,saved_at desc nulls last,run_id desc) where state='saved';
alter table pro_model_retry enable row level security;
revoke all on pro_model_retry from public, anon, authenticated;
