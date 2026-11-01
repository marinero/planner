import { notFound } from "next/navigation";
import { AppShell } from "@/components/app-shell";
import { ProjectBoard } from "@/components/project-board";
import { UserChip } from "@/components/user-chip";
import { canEditPlans } from "@/lib/access";
import { currentPlannerUser } from "@/lib/current-user";
import { getColumns, getDependencies, getNavigation, getProject, getTasks, getTeams, getUsers } from "@/lib/queries";

export const dynamic = "force-dynamic";

export default async function ProjectPage({ params }: { params: Promise<{ projectId: string }> }) {
  const { projectId } = await params;
  const project = await getProject(projectId);
  if (!project) notFound();
  const session = await currentPlannerUser();
  const [nav, tasks, dependencies, columns, teams, users] = await Promise.all([
    getNavigation(),
    getTasks(projectId),
    getDependencies(projectId),
    getColumns(projectId),
    getTeams(),
    getUsers(),
  ]);

  return (
    <AppShell nav={nav} teams={teams} users={users} currentProjectId={projectId} title={`${project.spaceName} / ${project.name}`} user={<UserChip />} storageUser={session?.email} canEdit={canEditPlans(session?.email)}>
      <ProjectBoard projectId={projectId} tasks={tasks} dependencies={dependencies} initialColumns={columns} storageUser={session?.email} canEdit={canEditPlans(session?.email)} nav={nav} users={users} teams={teams} />
    </AppShell>
  );
}
