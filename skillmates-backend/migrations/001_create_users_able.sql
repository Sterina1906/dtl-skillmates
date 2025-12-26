-- Enable UUID extension if not already enabled
create extension if not exists "uuid-ossp";

-- Create users table
create table public.users (
  id uuid primary key default uuid_generate_v4(),
  email text not null unique,
  password_hash text not null,
  full_name text,
  avatar_url text,
  role text not null default 'user' check (role in ('user', 'admin')),
  is_verified boolean default false,
  verification_token text,
  reset_password_token text,
  reset_password_expires timestamp with time zone,
  created_at timestamp with time zone default now(),
  updated_at timestamp with time zone default now()
);

-- Enable RLS (Row Level Security)
alter table public.users enable row level security;

-- Create index for better performance
create index idx_users_email on public.users (email);

------------------------------------------------------------
-- Create connections table for chats
------------------------------------------------------------
create table if not exists public.connections (
  id uuid primary key default uuid_generate_v4(),
  requester_id uuid not null references public.users(id) on delete cascade,
  recipient_id uuid not null references public.users(id) on delete cascade,
  created_at timestamp with time zone default now()
);

-- Create messages table
create table if not exists public.messages (
  id uuid primary key default uuid_generate_v4(),
  connection_id uuid not null references public.connections(id) on delete cascade,
  sender_id uuid not null references public.users(id) on delete cascade,
  content text not null,
  message_type text default 'TEXT' check (message_type in ('TEXT', 'IMAGE', 'FILE')),
  is_read boolean default false,
  read_at timestamp with time zone,
  created_at timestamp with time zone default now()
);

-- Indexes for performance
create index idx_messages_connection_id on public.messages(connection_id);
create index idx_connections_users on public.connections(requester_id, recipient_id);
