-- v1's assignment table, for reference. The live schema (accounts, semesters, courses, and
-- assignment.semester_id) is created by the API on startup: see SCHEMA in api/_lib/server.js.
create table if not exists assignment (
  id          serial primary key,
  title       varchar(200) not null,
  course      varchar(80)  not null,
  status      varchar(40)  not null,
  length      varchar(20)  not null,
  due_date    date,
  due_time    varchar(5),
  notes       text,
  starred     boolean      not null default false,
  subtasks    text,
  created_at  timestamp    not null default (now() at time zone 'utc'),
  updated_at  timestamp    not null default (now() at time zone 'utc')
);
