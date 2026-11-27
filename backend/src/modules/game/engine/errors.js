export class GameRuleError extends Error {
  constructor(code) {
    super(code)
    this.code = code
  }
}

// Runs a pure check (which throws GameRuleError): true / false instead of throwing.
export function allowed(check, ...args) {
  try {
    check(...args)
    return true
  } catch (error) {
    if (error instanceof GameRuleError) return false
    throw error
  }
}
