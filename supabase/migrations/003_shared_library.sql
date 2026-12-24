alter table rooms add column repo_file text;
grant update(repo_file) on rooms to authenticated;
create function shares_room(o uuid) returns boolean language sql security definer set search_path=public stable as
$$select exists(select 1 from room_members a join room_members b using(room_id) where a.user_id=auth.uid() and b.user_id=o)$$;
drop policy read on media;
create policy read on media for select using(owner=auth.uid() or public.shares_room(owner));
create or replace function touch_room() returns trigger language plpgsql security definer set search_path=public as
$$begin if new.media_id is distinct from old.media_id and new.media_id is not null
 and not exists(select 1 from media m join room_members r on r.user_id=m.owner where m.id=new.media_id and r.room_id=new.id)
 then raise 'That file does not belong to anyone in this room';end if;
new.updated_at=now();return new;end$$;
