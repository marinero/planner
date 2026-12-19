import { notFound } from "next/navigation";
import { AppShell } from "@/components/app-shell";
import { TaskDocument } from "@/components/task-document";
import { UserChip } from "@/components/user-chip";
import { currentAccount, spaceContentAccess } from "@/lib/access";
import { getChildTasks, getNavigation, getProject, getTask, getTaskAssignees, getTeams, getUsers } from "@/lib/queries";

export const dynamic = "force-dynamic";

export default async function TaskPage({ params }: { params: Promise<{ taskId: string }> }) {
  const { taskId } = await params;
  const account = await currentAccount();
  const task = await getTask(taskId);
  if (!task) notFound();
  const project = await getProject(task.projectId);
  const [level, nav, children, teams, users, links] = await Promise.all([
    project && account ? spaceContentAccess(project.spaceId, account) : Promise.resolve("view" as const),
    getNavigation(account),
    getChildTasks(taskId),
    getTeams(),
    getUsers(),
    getTaskAssignees(taskId),
  ]);
  if (project && level === "none") notFound();
  const editable = level === "manage";

  return (
    <AppShell nav={nav} teams={teams} users={users} currentProjectId={task.projectId} title={project ? `${project.name} / ${task.name}` : task.name} user={<UserChip />} storageUser={account?.email} canEdit={account?.admin ?? false} signedIn={Boolean(account)}>
      <TaskDocument task={task} children={children} users={users} teams={teams} links={links} canEdit={editable} />
    </AppShell>
  );
}
