-- Preserve earlier linked threads and their replies.
alter table travel.threads drop constraint threads_resolution_check;
update travel.threads set resolution = 'resolved' where resolution = 'cancelled';
alter table travel.threads add constraint threads_resolution_check
  check (resolution in ('added', 'resolved'));
