// @ts-check
import tseslint from 'typescript-eslint';

export default tseslint.config(
  // Ignored paths
  {
    ignores: [
      'node_modules/**',
      'cdk.out/**',
      '**/*.d.ts',
      '**/*.js',
    ],
  },

  // TypeScript rules for all .ts source files
  ...tseslint.configs.recommended,
  {
    rules: {
      // Warn on `any` — CDK occasionally requires it, so error would be too noisy
      '@typescript-eslint/no-explicit-any': 'warn',

      // Unused variables are errors; prefix with _ to intentionally ignore
      '@typescript-eslint/no-unused-vars': [
        'error',
        { argsIgnorePattern: '^_', varsIgnorePattern: '^_' },
      ],

      // Allow `void expr` (used in bin/app.ts to suppress unused-var on stack refs)
      'no-void': 'off',
    },
  },
);
