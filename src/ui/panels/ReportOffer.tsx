import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../../db/database';
import type { GameTree } from '../../domain/tree/types';
import { t } from '../../i18n';
import { Button } from '../components/Button';
import { AnalyzeButton } from './AnalyzeButton';

interface Props {
  id: string;
  tree: GameTree;
  onOpen(): void;
}

/** À la fin d'une partie contre le robot : propose l'analyse complète, puis le rapport. */
export function ReportOffer({ id, tree, onOpen }: Props) {
  const analyzed = useLiveQuery(() => db.reports.where('id').equals(id).count(), [id]);
  if (analyzed === undefined) return null;
  return (
    <div data-testid="report-offer" className="mt-2 space-y-2 rounded-lg border border-accent/60 bg-panel p-3 text-sm">
      <p>{t(analyzed ? 'reportReady' : 'reportOffer')}</p>
      {analyzed ? (
        <Button variant="primary" onClick={onOpen}>{t('reportOpen')}</Button>
      ) : (
        <AnalyzeButton id={id} load={async () => tree} />
      )}
    </div>
  );
}
