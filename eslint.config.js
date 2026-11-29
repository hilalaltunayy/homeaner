// https://docs.expo.dev/guides/using-eslint/
const { defineConfig } = require('eslint/config');
const expoConfig = require('eslint-config-expo/flat');

module.exports = defineConfig([
  expoConfig,
  {
    // supabase/functions: Deno kodu (npm: / jsr: içe aktarmaları), uygulama paketine girmez.
    ignores: ['dist/*', '.expo/**', 'supabase/functions/**'],
  },
  {
    files: ['scripts/**/*.mjs', 'supabase/tests/**/*.mjs', '*.config.*'],
    languageOptions: { globals: { Buffer: 'readonly', process: 'readonly' } },
  },
  {
    rules: {
      // Animated.Value / PanResponder'ı useRef(...).current ile tutmak React Native'in standart kalıbı;
      // React Compiler kuralları bunu hata sayıyor. Uyarı olarak kalsın, kaydırma kodu ayrı ele alınır.
      'react-hooks/refs': 'warn',
      'react-hooks/set-state-in-effect': 'warn',
      // expo-notifications enum'larını `export *` ile veriyor; eklenti bunu göremiyor (tsc doğruluyor).
      'import/namespace': 'off',
    },
  },
]);
