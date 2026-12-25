import { useTranslation } from 'react-i18next';
import type { Split } from '../../../app/src/core/analysis/analyze';
import { DASH, formatDuration, formatNumber, formatPace } from '../lib/format';

export function Splits({ splits }: { splits: Split[] }) {
  const { t, i18n } = useTranslation();
  const locale = i18n.language;
  return (
    <div className="card">
      <h3 className="label" id="splits-title">{t('splits.title')}</h3>
      {splits.length === 0 ? (
        <p className="muted">{t('splits.none')}</p>
      ) : (
        <table className="splits" aria-labelledby="splits-title">
          <thead>
            <tr>
              <th scope="col">{t('splits.km')}</th>
              <th scope="col">{t('splits.distance')}</th>
              <th scope="col">{t('splits.time')}</th>
              <th scope="col">{t('splits.pace')}</th>
              <th scope="col">{t('splits.gain')}</th>
            </tr>
          </thead>
          <tbody>
            {splits.map((split) => (
              <tr key={split.index}>
                <th scope="row">{split.index}</th>
                <td>{formatNumber(split.distanceM / 1000, locale, 2)} {t('units.km')}</td>
                <td>{formatDuration(split.durationS)}</td>
                <td>{formatPace(split.distanceM > 0 ? (split.durationS / split.distanceM) * 1000 : null)}</td>
                <td>
                  {split.elevationGainM === null ? DASH : `${formatNumber(split.elevationGainM, locale)} ${t('units.m')}`}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}
