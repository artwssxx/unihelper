import { forwardRef, useState, type ReactNode } from "react";
import { StyleSheet, TextInput, View, type TextInputInstance, type TextInputProps } from "react-native";
import { useTheme } from "~/theme/ThemeProvider";
import { FONT } from "~/theme/tokens";
import { Txt } from "~/ui/Txt";

type Props = TextInputProps & { label?: string; hint?: string; invalid?: boolean; right?: ReactNode; mono?: boolean };

/** Поле ввода: подпись сверху, рамка подсвечивается при вводе, справа — кнопка (например, «показать пароль»). */
export const Input = forwardRef<TextInputInstance, Props>(function Input({ label, hint, invalid, right, mono, style, onFocus, onBlur, multiline, ...rest }, ref) {
  const { t } = useTheme();
  const [focus, setFocus] = useState(false);
  return (
    <View style={{ gap: 7 }}>
      {label ? <Txt v="small" color="muted">{label}</Txt> : null}
      <View style={[styles.box, multiline && styles.multi, { backgroundColor: t.surface, borderColor: invalid ? t.bad : focus ? t.accent : t.line2 }]}>
        <TextInput
          ref={ref}
          placeholderTextColor={t.faint}
          selectionColor={t.accent}
          cursorColor={t.accent}
          multiline={multiline}
          {...rest}
          onFocus={(e) => { setFocus(true); onFocus?.(e); }}
          onBlur={(e) => { setFocus(false); onBlur?.(e); }}
          style={[styles.input, multiline && styles.inputMulti, mono && styles.mono, { color: t.ink }, style]}
        />
        {right}
      </View>
      {hint ? <Txt v="tiny" color="faint">{hint}</Txt> : null}
    </View>
  );
});

const styles = StyleSheet.create({
  box: { flexDirection: "row", alignItems: "center", minHeight: 56, borderRadius: 18, borderWidth: 1.5, paddingLeft: 16, paddingRight: 6 },
  multi: { alignItems: "flex-start", paddingVertical: 6 },
  input: { flex: 1, minHeight: 52, fontFamily: FONT.semi, fontSize: 16, paddingVertical: 0, paddingRight: 10 },
  inputMulti: { minHeight: 150, paddingTop: 10, paddingBottom: 10, textAlignVertical: "top" },
  mono: { fontFamily: FONT.bold, letterSpacing: 0.5 },
});
