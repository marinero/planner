DROP SCHEMA public CASCADE;
CREATE SCHEMA public;
GRANT ALL ON SCHEMA public TO marinero;

CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE TABLE users (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email text NOT NULL UNIQUE,
  name text NOT NULL,
  password_hash text,
  google_sub text,
  blocked boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX users_google_sub_idx ON users (google_sub) WHERE google_sub IS NOT NULL;

CREATE TABLE spaces (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name text NOT NULL,
  color text,
  sort_order int NOT NULL DEFAULT 0,
  clickup_id text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE space_members (
  space_id uuid NOT NULL REFERENCES spaces(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (space_id, user_id)
);

CREATE TABLE projects (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  space_id uuid NOT NULL REFERENCES spaces(id) ON DELETE CASCADE,
  name text NOT NULL,
  color text,
  sort_order int NOT NULL DEFAULT 0,
  clickup_id text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE tasks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id uuid NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  parent_id uuid REFERENCES tasks(id) ON DELETE CASCADE,
  kind text NOT NULL DEFAULT 'task' CHECK (kind IN ('task', 'milestone')),
  name text NOT NULL,
  markdown_description text NOT NULL DEFAULT '',
  text_content text NOT NULL DEFAULT '',
  start_date date,
  end_date date,
  time_estimate_minutes int,
  time_spent_minutes int,
  status text,
  status_color text,
  priority text,
  urgent boolean,
  important boolean,
  tags jsonb NOT NULL DEFAULT '[]'::jsonb,
  assignees jsonb NOT NULL DEFAULT '[]'::jsonb,
  custom_fields jsonb NOT NULL DEFAULT '{}'::jsonb,
  checklists jsonb NOT NULL DEFAULT '[]'::jsonb,
  attachments jsonb NOT NULL DEFAULT '[]'::jsonb,
  sort_order int NOT NULL DEFAULT 0,
  archived boolean NOT NULL DEFAULT false,
  clickup_id text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX tasks_project_idx ON tasks (project_id, sort_order);
CREATE INDEX tasks_parent_idx ON tasks (parent_id);
CREATE UNIQUE INDEX spaces_clickup_idx ON spaces (clickup_id);
CREATE UNIQUE INDEX projects_clickup_idx ON projects (clickup_id);
CREATE UNIQUE INDEX tasks_clickup_idx ON tasks (clickup_id);

CREATE TABLE teams (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  sort_order int NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE team_members (
  team_id uuid NOT NULL REFERENCES teams(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  PRIMARY KEY (team_id, user_id)
);

CREATE TABLE task_assignees (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  task_id uuid NOT NULL REFERENCES tasks(id) ON DELETE CASCADE,
  kind text NOT NULL CHECK (kind IN ('user', 'team')),
  user_id uuid REFERENCES users(id) ON DELETE CASCADE,
  team_id uuid REFERENCES teams(id) ON DELETE CASCADE,
  CHECK (
    (kind = 'user' AND user_id IS NOT NULL AND team_id IS NULL)
    OR (kind = 'team' AND team_id IS NOT NULL AND user_id IS NULL)
  )
);

CREATE UNIQUE INDEX task_assignees_user_idx ON task_assignees (task_id, user_id) WHERE user_id IS NOT NULL;
CREATE UNIQUE INDEX task_assignees_team_idx ON task_assignees (task_id, team_id) WHERE team_id IS NOT NULL;

CREATE TABLE dependencies (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id uuid NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  predecessor_id uuid NOT NULL REFERENCES tasks(id) ON DELETE CASCADE,
  successor_id uuid NOT NULL REFERENCES tasks(id) ON DELETE CASCADE,
  UNIQUE (predecessor_id, successor_id)
);

CREATE TABLE view_columns (
  project_id uuid NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  view text NOT NULL CHECK (view IN ('gantt', 'list')),
  columns text[] NOT NULL,
  PRIMARY KEY (project_id, view)
);

INSERT INTO users (id, email, name) VALUES
  ('a0000000-0000-4000-8000-000000000001', 'demo@planner.local', 'Monia');

INSERT INTO spaces (id, owner_id, name, color, sort_order) VALUES
  ('b0000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000001', 'Monia Personal Space', '#65a30d', 0);

INSERT INTO projects (id, space_id, name, color, sort_order) VALUES
  ('c0000000-0000-4000-8000-000000000001', 'b0000000-0000-4000-8000-000000000001', 'My Travels', '#16a34a', 0),
  ('c0000000-0000-4000-8000-000000000002', 'b0000000-0000-4000-8000-000000000001', 'Great Places', '#0f766e', 1);

INSERT INTO view_columns (project_id, view, columns) VALUES
  ('c0000000-0000-4000-8000-000000000001', 'gantt', ARRAY['name','start','end']),
  ('c0000000-0000-4000-8000-000000000001', 'list', ARRAY['name','start','end','status']),
  ('c0000000-0000-4000-8000-000000000002', 'gantt', ARRAY['name','start','end']),
  ('c0000000-0000-4000-8000-000000000002', 'list', ARRAY['name','start','end','status']);

-- My Travels. Aggregators keep dates empty: the bar is the span of descendants.
INSERT INTO tasks (
  id, project_id, parent_id, kind, name, start_date, end_date, status, status_color, priority,
  tags, assignees, time_estimate_minutes, sort_order
) VALUES
  ('d0000000-0000-4000-8000-000000000001', 'c0000000-0000-4000-8000-000000000001', NULL, 'task', 'Travel 2026', NULL, NULL, NULL, '#86efac', NULL, '[]', '[]', NULL, 0),
  ('d0000000-0000-4000-8000-000000000002', 'c0000000-0000-4000-8000-000000000001', 'd0000000-0000-4000-8000-000000000001', 'task', '🇩🇪 Germany — Sins', '2026-01-01', '2026-01-11', 'Готово', '#16a34a', 'Обычный', '["travel"]', '[{"name":"Monia"}]', 480, 0),
  ('d0000000-0000-4000-8000-000000000003', 'c0000000-0000-4000-8000-000000000001', 'd0000000-0000-4000-8000-000000000001', 'task', '🇪🇸 Arya, Málaga, Misha', '2026-01-12', '2026-01-16', 'Готово', '#16a34a', 'Обычный', '["family","travel"]', '[{"name":"Monia"}]', NULL, 1),
  ('d0000000-0000-4000-8000-000000000004', 'c0000000-0000-4000-8000-000000000001', 'd0000000-0000-4000-8000-000000000001', 'task', '🇮🇱 Israel / Tel Aviv', '2026-01-16', '2026-01-19', 'Готово', '#16a34a', 'Обычный', '["travel"]', '[{"name":"Monia"}]', NULL, 2),
  ('d0000000-0000-4000-8000-000000000005', 'c0000000-0000-4000-8000-000000000001', 'd0000000-0000-4000-8000-000000000001', 'task', '🇪🇸 Spain / Valencia — puppies', '2026-01-19', '2026-01-22', 'Готово', '#16a34a', 'Обычный', '["travel"]', '[]', NULL, 3),
  ('d0000000-0000-4000-8000-000000000006', 'c0000000-0000-4000-8000-000000000001', 'd0000000-0000-4000-8000-000000000001', 'task', '🇷🇺 Russia / SPb — Sins', '2026-02-15', '2026-02-17', 'Готово', '#16a34a', 'Обычный', '["travel"]', '[]', NULL, 4),
  ('d0000000-0000-4000-8000-000000000007', 'c0000000-0000-4000-8000-000000000001', 'd0000000-0000-4000-8000-000000000001', 'task', '🇪🇸 Spain / Valencia — Marina', '2026-03-02', '2026-03-05', 'Готово', '#22c55e', 'Обычный', '["travel"]', '[]', NULL, 5),
  ('d0000000-0000-4000-8000-000000000008', 'c0000000-0000-4000-8000-000000000001', 'd0000000-0000-4000-8000-000000000001', 'task', '🇵🇾 Paraguay / Asunción', '2026-03-15', '2026-03-18', 'В работе', '#d97706', 'Высокий', '["travel"]', '[{"name":"Monia"}]', 360, 6),
  ('d0000000-0000-4000-8000-000000000009', 'c0000000-0000-4000-8000-000000000001', 'd0000000-0000-4000-8000-000000000001', 'task', '🇨🇺 Cuba — Sins', '2026-05-22', '2026-05-26', 'К выполнению', '#65a30d', 'Обычный', '["travel"]', '[]', NULL, 7),
  ('d0000000-0000-4000-8000-000000000010', 'c0000000-0000-4000-8000-000000000001', 'd0000000-0000-4000-8000-000000000001', 'task', '🇪🇸 Spain / Calpe — Renta', '2026-06-27', '2026-07-02', 'К выполнению', '#65a30d', 'Обычный', '["travel"]', '[]', NULL, 8),
  ('d0000000-0000-4000-8000-000000000011', 'c0000000-0000-4000-8000-000000000001', 'd0000000-0000-4000-8000-000000000001', 'task', '🇪🇸 Madrid — Mon Cool', '2026-06-11', '2026-07-11', 'К выполнению', '#84cc16', 'Обычный', '["travel"]', '[]', NULL, 9),
  ('d0000000-0000-4000-8000-000000000012', 'c0000000-0000-4000-8000-000000000001', 'd0000000-0000-4000-8000-000000000001', 'task', '🇪🇸 Madrid, Pol, Mothers', '2026-07-28', '2026-07-30', 'К выполнению', '#65a30d', 'Обычный', '["family"]', '[]', NULL, 10),
  ('d0000000-0000-4000-8000-000000000013', 'c0000000-0000-4000-8000-000000000001', 'd0000000-0000-4000-8000-000000000001', 'task', 'Cuacape & Aressane', '2026-08-23', '2026-08-30', 'К выполнению', '#65a30d', 'Низкий', '["travel"]', '[]', NULL, 11),
  ('d0000000-0000-4000-8000-000000000014', 'c0000000-0000-4000-8000-000000000001', 'd0000000-0000-4000-8000-000000000001', 'task', 'To be planned', NULL, NULL, NULL, '#86efac', NULL, '[]', '[]', NULL, 12),
  ('d0000000-0000-4000-8000-000000000015', 'c0000000-0000-4000-8000-000000000001', 'd0000000-0000-4000-8000-000000000014', 'task', 'Update UK visa', '2026-09-01', '2026-09-12', 'В работе', '#d97706', 'Высокий', '["visa"]', '[{"name":"Monia"}]', 240, 0),
  ('d0000000-0000-4000-8000-000000000016', 'c0000000-0000-4000-8000-000000000001', 'd0000000-0000-4000-8000-000000000014', 'task', 'Apply for a new visa for 10 years', '2026-09-15', '2026-10-05', 'К выполнению', '#65a30d', 'Высокий', '["visa"]', '[{"name":"Monia"}]', 480, 1),
  ('d0000000-0000-4000-8000-000000000017', 'c0000000-0000-4000-8000-000000000001', 'd0000000-0000-4000-8000-000000000014', 'task', 'Visa processing', '2026-10-06', '2026-10-20', 'К выполнению', '#a855f7', 'Высокий', '["visa"]', '[]', 960, 2),
  ('d0000000-0000-4000-8000-000000000018', 'c0000000-0000-4000-8000-000000000001', 'd0000000-0000-4000-8000-000000000014', 'milestone', 'Will expire on 04/10/2026', '2026-10-04', '2026-10-04', 'К выполнению', '#7c3aed', 'Высокий', '["visa"]', '[]', NULL, 3),
  ('d0000000-0000-4000-8000-000000000019', 'c0000000-0000-4000-8000-000000000001', NULL, 'task', 'Travel 2027', NULL, NULL, NULL, '#86efac', NULL, '[]', '[]', NULL, 1),
  ('d0000000-0000-4000-8000-000000000020', 'c0000000-0000-4000-8000-000000000001', 'd0000000-0000-4000-8000-000000000019', 'task', 'Open planning', '2027-01-06', '2027-01-18', 'К выполнению', '#94a3b8', 'Низкий', '["travel"]', '[]', NULL, 0);

INSERT INTO dependencies (project_id, predecessor_id, successor_id) VALUES
  ('c0000000-0000-4000-8000-000000000001', 'd0000000-0000-4000-8000-000000000016', 'd0000000-0000-4000-8000-000000000017');

INSERT INTO tasks (
  id, project_id, parent_id, kind, name, markdown_description, text_content,
  start_date, end_date, status, status_color, priority, tags, assignees, custom_fields, sort_order
) VALUES
  ('e0000000-0000-4000-8000-000000000001', 'c0000000-0000-4000-8000-000000000002', NULL, 'task', '🏔️ Great Places', '', '', NULL, NULL, NULL, '#86efac', NULL, '[]', '[]', '{}', 0),
  ('e0000000-0000-4000-8000-000000000002', 'c0000000-0000-4000-8000-000000000002', 'e0000000-0000-4000-8000-000000000001', 'task', '🇪🇸 Spain', $spain$
## Автономные сообщества

Таблица ниже — документ задачи, а не плоский текст. Ссылки ведут на статьи.

| País | Comunidad Autónoma | Provincias |
| --- | --- | --- |
| España | [Andalucía](https://en.wikipedia.org/wiki/Andalusia) | Almería, Cádiz, Córdoba, Granada, Huelva, Jaén, Málaga, Sevilla |
| España | [Aragón](https://en.wikipedia.org/wiki/Aragon) | Huesca, Zaragoza, Teruel |
| España | [Asturias](https://en.wikipedia.org/wiki/Asturias) | Asturias |
| España | [Islas Baleares](https://en.wikipedia.org/wiki/Balearic_Islands) | Islas Baleares |
| España | [País Vasco](https://en.wikipedia.org/wiki/Basque_Country_(autonomous_community)) | Álava, Vizcaya, Guipúzcoa |
| España | [Islas Canarias](https://en.wikipedia.org/wiki/Canary_Islands) | Las Palmas, Santa Cruz de Tenerife |
| España | [Cantabria](https://en.wikipedia.org/wiki/Cantabria) | Cantabria |
| España | [Castilla y León](https://en.wikipedia.org/wiki/Castile_and_Le%C3%B3n) | Ávila, Burgos, León, Palencia, Salamanca, Segovia, Soria, Valladolid, Zamora |
| España | [Castilla-La Mancha](https://en.wikipedia.org/wiki/Castilla%E2%80%93La_Mancha) | Albacete, Ciudad Real, Cuenca, Guadalajara, Toledo |
| España | [Cataluña](https://en.wikipedia.org/wiki/Catalonia) | Barcelona, Girona, Lleida, Tarragona |
| España | [Comunidad Valenciana](https://en.wikipedia.org/wiki/Valencian_Community) | Alicante, Castellón, Valencia |
| España | [Extremadura](https://en.wikipedia.org/wiki/Extremadura) | Badajoz, Cáceres |
| España | [Galicia](https://en.wikipedia.org/wiki/Galicia_(Spain)) | A Coruña, Lugo, Ourense, Pontevedra |
| España | [Región de Murcia](https://en.wikipedia.org/wiki/Region_of_Murcia) | Murcia |
| España | [Navarra](https://en.wikipedia.org/wiki/Navarre) | Navarra |
| España | [La Rioja](https://en.wikipedia.org/wiki/La_Rioja) | La Rioja |
| España | [Comunidad de Madrid](https://en.wikipedia.org/wiki/Community_of_Madrid) | Madrid |

| Страна | Автономное сообщество | Провинции |
| --- | --- | --- |
| Испания | Андалусия | Альмерия, Кадис, Кордова, Гранада, Уэльва, Хаэн, Малага, Севилья |
| Испания | Арагон | Уэска, Сарагоса, Теруэль |
| Испания | Астурия | Астурия |
| Испания | Балеарские острова | Балеарские острова |
| Испания | Страна Басков | Алава, Бискайя, Гипускоа |
| Испания | Канарские острова | Лас-Пальмас, Санта-Крус-де-Тенерифе |
| Испания | Кантабрия | Кантабрия |
| Испания | Кастилия и Леон | Авила, Бургос, Леон, Паленсия, Саламанка, Сеговия, Сория, Вальядолид, Самора |
| Испания | Кастилия-Ла-Манча | Альбасете, Сьюдад-Реаль, Куэнка, Гвадалахара, Толедо |
| Испания | Каталония | Барселона, Жирона, Льейда, Таррагона |
| Испания | Валенсия | Аликанте, Кастельон, Валенсия |
| Испания | Эстремадура | Бадахос, Касерес |
| Испания | Галисия | Ла-Корунья, Луго, Оренсе, Понтеведра |
| Испания | Мурсия | Мурсия |
| Испания | Наварра | Наварра |
| Испания | Риоха | Риоха |
| Испания | Мадрид | Мадрид |
$spain$,
  'Автономные сообщества Испании и их провинции',
  NULL, NULL, 'К выполнению', '#65a30d', 'Обычный', '["places"]', '[{"name":"Monia"}]', '{"Type":"Country"}', 0),
  ('e0000000-0000-4000-8000-000000000003', 'c0000000-0000-4000-8000-000000000002', 'e0000000-0000-4000-8000-000000000002', 'task', '🏛️ Andalucía', '', '', '2026-04-02', '2026-04-06', 'К выполнению', '#65a30d', 'Обычный', '["places"]', '[]', '{"Type":"Region"}', 0),
  ('e0000000-0000-4000-8000-000000000004', 'c0000000-0000-4000-8000-000000000002', 'e0000000-0000-4000-8000-000000000002', 'task', '🏛️ Aragón', '', '', '2026-04-10', '2026-04-12', 'К выполнению', '#65a30d', 'Низкий', '["places"]', '[]', '{"Type":"Region"}', 1),
  ('e0000000-0000-4000-8000-000000000005', 'c0000000-0000-4000-8000-000000000002', 'e0000000-0000-4000-8000-000000000002', 'task', '🏛️ Cataluña', '', '', '2026-05-01', '2026-05-04', 'К выполнению', '#65a30d', 'Обычный', '["places"]', '[]', '{"Type":"Region"}', 2),
  ('e0000000-0000-4000-8000-000000000006', 'c0000000-0000-4000-8000-000000000002', 'e0000000-0000-4000-8000-000000000001', 'task', '🇫🇷 France', '', '', NULL, NULL, NULL, '#86efac', NULL, '[]', '[]', '{}', 1),
  ('e0000000-0000-4000-8000-000000000007', 'c0000000-0000-4000-8000-000000000002', 'e0000000-0000-4000-8000-000000000006', 'task', 'Pont du Gard', '', '', '2026-06-02', '2026-06-03', 'К выполнению', '#22c55e', 'Низкий', '["places"]', '[]', '{}', 0),
  ('e0000000-0000-4000-8000-000000000008', 'c0000000-0000-4000-8000-000000000002', 'e0000000-0000-4000-8000-000000000006', 'task', 'Rouen', '', '', '2026-06-08', '2026-06-10', 'К выполнению', '#22c55e', 'Низкий', '["places"]', '[]', '{}', 1),
  ('e0000000-0000-4000-8000-000000000009', 'c0000000-0000-4000-8000-000000000002', 'e0000000-0000-4000-8000-000000000001', 'task', '🇮🇱 Israel', '', '', NULL, NULL, NULL, '#86efac', NULL, '[]', '[]', '{}', 2),
  ('e0000000-0000-4000-8000-000000000010', 'c0000000-0000-4000-8000-000000000002', 'e0000000-0000-4000-8000-000000000009', 'task', 'Tel Aviv', '', '', NULL, NULL, NULL, '#86efac', NULL, '[]', '[]', '{}', 0),
  ('e0000000-0000-4000-8000-000000000011', 'c0000000-0000-4000-8000-000000000002', 'e0000000-0000-4000-8000-000000000010', 'milestone', 'Ice bath in TLV', '', '', '2026-01-17', '2026-01-17', 'Готово', '#f59e0b', 'Низкий', '["places"]', '[]', '{}', 0),
  ('e0000000-0000-4000-8000-000000000012', 'c0000000-0000-4000-8000-000000000002', 'e0000000-0000-4000-8000-000000000010', 'task', 'Jaffa Hotel resto', '', '', '2026-01-18', '2026-01-18', 'Готово', '#f59e0b', 'Низкий', '["places"]', '[]', '{}', 1),
  ('e0000000-0000-4000-8000-000000000013', 'c0000000-0000-4000-8000-000000000002', 'e0000000-0000-4000-8000-000000000009', 'task', 'Jerusalem', '', '', '2026-01-19', '2026-01-20', 'Готово', '#22c55e', 'Обычный', '["places"]', '[]', '{}', 1),
  ('e0000000-0000-4000-8000-000000000014', 'c0000000-0000-4000-8000-000000000002', 'e0000000-0000-4000-8000-000000000009', 'task', 'Haifa', '', '', '2026-01-21', '2026-01-22', 'Готово', '#22c55e', 'Обычный', '["places"]', '[]', '{}', 2),
  ('e0000000-0000-4000-8000-000000000015', 'c0000000-0000-4000-8000-000000000002', 'e0000000-0000-4000-8000-000000000001', 'task', '🇬🇧 UK', '', '', '2026-09-01', '2026-09-12', 'В работе', '#d97706', 'Высокий', '["places"]', '[]', '{}', 3),
  ('e0000000-0000-4000-8000-000000000016', 'c0000000-0000-4000-8000-000000000002', 'e0000000-0000-4000-8000-000000000001', 'task', '🇩🇪 Deutschland', '', '', '2026-01-01', '2026-01-11', 'Готово', '#16a34a', 'Обычный', '["places"]', '[]', '{}', 4);
