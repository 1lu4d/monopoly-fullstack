import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'

// UI smoke tests (npm test in frontend/): real components rendered in jsdom with game states
// produced by the real engine of the backend.
export default defineConfig({ plugins: [react()], test: { include: ['smoke/**/*.test.jsx'] } })
