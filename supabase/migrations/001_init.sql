create table media(id uuid primary key default gen_random_uuid(),owner uuid not null default auth.uid() references auth.users on delete cascade,
 name text not null check(length(name) between 1 and 255),path text not null unique,kind text not null check(kind in('video','audio')),size bigint not null,created_at timestamptz not null default now());
create table rooms(id uuid primary key default gen_random_uuid(),name text not null check(length(name) between 1 and 60),
 code text not null unique default replace(gen_random_uuid()::text,'-',''),host uuid not null references auth.users on delete cascade,
 media_id uuid references media on delete set null,playing boolean not null default false,position float8 not null default 0 check(position>=0),
 rate float8 not null default 1 check(rate between .25 and 2),updated_at timestamptz not null default now());
create table room_members(room_id uuid references rooms on delete cascade,user_id uuid references auth.users on delete cascade,name text not null,primary key(room_id,user_id));
create table messages(id bigint generated always as identity primary key,room_id uuid not null references rooms on delete cascade,
 user_id uuid not null default auth.uid() references auth.users on delete cascade,name text not null check(length(name)<=80),
 body text not null check(length(body) between 1 and 1000),created_at timestamptz not null default now());
create index on messages(room_id,id);create index on room_members(user_id);create index on media(owner);create index on rooms(media_id);

create function is_member(r uuid) returns boolean language sql security definer set search_path=public stable as
$$select exists(select 1 from room_members where room_id=r and user_id=auth.uid())$$;
create function create_room(value text,display text) returns uuid language plpgsql security definer set search_path=public as
$$declare r uuid;begin if auth.uid() is null then raise 'Log in first';end if;
insert into rooms(name,host) values(value,auth.uid()) returning id into r;
insert into room_members values(r,auth.uid(),left(display,80));return r;end$$;
create function join_room(value text,display text) returns uuid language plpgsql security definer set search_path=public as
$$declare r uuid;begin if auth.uid() is null then raise 'Log in first';end if;
select id into r from rooms where code=trim(value);if r is null then raise 'Invite code not found';end if;
insert into room_members values(r,auth.uid(),left(display,80)) on conflict do nothing;return r;end$$;
create function server_time() returns timestamptz language sql as $$select now()$$;
create function touch_room() returns trigger language plpgsql security definer set search_path=public as
$$begin if new.media_id is distinct from old.media_id and new.media_id is not null
 and not exists(select 1 from media where id=new.media_id and owner=auth.uid()) then raise 'You can only play your own files';end if;
new.updated_at=now();return new;end$$;
create trigger touch before update on rooms for each row execute function touch_room();

alter table media enable row level security;alter table rooms enable row level security;
alter table room_members enable row level security;alter table messages enable row level security;
create policy read on media for select using(owner=auth.uid() or exists(select 1 from rooms r where r.media_id=media.id and is_member(r.id)));
create policy add on media for insert with check(owner=auth.uid() and split_part(path,'/',1)=auth.uid()::text);
create policy edit on media for update using(owner=auth.uid()) with check(owner=auth.uid());
create policy del on media for delete using(owner=auth.uid());
revoke update on media,rooms from anon,authenticated;
grant update(name) on media to authenticated;
grant update(media_id,playing,position,rate) on rooms to authenticated;
create policy read on rooms for select using(is_member(id));
create policy sync on rooms for update using(is_member(id)) with check(is_member(id));
create policy close on rooms for delete using(host=auth.uid());
create policy read on room_members for select using(is_member(room_id));
create policy leave on room_members for delete using(user_id=auth.uid());
create policy read on messages for select using(is_member(room_id));
create policy send on messages for insert with check(user_id=auth.uid() and is_member(room_id));

insert into storage.buckets(id,name,public) values('media','media',false);
create policy media_add on storage.objects for insert to authenticated with check(bucket_id='media' and (storage.foldername(name))[1]=auth.uid()::text);
create policy media_read on storage.objects for select to authenticated using(bucket_id='media' and ((storage.foldername(name))[1]=auth.uid()::text or exists(select 1 from public.media m where m.path=objects.name)));
create policy media_del on storage.objects for delete to authenticated using(bucket_id='media' and (storage.foldername(name))[1]=auth.uid()::text);

create policy room_rt_read on realtime.messages for select to authenticated using(case when realtime.topic() like 'room:%' then public.is_member(substr(realtime.topic(),6)::uuid) else false end);
create policy room_rt_write on realtime.messages for insert to authenticated with check(case when realtime.topic() like 'room:%' then public.is_member(substr(realtime.topic(),6)::uuid) else false end);
alter publication supabase_realtime add table rooms,messages;
