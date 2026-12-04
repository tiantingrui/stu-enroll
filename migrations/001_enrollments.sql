create table if not exists enrollments (
  id bigserial primary key,
  enroll_date date not null,
  student_name text not null,
  enroll_type text not null check (enroll_type in ('新签', '续费')),
  amount_yuan numeric(12, 2) not null check (amount_yuan >= 0),
  lesson_count integer check (lesson_count is null or lesson_count >= 0),
  payment_method text check (payment_method is null or payment_method in ('微信', '支付宝')),
  remark text not null default '',
  created_at timestamptz not null default now()
);

create index if not exists enrollments_enroll_date_idx on enrollments (enroll_date desc);
create index if not exists enrollments_student_name_idx on enrollments (student_name);
