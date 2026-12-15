-- Only the execution key and a server-defined recipe, never inputs, outputs or provider errors.
create table if not exists pro_model_retry (
  tenant_id text not null, user_id text not null, run_id text not null,
  job text not null, state text not null, method integer, recipe_hash text, skill text,
  created_at timestamptz not null default current_timestamp,
  primary key (tenant_id, user_id, run_id)
);
create index if not exists pro_model_retry_saved on pro_model_retry(tenant_id,user_id,job,created_at desc) where state='saved';
alter table pro_model_retry enable row level security;
revoke all on pro_model_retry from public, anon, authenticated;
