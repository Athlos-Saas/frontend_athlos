import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';

import { useRosterTeams } from '@/features/tacticalBoard/roster';

import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from './Select';

/** Desplegable de equipos propios; elige el primero al cargar. */
export function TeamSelect({ orgId, value, onChange }: { orgId: string; value: string; onChange: (id: string, name: string) => void }) {
  const { t } = useTranslation();
  const teams = useRosterTeams(orgId);
  const label = t('intel.common.team');
  useEffect(() => {
    const first = teams.data?.[0];
    if (!value && first) onChange(first.id, first.name);
  }, [teams.data, value, onChange]);

  return (
    <div>
      <p className="mb-1 text-xs text-muted-foreground">{label}</p>
      <Select value={value} onValueChange={(id) => onChange(id, teams.data?.find((x) => x.id === id)?.name ?? '')}>
        <SelectTrigger aria-label={label}><SelectValue placeholder={label} /></SelectTrigger>
        <SelectContent>
          {(teams.data ?? []).map((x) => <SelectItem key={x.id} value={x.id}>{x.name}</SelectItem>)}
        </SelectContent>
      </Select>
      {teams.isError && <p className="mt-1 text-xs text-danger">{t('intel.common.teamsError')}</p>}
      {teams.data?.length === 0 && <p className="mt-1 text-xs text-muted-foreground">{t('intel.common.noTeams')}</p>}
    </div>
  );
}
