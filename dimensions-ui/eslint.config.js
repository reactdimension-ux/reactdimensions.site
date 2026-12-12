import js from '@eslint/js'
import reactHooks from 'eslint-plugin-react-hooks'
import tseslint from 'typescript-eslint'

// Lints the TypeScript sources only; the JSX components predate the linter.
export default tseslint.config({
  files: ['src/**/*.{ts,tsx}'],
  extends: [js.configs.recommended, ...tseslint.configs.recommended],
  plugins: { 'react-hooks': reactHooks },
  rules: reactHooks.configs.recommended.rules,
})
