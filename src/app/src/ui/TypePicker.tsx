import { useTranslation } from 'react-i18next';
import { ACTIVITY_TYPES, type ActivityType } from '../core/activityType';
import { TypeIcon } from './Icon';
import { IconPicker } from './IconPicker';

type Props = { chosen: ActivityType; onChoose: (type: ActivityType) => void; disabled: boolean };

export function TypePicker(props: Props) {
  const { t } = useTranslation();
  return (
    <IconPicker
      label={t('type.label')} title={t('type.title')} options={ACTIVITY_TYPES} nameOf={(type) => t(`type.${type}`)}
      icon={(type, color) => <TypeIcon type={type} color={color} size={28} />} {...props}
    />
  );
}
