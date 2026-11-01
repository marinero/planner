import { notFound } from "next/navigation";
import { AppShell } from "@/components/app-shell";
import { TaskDocument } from "@/components/task-document";
import { UserChip } from "@/components/user-chip";
import { canEditPlans } from "@/lib/access";
import { currentPlannerUser } from "@/lib/current-user";
import { getChildTasks, getNavigation, getProject, getTask, getTaskAssignees, getTeams, getUsers } from "@/lib/queries";

export const dynamic = "force-dynamic";

export default async function TaskPage({ params }: { params: Promise<{ taskId: string }> }) {
  const { taskId } = await params;
  const task = await getTask(taskId);
  if (!task) notFound();
  const session = await currentPlannerUser();
  const [nav, project, children, teams, users, links] = await Promise.all([
    getNavigation(),
    getProject(task.projectId),
    getChildTasks(taskId),
    getTeams(),
    getUsers(),
    getTaskAssignees(taskId),
  ]);

  return (
    <AppShell nav={nav} teams={teams} users={users} currentProjectId={task.projectId} title={project ? `${project.name} / ${task.name}` : task.name} user={<UserChip />} storageUser={session?.email} canEdit={canEditPlans(session?.email)}>
      <TaskDocument task={task} children={children} users={users} teams={teams} links={links} canEdit={canEditPlans(session?.email)} />
    </AppShell>
  );
}
