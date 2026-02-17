-- VibeX v2 Database Schema

-- Projects table
CREATE TABLE IF NOT EXISTS projects (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  working_directory TEXT NOT NULL,
  framework TEXT NOT NULL DEFAULT 'nextjs',
  has_auth INTEGER DEFAULT 0,
  has_database INTEGER DEFAULT 0,
  supabase_project_id TEXT,
  created_at INTEGER DEFAULT (unixepoch()),
  updated_at INTEGER DEFAULT (unixepoch())
);

-- Migration: Add framework column if it doesn't exist (for existing databases)
-- SQLite doesn't support IF NOT EXISTS for ALTER TABLE, so we use a try-catch approach in code

-- Chats table (multiple per project)
CREATE TABLE IF NOT EXISTS chats (
  id TEXT PRIMARY KEY,
  project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  session_id TEXT,
  status TEXT DEFAULT 'idle' CHECK (status IN ('idle', 'working', 'asking', 'error')),
  is_background INTEGER DEFAULT 0,
  created_at INTEGER DEFAULT (unixepoch()),
  updated_at INTEGER DEFAULT (unixepoch())
);

-- Messages table
CREATE TABLE IF NOT EXISTS messages (
  id TEXT PRIMARY KEY,
  chat_id TEXT NOT NULL REFERENCES chats(id) ON DELETE CASCADE,
  role TEXT NOT NULL CHECK (role IN ('user', 'assistant', 'tool')),
  content TEXT NOT NULL,
  tool_calls TEXT,
  created_at INTEGER DEFAULT (unixepoch())
);

-- Supabase connections table
CREATE TABLE IF NOT EXISTS supabase_connections (
  id TEXT PRIMARY KEY,
  project_id TEXT NOT NULL UNIQUE,
  supabase_project_ref TEXT,
  supabase_project_name TEXT,
  supabase_url TEXT,
  anon_key TEXT,
  service_role_key TEXT,
  region TEXT,
  is_cloud_managed INTEGER DEFAULT 1,
  connection_status TEXT NOT NULL DEFAULT 'not_connected',
  access_token TEXT,
  refresh_token TEXT,
  expires_at TEXT,
  organization_id TEXT,
  created_at INTEGER DEFAULT (unixepoch()),
  updated_at INTEGER DEFAULT (unixepoch()),
  FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE
);

-- Indexes for performance
CREATE INDEX IF NOT EXISTS idx_chats_project ON chats(project_id);
CREATE INDEX IF NOT EXISTS idx_chats_status ON chats(status);
CREATE INDEX IF NOT EXISTS idx_messages_chat ON messages(chat_id);
CREATE INDEX IF NOT EXISTS idx_messages_created ON messages(created_at);
CREATE INDEX IF NOT EXISTS idx_supabase_connections_project ON supabase_connections(project_id);
