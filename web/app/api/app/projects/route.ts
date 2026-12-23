import { record } from '@/lib/activity';
import { forProtectedAdmin, readBody, refuse, reply } from '@/lib/app-api';
import { changeProject, CHANGES, isProjectId, listProjects, projectLog } from '@/lib/projects';

/** The projects, or the lines of the log of one after a given line. */
export const GET = (request: Request) => forProtectedAdmin(async () => {
  const values = new URL(request.url).searchParams;
  if (!values.has('id')) return reply({ projects: await listProjects() });
  const id = values.get('id');
  if (!isProjectId(id)) return refuse(404, 'missing');
  return reply(await projectLog(id, Number(/^\d{1,12}$/.exec(values.get('after') ?? '')?.[0] ?? 0)));
});

export const POST = (request: Request) => forProtectedAdmin(async (user) => {
  const { id, change } = await readBody(request);
  const wanted = CHANGES.find((item) => item === change);
  const project = (await listProjects()).find((item) => item.id === id);
  if (!wanted || !project || !isProjectId(id)) return refuse(404, 'missing');
  await changeProject(id, wanted);
  await record(`project.${wanted}`, { user, target: project.name });
  return reply({});
});
