import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { Input } from './Input';
import { Label } from './Text';
import { colors, space } from './tokens';

type Props = {
  /** The name under which a password manager saves a new password. Without it, the password manager fills in the name. */
  savedAs?: string;
  label: string;
  value: string;
  /** Draf is using the password. The fields then keep what they have, because a password manager saves what is in them. */
  waiting: boolean;
  onChange: (value: string) => void;
  onSubmit: () => void;
};

const ignore = () => {};

/** A password with its name, as a password manager expects them. The keyboard must not learn the password. */
export function PasswordFields({ savedAs, label, value, waiting, onChange, onSubmit }: Props) {
  const { t } = useTranslation();
  const [filledIn, setFilledIn] = useState('');
  const isFixed = savedAs !== undefined;
  const nameLabel = t(isFixed ? 'password.name' : 'password.nameOptional');
  return (
    <>
      <View style={styles.field}>
        <Label>{nameLabel}</Label>
        {/* Android leaves a field that is not editable out of Autofill. A field that may not change therefore undoes every change. */}
        <Input
          label={nameLabel}
          value={savedAs ?? filledIn}
          onChangeText={isFixed || waiting ? ignore : setFilledIn}
          autoCapitalize="none"
          autoComplete="username"
          autoCorrect={false}
          importantForAutofill="yes"
          showSoftInputOnFocus={!isFixed}
          caretHidden={isFixed}
          style={isFixed && styles.fixed}
        />
      </View>
      <View style={styles.field}>
        <Label>{label}</Label>
        {/* Shows what is typed: a password is long and entered once. It does not fit on one line on every phone. */}
        <Input
          label={label}
          value={value}
          onChangeText={waiting ? ignore : onChange}
          onSubmitEditing={waiting ? ignore : onSubmit}
          multiline
          submitBehavior="submit"
          textAlignVertical="center"
          autoFocus
          autoCapitalize="characters"
          autoComplete="password"
          autoCorrect={false}
          importantForAutofill="yes"
          keyboardType="visible-password"
          style={styles.password}
        />
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  field: { gap: space[2] },
  fixed: { borderColor: colors.line, color: colors.inkMuted },
  password: { borderColor: colors.focus },
});
