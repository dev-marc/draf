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
  onChange: (value: string) => void;
  onSubmit: () => void;
};

/** A password with its name, as a password manager expects them. The keyboard must not learn the password. */
export function PasswordFields({ savedAs, label, value, onChange, onSubmit }: Props) {
  const { t } = useTranslation();
  const [filledIn, setFilledIn] = useState('');
  const isFixed = savedAs !== undefined;
  const nameLabel = t(isFixed ? 'password.name' : 'password.nameOptional');
  return (
    <>
      <View style={styles.field}>
        <Label>{nameLabel}</Label>
        {/* Android leaves a field that is not editable out of Autofill. A fixed name therefore only undoes every change. */}
        <Input
          label={nameLabel}
          value={savedAs ?? filledIn}
          onChangeText={isFixed ? () => {} : setFilledIn}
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
        {/* Shows what is typed: a password is long and entered once. */}
        <Input
          label={label}
          value={value}
          onChangeText={onChange}
          onSubmitEditing={onSubmit}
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
