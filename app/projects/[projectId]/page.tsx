import { notFound } from "next/navigation";
import { AppShell } from "@/components/app-shell";
import { ProjectBoard } from "@/components/project-board";
import { UserChip } from "@/components/user-chip";
import { currentAccount, spaceContentAccess } from "@/lib/access";
import { getColumns, getDependencies, getNavigation, getProject, getTasks, getTeams, getUsers } from "@/lib/queries";

export const dynamic = "force-dynamic";

export default async function ProjectPage({ params }: { params: Promise<{ projectId: string }> }) {
  const { projectId } = await params;
  const account = await currentAccount();
  const project = await getProject(projectId);
  if (!project) notFound();
  const [level, nav, tasks, dependencies, columns, teams, users] = await Promise.all([
    account ? spaceContentAccess(project.spaceId, account) : Promise.resolve("view" as const),
    getNavigation(account),
    getTasks(projectId),
    getDependencies(projectId),
    getColumns(projectId),
    getTeams(),
    getUsers(),
  ]);
  if (level === "none") notFound();
  const editable = level === "manage";

  return (
    <AppShell nav={nav} teams={teams} users={users} currentProjectId={projectId} title={`${project.spaceName} / ${project.name}`} user={<UserChip />} storageUser={account?.email} canEdit={account?.admin ?? false} signedIn={Boolean(account)}>
      <ProjectBoard projectId={projectId} tasks={tasks} dependencies={dependencies} initialColumns={columns} storageUser={account?.email} canEdit={editable} nav={nav} users={users} teams={teams} />
    </AppShell>
  );
}
