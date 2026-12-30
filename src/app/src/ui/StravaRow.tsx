import { useTranslation } from 'react-i18next';
import { Row } from './Row';

/** A beta that only reads Dutch exports, so it is only there in Dutch. */
export function StravaRow({ onOpen }: { onOpen: () => void }) {
  const { t, i18n } = useTranslation();
  if (!i18n.language.startsWith('nl')) return null;
  return <Row title={t('strava.title')} status={`${t('strava.beta')}. ${t('strava.row')}`} onOpen={onOpen} />;
}
