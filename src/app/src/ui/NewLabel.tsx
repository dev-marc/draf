import { StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { cleanLabel, MAX_LABEL_LENGTH } from '../core/labels';
import { Button } from './Button';
import { Input } from './Input';
import { Muted } from './Page';
import { space } from './tokens';

type Props = { text: string; onChange: (text: string) => void; onAdd: () => void; disabled?: boolean };

export function NewLabel({ text, onChange, onAdd, disabled = false }: Props) {
  const { t } = useTranslation();
  const canAdd = !disabled && cleanLabel(text) !== null;
  return (
    <View style={styles.new}>
      <View style={styles.row}>
        <Input
          label={t('labels.new')} value={text} onChangeText={onChange} maxLength={MAX_LABEL_LENGTH} style={styles.input} autoFocus
          returnKeyType="done" submitBehavior="submit" onSubmitEditing={() => { if (canAdd) onAdd(); }}
        />
        <View>
          <Button title={t('labels.add')} kind="primary" shared disabled={!canAdd} onPress={onAdd} />
        </View>
      </View>
      <Muted small>{t('labels.maxLength', { count: MAX_LABEL_LENGTH })}</Muted>
    </View>
  );
}

const styles = StyleSheet.create({
  new: { gap: space[2] },
  // With large text, the button goes below the field.
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: space[2] },
  input: { flexGrow: 1, flexBasis: 100 },
});
