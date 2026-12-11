-- Cross-user isolation tests (spec §15.3). Any failed assertion aborts with an error.
\set ON_ERROR_STOP on
begin;

insert into auth.users values ('00000000-0000-0000-0000-00000000000a'), ('00000000-0000-0000-0000-00000000000b');
do $$ begin
  assert (select count(*) from public.users) = 2, 'signup trigger did not create profiles';
  assert (select count(*) from public.user_preferences) = 2, 'signup trigger did not create preferences';
end $$;

-- Alice creates data
set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000a', true);
insert into public.goals (id, title) values ('10000000-0000-0000-0000-00000000000a', 'Diploma');
insert into public.tasks (id, title, goal_id) values ('20000000-0000-0000-0000-00000000000a', 'Ripetizioni', '10000000-0000-0000-0000-00000000000a');
do $$ begin
  assert (select count(*) from public.audit_logs where action = 'tasks.insert') = 1, 'task insert was not audited';
  assert (select actor from public.audit_logs where action = 'tasks.insert') = 'user', 'audit actor should be user';
end $$;

-- Bob sees nothing of Alice's
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000b', true);
do $$ begin
  assert (select count(*) from public.tasks) = 0, 'Bob can read Alice tasks';
  assert (select count(*) from public.goals) = 0, 'Bob can read Alice goals';
  assert (select count(*) from public.audit_logs) = 0, 'Bob can read Alice audit log';
  assert (select count(*) from public.users) = 1, 'Bob can read other user profiles';
end $$;

-- Bob cannot update or delete Alice's task (silently affects 0 rows under RLS)
update public.tasks set title = 'hacked' where id = '20000000-0000-0000-0000-00000000000a';
delete from public.tasks where id = '20000000-0000-0000-0000-00000000000a';

-- Bob cannot insert a row claiming to be Alice
do $$ begin
  begin
    insert into public.tasks (user_id, title) values ('00000000-0000-0000-0000-00000000000a', 'spoof');
    raise exception 'spoofed user_id was accepted';
  exception when insufficient_privilege then null;
  end;
end $$;

-- Bob cannot link his own task to Alice's goal (composite FK)
do $$ begin
  begin
    insert into public.tasks (title, goal_id) values ('steal', '10000000-0000-0000-0000-00000000000a');
    raise exception 'cross-user goal link was accepted';
  exception when foreign_key_violation then null;
  end;
end $$;

-- Back to Alice: her task is intact; audit log is append-only
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000a', true);
do $$ begin
  assert (select title from public.tasks where id = '20000000-0000-0000-0000-00000000000a') = 'Ripetizioni',
    'Alice task was modified by Bob';
end $$;
do $$ begin
  begin
    insert into public.audit_logs (actor, action, target_type, result) values ('user', 'fake', 'task', 'success');
    raise exception 'client could forge an audit entry';
  exception when insufficient_privilege then null;
  end;
end $$;
do $$ begin
  begin
    update public.audit_logs set action = 'rewritten';
    raise exception 'audit log update was allowed';
  exception when insufficient_privilege then null;
  end;
end $$;

-- Invalid states are rejected by the database too
do $$ begin
  begin
    update public.tasks set status = 'failed' where id = '20000000-0000-0000-0000-00000000000a';
    raise exception 'invalid task status accepted';
  exception when check_violation then null;
  end;
end $$;

-- Anonymous callers see nothing
reset role;
set local role anon;
do $$ begin
  begin
    perform count(*) from public.tasks;
    raise exception 'anon can read tasks';
  exception when insufficient_privilege then null;
  end;
end $$;

rollback;
\echo 'RLS tests: all assertions passed'
