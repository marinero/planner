export type Assignee = { name: string };
export type TaskAssigneeLink = { kind: "user" | "team"; id: string; name: string };
export type DirectoryUser = {
  id: string;
  name: string;
  email: string;
  fromGoogle: boolean;
  blocked: boolean;
  admin: boolean;
  createdAt?: string;
};
export type UserSpaceLink = { id: string; name: string; role: "owner" | "member" };
export type UserTeamLink = { id: string; name: string };
export type ManagedUser = DirectoryUser & { spaces: UserSpaceLink[]; teams: UserTeamLink[] };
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
  urgent: boolean | null;
  important: boolean | null;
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
export type NavSpace = {
  id: string;
  name: string;
  projects: NavProject[];
  canManage: boolean;
  canAdminister: boolean;
};

export type ScheduleUpdate = {
  id: string;
  startDate: string | null;
  endDate: string | null;
};

export const COLUMN_LABELS: Record<string, string> = {
  space: "Space",
  name: "Название",
  start: "Начало",
  end: "Конец",
  days: "Days",
  workdays: "WorkDays",
  wdspent: "WDSpent",
  status: "Статус",
  priority: "Приоритет",
  urgent: "Срочность",
  important: "Важность",
  tags: "Теги",
  assignees: "Исполнители",
  estimate: "Оценка",
  overdue: "Overdue",
};
