-- Process GPT Lite seed (idempotent). psql -v tenant=<id>

-- storage buckets the services write to
insert into storage.buckets (id, name, public) values
  ('files', 'files', true),
  ('deepagent_files', 'deepagent_files', true),
  ('deep_research_files', 'deep_research_files', true),
  ('artifacts', 'artifacts', false)
on conflict (id) do nothing;

-- panel apps' db tier lives in its own schema; PostgREST must expose it
alter role authenticator set pgrst.db_schemas = 'public,storage,graphql_public,panel_data';

-- the tenant and the MCP servers its agents use (container addresses; {{user_jwt}} is filled
-- per request by deepagents)
insert into public.tenants (id) values (:'tenant') on conflict (id) do nothing;

update public.tenants
   set mcp = jsonb_set(coalesce(mcp, '{}'::jsonb), '{mcpServers}',
         coalesce(mcp->'mcpServers', '{}'::jsonb) || jsonb_build_object(
           'office-mcp', jsonb_build_object('url', 'http://office-mcp:1192/mcp/', 'type', 'streamable-http', 'enabled', true),
           'process-gpt-office', jsonb_build_object('url', 'http://office-host:5390/office/mcp', 'type', 'streamable-http', 'enabled', true,
               'headers', jsonb_build_object('Authorization', 'Bearer {{user_jwt}}')),
           'pgpt-folders', jsonb_build_object('url', 'http://server:8787/mcp/folders', 'type', 'streamable-http', 'enabled', true,
               'headers', jsonb_build_object('Authorization', 'Bearer {{user_jwt}}', 'X-Conversation-Id', '{{conversation_id}}')),
           'pgpt-panelapps', jsonb_build_object('url', 'http://server:8787/mcp/panelapps', 'type', 'streamable-http', 'enabled', true,
               'headers', jsonb_build_object('Authorization', 'Bearer {{user_jwt}}')),
           'pgpt-improve', jsonb_build_object('url', 'http://server:8787/mcp/improve', 'type', 'streamable-http', 'enabled', true,
               'headers', jsonb_build_object('Authorization', 'Bearer {{user_jwt}}')),
           'pgpt-team', jsonb_build_object('url', 'http://server:8787/mcp/team', 'type', 'streamable-http', 'enabled', true,
               'headers', jsonb_build_object('Authorization', 'Bearer {{user_jwt}}')),
           -- 「내 계정으로 보내기」: a mail the agent writes goes out from the person's own mailbox after they press 보내기 on its card;
           -- X-Conversation-Id ({{conversation_id}}, filled by deepagents) says which chat the card goes in
           'pgpt-mail', jsonb_build_object('url', 'http://server:8787/mcp/mail', 'type', 'streamable-http', 'enabled', true,
               'headers', jsonb_build_object('Authorization', 'Bearer {{user_jwt}}', 'X-Conversation-Id', '{{conversation_id}}')),
           -- the built-in browser the agent calls in its turn, and the person's own Google (Gmail · Calendar · Drive, with the account they
           -- connected): the task card or the connect button goes in the chat X-Conversation-Id names
           'pgpt-browser', jsonb_build_object('url', 'http://server:8787/mcp/browser', 'type', 'streamable-http', 'enabled', true,
               'headers', jsonb_build_object('Authorization', 'Bearer {{user_jwt}}', 'X-Conversation-Id', '{{conversation_id}}')),
           'pgpt-google', jsonb_build_object('url', 'http://server:8787/mcp/google', 'type', 'streamable-http', 'enabled', true,
               'headers', jsonb_build_object('Authorization', 'Bearer {{user_jwt}}', 'X-Conversation-Id', '{{conversation_id}}')),
           -- LiteLLM's models other than chat (speech → text first: transcribe_audio), with the server's own transcription settings
           'pgpt-models', jsonb_build_object('url', 'http://server:8787/mcp/models', 'type', 'streamable-http', 'enabled', true,
               'headers', jsonb_build_object('Authorization', 'Bearer {{user_jwt}}'))
         ), true)
 where id = :'tenant';
