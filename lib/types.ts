export type Assignee = { name: string };
export type TaskAssigneeLink = { kind: "user" | "team"; id: string; name: string };
export type DirectoryUser = { id: string; name: string; email: string; fromGoogle: boolean };
export type NavTeam = { id: string; name: string; members: { id: string; name: string; email: string }[] };
export type Checklist = { name: string; items: { name: string; resolved: boolean }[] };
export type TaskAttachment = { name: string; path: string | null };

export type TaskRecord = {
  id: string;
  projectId: string;
  parentId: string | null;
  kind: "task" | "milestone";
  name: string;
  markdownDescription: string;
  textContent: string;
  startDate: string | null;
  endDate: string | null;
  timeEstimateMinutes: number | null;
  timeSpentMinutes: number | null;
  status: string | null;
  statusColor: string | null;
  priority: string | null;
  tags: string[];
  assignees: Assignee[];
  customFields: Record<string, string>;
  checklists: Checklist[];
  attachments: TaskAttachment[];
  sortOrder: number;
};

export type Dependency = {
  predecessorId: string;
  successorId: string;
};

export type ProjectRecord = {
  id: string;
  spaceId: string;
  spaceName: string;
  name: string;
  color: string | null;
};

export type NavProject = { id: string; name: string };
export type NavSpace = { id: string; name: string; projects: NavProject[] };

export type ScheduleUpdate = {
  id: string;
  startDate: string | null;
  endDate: string | null;
};

export const COLUMN_LABELS: Record<string, string> = {
  name: "Название",
  start: "Начало",
  end: "Конец",
  status: "Статус",
  priority: "Приоритет",
  tags: "Теги",
  assignees: "Исполнители",
  estimate: "Оценка",
};
