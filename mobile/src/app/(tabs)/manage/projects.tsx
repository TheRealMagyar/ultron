import { router, Stack } from 'expo-router';
import { useState } from 'react';
import { Menu } from '@/components/menu';
import { SkyList } from '@/components/sky-list';
import { Row } from '@/components/ui';
import { useAttempt } from '@/lib/admin';
import { formatSize, useT } from '@/lib/i18n';
import { changeProject, listProjects, PHASES, type Project } from '@/lib/projects';
import { useLoad } from '@/lib/use-load';

const REFRESH_MS = 10_000;

export default function ProjectsScreen() {
  const t = useT();
  const loaded = useLoad('projects', listProjects, ({ projects }) => (projects.length ? REFRESH_MS : null));
  const run = useAttempt(loaded.reload);
  const [chosen, setChosen] = useState<Project | null>(null);
  const isActive = ['running', 'installing', 'waiting'].includes(chosen?.phase ?? '');
  const act = (change: 'start' | 'stop' | 'restart') => () => {
    const { id } = chosen!;
    setChosen(null);
    run(() => changeProject(id, change));
  };
  return (
    <>
      <Stack.Screen options={{ title: t('Projects') }} />
      <SkyList
        load={loaded}
        items={loaded.data?.projects}
        keyOf={({ id }) => id}
        empty={t('No projects yet. You can upload one in the desktop app.')}
        renderItem={(project, edges) => (
          <Row
            {...edges} icon="projects" title={project.name}
            note={[PHASES[project.phase] ? t(PHASES[project.phase]!) : project.phase, project.memory > 0 && formatSize(project.memory)].filter(Boolean).join(' · ')}
            onPress={() => router.push({ pathname: '/manage/log', params: { id: project.id, name: project.name } })}
            onMore={() => setChosen(project)} moreLabel={t('More: {name}', { name: project.name })}
          />
        )}
      />
      {chosen && (
        <Menu
          title={chosen.name}
          onClose={() => setChosen(null)}
          items={isActive
            ? [{ title: t('Restart'), icon: 'refresh', onPress: act('restart') }, { title: t('Stop'), icon: 'power', danger: true, onPress: act('stop') }]
            : [{ title: t('Start'), icon: 'play', onPress: act('start') }]}
        />
      )}
    </>
  );
}
