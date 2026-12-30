begin;
alter table public.telegram_bindings drop constraint if exists telegram_bindings_chat_id_check;
alter table public.telegram_bindings add constraint telegram_bindings_chat_id_check check (chat_id <> 0);
commit;
